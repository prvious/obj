//! Download Queue Management Module
//!
//! This module provides a download queue system with support for:
//! - Queuing multiple downloads
//! - Concurrent download limits
//! - Pause/resume functionality
//! - Automatic retry on network failures
//! - Priority management

use aws_sdk_s3::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::Emitter;
use tokio::fs::File;
use tokio::io::AsyncWriteExt;
use tokio::sync::{mpsc, watch, Mutex, RwLock, Semaphore};

use crate::errors::{s3_error_mapping, AppError};
use crate::models::bucket::validation;

/// Download item status
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum DownloadStatus {
    /// Waiting in queue
    Queued,
    /// Currently downloading
    Downloading,
    /// Download paused
    Paused,
    /// Download completed successfully
    Completed,
    /// Download cancelled by user
    Cancelled,
    /// Download failed with error
    Failed,
    /// Waiting before retry
    Retrying,
}

impl std::fmt::Display for DownloadStatus {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            DownloadStatus::Queued => write!(f, "queued"),
            DownloadStatus::Downloading => write!(f, "downloading"),
            DownloadStatus::Paused => write!(f, "paused"),
            DownloadStatus::Completed => write!(f, "completed"),
            DownloadStatus::Cancelled => write!(f, "cancelled"),
            DownloadStatus::Failed => write!(f, "failed"),
            DownloadStatus::Retrying => write!(f, "retrying"),
        }
    }
}

/// Download priority levels
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum DownloadPriority {
    Low = 0,
    Normal = 1,
    High = 2,
}

impl Default for DownloadPriority {
    fn default() -> Self {
        DownloadPriority::Normal
    }
}

/// A single download item in the queue
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadQueueItem {
    /// Unique identifier for this download
    pub id: String,
    /// Connection ID to use
    pub connection_id: String,
    /// Bucket name
    pub bucket_name: String,
    /// Object key to download
    pub object_key: String,
    /// File name (extracted from object key)
    pub file_name: String,
    /// Download directory
    pub download_path: String,
    /// Full save path
    pub save_path: String,
    /// Current status
    pub status: DownloadStatus,
    /// Download priority
    pub priority: DownloadPriority,
    /// Total bytes to download
    pub total_bytes: u64,
    /// Bytes downloaded so far
    pub downloaded_bytes: u64,
    /// Download percentage (0-100)
    pub percentage: f64,
    /// Human-readable transfer speed
    pub speed: String,
    /// Human-readable ETA
    pub eta: String,
    /// Number of retry attempts made
    pub retry_count: u32,
    /// Maximum retry attempts
    pub max_retries: u32,
    /// Error message if failed
    pub error_message: Option<String>,
    /// Timestamp when added to queue (Unix timestamp ms)
    pub added_at: u64,
    /// Timestamp when download started
    pub started_at: Option<u64>,
    /// Timestamp when download completed
    pub completed_at: Option<u64>,
    /// Bytes downloaded before pause (for resume support)
    pub bytes_before_pause: u64,
}

/// Input for adding items to the download queue
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddToQueueInput {
    /// Connection ID to use
    pub connection_id: String,
    /// Bucket name
    pub bucket_name: String,
    /// Object keys to add to queue
    pub object_keys: Vec<String>,
    /// Optional custom download directory
    pub download_path: Option<String>,
    /// Priority for these downloads
    #[serde(default)]
    pub priority: DownloadPriority,
}

/// Response from adding items to queue
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AddToQueueResponse {
    /// IDs of the newly queued downloads
    pub download_ids: Vec<String>,
    /// Number of items added
    pub added_count: usize,
}

/// Input for queue operations on a single download
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueueItemInput {
    /// The download ID to operate on
    pub download_id: String,
}

/// Input for changing download priority
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetPriorityInput {
    /// The download ID
    pub download_id: String,
    /// New priority
    pub priority: DownloadPriority,
}

/// Download queue settings
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueueSettings {
    /// Maximum concurrent downloads
    pub max_concurrent: usize,
    /// Maximum retry attempts for failed downloads
    pub max_retries: u32,
    /// Delay between retries (in milliseconds)
    pub retry_delay_ms: u64,
    /// Whether to auto-start downloads when added
    pub auto_start: bool,
}

impl Default for QueueSettings {
    fn default() -> Self {
        Self {
            max_concurrent: 3,
            max_retries: 3,
            retry_delay_ms: 2000,
            auto_start: true,
        }
    }
}

/// Queue state update emitted as events
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueueStateUpdate {
    /// All items in the queue
    pub items: Vec<DownloadQueueItem>,
    /// Current queue settings
    pub settings: QueueSettings,
    /// Number of active downloads
    pub active_count: usize,
    /// Number of queued downloads
    pub queued_count: usize,
    /// Number of completed downloads
    pub completed_count: usize,
    /// Number of failed downloads
    pub failed_count: usize,
    /// Total bytes across all downloads
    pub total_bytes: u64,
    /// Total bytes downloaded
    pub total_downloaded_bytes: u64,
    /// Overall percentage
    pub overall_percentage: f64,
}

/// Download queue manager
pub struct DownloadQueueManager {
    /// Queue items indexed by ID
    items: Arc<RwLock<HashMap<String, DownloadQueueItem>>>,
    /// Queue settings
    settings: Arc<RwLock<QueueSettings>>,
    /// Semaphore for controlling concurrent downloads
    semaphore: Arc<Semaphore>,
    /// Cancel tokens for active downloads
    cancel_tokens: Arc<Mutex<HashMap<String, watch::Sender<bool>>>>,
    /// Pause flags for downloads
    pause_flags: Arc<Mutex<HashMap<String, watch::Sender<bool>>>>,
    /// Channel to trigger queue processing
    process_tx: mpsc::Sender<()>,
    /// Whether the queue is paused globally
    is_paused: Arc<RwLock<bool>>,
}

impl DownloadQueueManager {
    /// Create a new download queue manager
    pub fn new() -> (Self, mpsc::Receiver<()>) {
        let settings = QueueSettings::default();
        let (process_tx, process_rx) = mpsc::channel(100);

        let manager = Self {
            items: Arc::new(RwLock::new(HashMap::new())),
            settings: Arc::new(RwLock::new(settings.clone())),
            semaphore: Arc::new(Semaphore::new(settings.max_concurrent)),
            cancel_tokens: Arc::new(Mutex::new(HashMap::new())),
            pause_flags: Arc::new(Mutex::new(HashMap::new())),
            process_tx,
            is_paused: Arc::new(RwLock::new(false)),
        };

        (manager, process_rx)
    }

    /// Get current queue settings
    pub async fn get_settings(&self) -> QueueSettings {
        self.settings.read().await.clone()
    }

    /// Update queue settings
    pub async fn update_settings(&self, new_settings: QueueSettings) {
        let old_max = self.settings.read().await.max_concurrent;
        let new_max = new_settings.max_concurrent;

        *self.settings.write().await = new_settings;

        // If max concurrent changed, we need to adjust the semaphore
        // This is a simplified approach - in production you might want more sophisticated handling
        if new_max != old_max {
            // Note: Changing semaphore size dynamically is complex
            // For now, new limit will apply to new downloads
            log::info!(
                "Concurrent download limit changed from {} to {}",
                old_max,
                new_max
            );
        }
    }

    /// Add items to the download queue
    pub async fn add_to_queue(
        &self,
        input: AddToQueueInput,
        client: &Client,
    ) -> Result<AddToQueueResponse, AppError> {
        // Validate bucket name
        validation::validate_bucket_name(&input.bucket_name)
            .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

        let settings = self.settings.read().await.clone();
        let download_dir = if let Some(ref path) = input.download_path {
            PathBuf::from(path)
        } else {
            get_default_download_dir()?
        };
        let download_path_str = download_dir.to_string_lossy().to_string();

        let mut download_ids = Vec::new();
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;

        for object_key in &input.object_keys {
            // Get file size from S3
            let head_result = client
                .head_object()
                .bucket(&input.bucket_name)
                .key(object_key)
                .send()
                .await
                .map_err(|err| {
                    let err_string = err.to_string();
                    if let Some(service_err) = err.as_service_error() {
                        let code = service_err.meta().code().unwrap_or("Unknown");
                        let message = service_err.meta().message().unwrap_or(&err_string);
                        return s3_error_mapping::map_s3_error_code(code, message);
                    }
                    s3_error_mapping::map_network_error(&err_string)
                })?;

            let total_bytes = head_result.content_length().unwrap_or(0) as u64;
            let file_name = extract_filename(object_key);
            let save_path = download_dir.join(&file_name);
            let save_path_str = save_path.to_string_lossy().to_string();

            let download_id = uuid::Uuid::new_v4().to_string();

            let item = DownloadQueueItem {
                id: download_id.clone(),
                connection_id: input.connection_id.clone(),
                bucket_name: input.bucket_name.clone(),
                object_key: object_key.clone(),
                file_name,
                download_path: download_path_str.clone(),
                save_path: save_path_str,
                status: DownloadStatus::Queued,
                priority: input.priority,
                total_bytes,
                downloaded_bytes: 0,
                percentage: 0.0,
                speed: "0 B/s".to_string(),
                eta: "Waiting...".to_string(),
                retry_count: 0,
                max_retries: settings.max_retries,
                error_message: None,
                added_at: now,
                started_at: None,
                completed_at: None,
                bytes_before_pause: 0,
            };

            self.items.write().await.insert(download_id.clone(), item);
            download_ids.push(download_id);
        }

        // Trigger queue processing if auto-start is enabled
        if settings.auto_start {
            let _ = self.process_tx.send(()).await;
        }

        Ok(AddToQueueResponse {
            added_count: download_ids.len(),
            download_ids,
        })
    }

    /// Get all queue items
    pub async fn get_queue_items(&self) -> Vec<DownloadQueueItem> {
        let items = self.items.read().await;
        let mut result: Vec<_> = items.values().cloned().collect();
        // Sort by priority (high first) then by added_at (oldest first)
        result.sort_by(|a, b| {
            b.priority
                .cmp(&a.priority)
                .then_with(|| a.added_at.cmp(&b.added_at))
        });
        result
    }

    /// Get queue state update for emitting to frontend
    pub async fn get_queue_state(&self) -> QueueStateUpdate {
        let items = self.get_queue_items().await;
        let settings = self.settings.read().await.clone();

        let mut active_count = 0;
        let mut queued_count = 0;
        let mut completed_count = 0;
        let mut failed_count = 0;
        let mut total_bytes: u64 = 0;
        let mut total_downloaded_bytes: u64 = 0;

        for item in &items {
            match item.status {
                DownloadStatus::Downloading => active_count += 1,
                DownloadStatus::Queued | DownloadStatus::Retrying => queued_count += 1,
                DownloadStatus::Completed => completed_count += 1,
                DownloadStatus::Failed => failed_count += 1,
                _ => {}
            }
            total_bytes += item.total_bytes;
            total_downloaded_bytes += item.downloaded_bytes;
        }

        let overall_percentage = if total_bytes > 0 {
            (total_downloaded_bytes as f64 / total_bytes as f64) * 100.0
        } else {
            0.0
        };

        QueueStateUpdate {
            items,
            settings,
            active_count,
            queued_count,
            completed_count,
            failed_count,
            total_bytes,
            total_downloaded_bytes,
            overall_percentage,
        }
    }

    /// Pause a specific download
    pub async fn pause_download(&self, download_id: &str) -> Result<(), AppError> {
        let mut items = self.items.write().await;
        let item = items.get_mut(download_id).ok_or_else(|| {
            AppError::InternalError(format!("Download {} not found", download_id))
        })?;

        match item.status {
            DownloadStatus::Downloading => {
                // Send pause signal
                if let Some(pause_tx) = self.pause_flags.lock().await.get(download_id) {
                    let _ = pause_tx.send(true);
                }
                item.bytes_before_pause = item.downloaded_bytes;
                item.status = DownloadStatus::Paused;
                Ok(())
            }
            DownloadStatus::Queued => {
                item.status = DownloadStatus::Paused;
                Ok(())
            }
            _ => Err(AppError::InternalError(format!(
                "Cannot pause download in {} status",
                item.status
            ))),
        }
    }

    /// Resume a paused download
    pub async fn resume_download(&self, download_id: &str) -> Result<(), AppError> {
        let mut items = self.items.write().await;
        let item = items.get_mut(download_id).ok_or_else(|| {
            AppError::InternalError(format!("Download {} not found", download_id))
        })?;

        if item.status != DownloadStatus::Paused {
            return Err(AppError::InternalError(format!(
                "Cannot resume download in {} status",
                item.status
            )));
        }

        item.status = DownloadStatus::Queued;
        drop(items);

        // Trigger queue processing
        let _ = self.process_tx.send(()).await;

        Ok(())
    }

    /// Cancel a download
    pub async fn cancel_download(&self, download_id: &str) -> Result<(), AppError> {
        let mut items = self.items.write().await;
        let item = items.get_mut(download_id).ok_or_else(|| {
            AppError::InternalError(format!("Download {} not found", download_id))
        })?;

        match item.status {
            DownloadStatus::Downloading => {
                // Send cancel signal
                if let Some(cancel_tx) = self.cancel_tokens.lock().await.get(download_id) {
                    let _ = cancel_tx.send(true);
                }
                item.status = DownloadStatus::Cancelled;
            }
            DownloadStatus::Queued | DownloadStatus::Paused | DownloadStatus::Retrying => {
                item.status = DownloadStatus::Cancelled;
            }
            DownloadStatus::Completed | DownloadStatus::Cancelled | DownloadStatus::Failed => {
                // Already in terminal state, nothing to do
            }
        }

        Ok(())
    }

    /// Retry a failed download
    pub async fn retry_download(&self, download_id: &str) -> Result<(), AppError> {
        let mut items = self.items.write().await;
        let item = items.get_mut(download_id).ok_or_else(|| {
            AppError::InternalError(format!("Download {} not found", download_id))
        })?;

        if item.status != DownloadStatus::Failed {
            return Err(AppError::InternalError(format!(
                "Cannot retry download in {} status",
                item.status
            )));
        }

        item.status = DownloadStatus::Queued;
        item.retry_count = 0;
        item.downloaded_bytes = 0;
        item.bytes_before_pause = 0;
        item.percentage = 0.0;
        item.error_message = None;
        drop(items);

        // Trigger queue processing
        let _ = self.process_tx.send(()).await;

        Ok(())
    }

    /// Remove a download from the queue
    pub async fn remove_download(&self, download_id: &str) -> Result<(), AppError> {
        // First cancel if active
        let _ = self.cancel_download(download_id).await;

        // Remove from items
        self.items.write().await.remove(download_id);

        // Clean up tokens
        self.cancel_tokens.lock().await.remove(download_id);
        self.pause_flags.lock().await.remove(download_id);

        Ok(())
    }

    /// Set download priority
    pub async fn set_priority(
        &self,
        download_id: &str,
        priority: DownloadPriority,
    ) -> Result<(), AppError> {
        let mut items = self.items.write().await;
        let item = items.get_mut(download_id).ok_or_else(|| {
            AppError::InternalError(format!("Download {} not found", download_id))
        })?;

        item.priority = priority;
        Ok(())
    }

    /// Clear completed downloads from the queue
    pub async fn clear_completed(&self) {
        let mut items = self.items.write().await;
        items.retain(|_, item| item.status != DownloadStatus::Completed);
    }

    /// Clear all failed downloads
    pub async fn clear_failed(&self) {
        let mut items = self.items.write().await;
        items.retain(|_, item| item.status != DownloadStatus::Failed);
    }

    /// Pause all downloads
    pub async fn pause_all(&self) {
        *self.is_paused.write().await = true;

        let items = self.items.read().await;
        for (id, item) in items.iter() {
            if item.status == DownloadStatus::Downloading {
                if let Some(pause_tx) = self.pause_flags.lock().await.get(id) {
                    let _ = pause_tx.send(true);
                }
            }
        }

        // Update status for all active downloads
        drop(items);
        let mut items = self.items.write().await;
        for item in items.values_mut() {
            if item.status == DownloadStatus::Downloading || item.status == DownloadStatus::Queued {
                item.status = DownloadStatus::Paused;
                item.bytes_before_pause = item.downloaded_bytes;
            }
        }
    }

    /// Resume all paused downloads
    pub async fn resume_all(&self) {
        *self.is_paused.write().await = false;

        let mut items = self.items.write().await;
        for item in items.values_mut() {
            if item.status == DownloadStatus::Paused {
                item.status = DownloadStatus::Queued;
            }
        }
        drop(items);

        // Trigger queue processing
        let _ = self.process_tx.send(()).await;
    }

    /// Cancel all downloads
    pub async fn cancel_all(&self) {
        let items = self.items.read().await;
        for (id, item) in items.iter() {
            if item.status == DownloadStatus::Downloading {
                if let Some(cancel_tx) = self.cancel_tokens.lock().await.get(id) {
                    let _ = cancel_tx.send(true);
                }
            }
        }

        drop(items);
        let mut items = self.items.write().await;
        for item in items.values_mut() {
            match item.status {
                DownloadStatus::Downloading
                | DownloadStatus::Queued
                | DownloadStatus::Paused
                | DownloadStatus::Retrying => {
                    item.status = DownloadStatus::Cancelled;
                }
                _ => {}
            }
        }
    }

    /// Get the next download to process from the queue
    pub async fn get_next_download(&self) -> Option<DownloadQueueItem> {
        if *self.is_paused.read().await {
            return None;
        }

        let items = self.items.read().await;
        let mut candidates: Vec<_> = items
            .values()
            .filter(|item| item.status == DownloadStatus::Queued)
            .cloned()
            .collect();

        // Sort by priority (high first) then by added_at (oldest first)
        candidates.sort_by(|a, b| {
            b.priority
                .cmp(&a.priority)
                .then_with(|| a.added_at.cmp(&b.added_at))
        });

        candidates.into_iter().next()
    }

    /// Process a single download
    pub async fn process_download<R: tauri::Runtime>(
        &self,
        download_id: &str,
        client: &Client,
        app_handle: &tauri::AppHandle<R>,
    ) -> Result<(), AppError> {
        // Acquire semaphore permit
        let _permit = self.semaphore.acquire().await.map_err(|_| {
            AppError::InternalError("Failed to acquire download semaphore".to_string())
        })?;

        // Set up cancel and pause tokens
        let (cancel_tx, cancel_rx) = watch::channel(false);
        let (pause_tx, pause_rx) = watch::channel(false);

        {
            let mut cancel_tokens = self.cancel_tokens.lock().await;
            cancel_tokens.insert(download_id.to_string(), cancel_tx);
        }
        {
            let mut pause_flags = self.pause_flags.lock().await;
            pause_flags.insert(download_id.to_string(), pause_tx);
        }

        // Update status to downloading
        let item = {
            let mut items = self.items.write().await;
            let item = items.get_mut(download_id).ok_or_else(|| {
                AppError::InternalError(format!("Download {} not found", download_id))
            })?;
            item.status = DownloadStatus::Downloading;
            item.started_at = Some(
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap()
                    .as_millis() as u64,
            );
            item.clone()
        };

        // Emit state update
        self.emit_state_update(app_handle).await;

        // Perform the download
        let result = self
            .download_with_retry(&item, client, app_handle, cancel_rx, pause_rx)
            .await;

        // Clean up tokens
        {
            let mut cancel_tokens = self.cancel_tokens.lock().await;
            cancel_tokens.remove(download_id);
        }
        {
            let mut pause_flags = self.pause_flags.lock().await;
            pause_flags.remove(download_id);
        }

        // Update final status
        {
            let mut items = self.items.write().await;
            if let Some(item) = items.get_mut(download_id) {
                match &result {
                    Ok(_) => {
                        item.status = DownloadStatus::Completed;
                        item.downloaded_bytes = item.total_bytes;
                        item.percentage = 100.0;
                        item.completed_at = Some(
                            std::time::SystemTime::now()
                                .duration_since(std::time::UNIX_EPOCH)
                                .unwrap()
                                .as_millis() as u64,
                        );
                    }
                    Err(e) => {
                        let error_msg = e.to_string();
                        if error_msg.contains("cancelled") {
                            item.status = DownloadStatus::Cancelled;
                        } else if error_msg.contains("paused") {
                            item.status = DownloadStatus::Paused;
                        } else {
                            item.status = DownloadStatus::Failed;
                            item.error_message = Some(error_msg);
                        }
                    }
                }
            }
        }

        // Emit final state update
        self.emit_state_update(app_handle).await;

        result
    }

    /// Download with automatic retry
    async fn download_with_retry<R: tauri::Runtime>(
        &self,
        item: &DownloadQueueItem,
        client: &Client,
        app_handle: &tauri::AppHandle<R>,
        cancel_rx: watch::Receiver<bool>,
        pause_rx: watch::Receiver<bool>,
    ) -> Result<(), AppError> {
        let settings = self.settings.read().await.clone();
        let mut retry_count = 0;

        loop {
            let result = self
                .execute_download(
                    item,
                    client,
                    app_handle,
                    cancel_rx.clone(),
                    pause_rx.clone(),
                )
                .await;

            match result {
                Ok(_) => return Ok(()),
                Err(e) => {
                    let error_msg = e.to_string();

                    // Don't retry for cancellation or pause
                    if error_msg.contains("cancelled") || error_msg.contains("paused") {
                        return Err(e);
                    }

                    // Check if we should retry
                    retry_count += 1;
                    if retry_count >= settings.max_retries {
                        return Err(e);
                    }

                    // Only retry on network errors
                    if is_retryable_error(&e) {
                        log::info!(
                            "Retrying download {} (attempt {}/{}): {}",
                            item.id,
                            retry_count,
                            settings.max_retries,
                            error_msg
                        );

                        // Update status to retrying
                        {
                            let mut items = self.items.write().await;
                            if let Some(queue_item) = items.get_mut(&item.id) {
                                queue_item.status = DownloadStatus::Retrying;
                                queue_item.retry_count = retry_count;
                            }
                        }
                        self.emit_state_update(app_handle).await;

                        // Wait before retry
                        tokio::time::sleep(tokio::time::Duration::from_millis(
                            settings.retry_delay_ms,
                        ))
                        .await;

                        // Check if cancelled during wait
                        if *cancel_rx.borrow() {
                            return Err(AppError::DownloadFailed(
                                item.object_key.clone(),
                                "Download cancelled by user".to_string(),
                            ));
                        }
                    } else {
                        return Err(e);
                    }
                }
            }
        }
    }

    /// Execute the actual download
    async fn execute_download<R: tauri::Runtime>(
        &self,
        item: &DownloadQueueItem,
        client: &Client,
        app_handle: &tauri::AppHandle<R>,
        cancel_rx: watch::Receiver<bool>,
        pause_rx: watch::Receiver<bool>,
    ) -> Result<(), AppError> {
        use tokio::io::AsyncReadExt;

        // Check if already cancelled
        if *cancel_rx.borrow() {
            return Err(AppError::DownloadFailed(
                item.object_key.clone(),
                "Download cancelled by user".to_string(),
            ));
        }

        // Download the object
        let get_result = client
            .get_object()
            .bucket(&item.bucket_name)
            .key(&item.object_key)
            .send()
            .await
            .map_err(|err| {
                let err_string = err.to_string();
                if let Some(service_err) = err.as_service_error() {
                    let code = service_err.meta().code().unwrap_or("Unknown");
                    let message = service_err.meta().message().unwrap_or(&err_string);
                    return s3_error_mapping::map_s3_error_code(code, message);
                }
                s3_error_mapping::map_network_error(&err_string)
            })?;

        // Create file for writing
        let save_path = PathBuf::from(&item.save_path);
        if let Some(parent) = save_path.parent() {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(|e| AppError::DownloadFailed(item.object_key.clone(), e.to_string()))?;
        }

        let mut file = File::create(&save_path)
            .await
            .map_err(|e| AppError::DownloadFailed(item.object_key.clone(), e.to_string()))?;

        // Read and write in chunks with progress tracking
        let mut body = get_result.body.into_async_read();
        let mut downloaded_bytes: u64 = 0;
        let mut buffer = vec![0u8; 64 * 1024]; // 64KB buffer
        let start_time = std::time::Instant::now();
        let mut last_progress_emit = start_time;

        loop {
            // Check for cancellation
            if *cancel_rx.borrow() {
                let _ = tokio::fs::remove_file(&save_path).await;
                return Err(AppError::DownloadFailed(
                    item.object_key.clone(),
                    "Download cancelled by user".to_string(),
                ));
            }

            // Check for pause
            if *pause_rx.borrow() {
                return Err(AppError::DownloadFailed(
                    item.object_key.clone(),
                    "Download paused by user".to_string(),
                ));
            }

            let bytes_read = body
                .read(&mut buffer)
                .await
                .map_err(|e| AppError::DownloadFailed(item.object_key.clone(), e.to_string()))?;

            if bytes_read == 0 {
                break; // EOF
            }

            file.write_all(&buffer[..bytes_read])
                .await
                .map_err(|e| AppError::DownloadFailed(item.object_key.clone(), e.to_string()))?;

            downloaded_bytes += bytes_read as u64;

            // Update progress every 100ms
            let now = std::time::Instant::now();
            if now.duration_since(last_progress_emit).as_millis() >= 100
                || downloaded_bytes == item.total_bytes
            {
                let elapsed_secs = start_time.elapsed().as_secs_f64();
                let bytes_per_second = if elapsed_secs > 0.0 {
                    downloaded_bytes as f64 / elapsed_secs
                } else {
                    0.0
                };

                let remaining_bytes = item.total_bytes.saturating_sub(downloaded_bytes);
                let eta_seconds = if bytes_per_second > 0.0 {
                    (remaining_bytes as f64 / bytes_per_second) as u64
                } else {
                    0
                };

                let percentage = if item.total_bytes > 0 {
                    (downloaded_bytes as f64 / item.total_bytes as f64) * 100.0
                } else {
                    100.0
                };

                // Update item in queue
                {
                    let mut items = self.items.write().await;
                    if let Some(queue_item) = items.get_mut(&item.id) {
                        queue_item.downloaded_bytes = downloaded_bytes;
                        queue_item.percentage = percentage;
                        queue_item.speed = format_speed(bytes_per_second);
                        queue_item.eta = format_eta(eta_seconds);
                    }
                }

                // Emit state update
                self.emit_state_update(app_handle).await;
                last_progress_emit = now;
            }
        }

        // Ensure file is flushed
        file.flush()
            .await
            .map_err(|e| AppError::DownloadFailed(item.object_key.clone(), e.to_string()))?;

        Ok(())
    }

    /// Emit queue state update to frontend
    pub async fn emit_state_update<R: tauri::Runtime>(&self, app_handle: &tauri::AppHandle<R>) {
        let state = self.get_queue_state().await;
        let _ = app_handle.emit("download-queue-update", &state);
    }

    /// Trigger queue processing
    pub async fn trigger_process(&self) {
        let _ = self.process_tx.send(()).await;
    }
}

/// Check if an error is retryable
fn is_retryable_error(error: &AppError) -> bool {
    matches!(
        error,
        AppError::ConnectionTimeout
            | AppError::NetworkError(_)
            | AppError::ConnectionFailed(_)
            | AppError::EndpointUnreachable(_)
    )
}

/// Format bytes per second into human-readable speed
fn format_speed(bytes_per_second: f64) -> String {
    const KB: f64 = 1024.0;
    const MB: f64 = KB * 1024.0;
    const GB: f64 = MB * 1024.0;

    if bytes_per_second < KB {
        format!("{:.0} B/s", bytes_per_second)
    } else if bytes_per_second < MB {
        format!("{:.1} KB/s", bytes_per_second / KB)
    } else if bytes_per_second < GB {
        format!("{:.2} MB/s", bytes_per_second / MB)
    } else {
        format!("{:.2} GB/s", bytes_per_second / GB)
    }
}

/// Format seconds into human-readable time
fn format_eta(seconds: u64) -> String {
    if seconds < 60 {
        format!("{}s", seconds)
    } else if seconds < 3600 {
        let mins = seconds / 60;
        let secs = seconds % 60;
        if secs > 0 {
            format!("{}m {}s", mins, secs)
        } else {
            format!("{}m", mins)
        }
    } else {
        let hours = seconds / 3600;
        let mins = (seconds % 3600) / 60;
        if mins > 0 {
            format!("{}h {}m", hours, mins)
        } else {
            format!("{}h", hours)
        }
    }
}

/// Extract filename from object key
fn extract_filename(object_key: &str) -> String {
    object_key
        .split('/')
        .last()
        .unwrap_or(object_key)
        .to_string()
}

/// Get the default download directory
fn get_default_download_dir() -> Result<PathBuf, AppError> {
    directories::UserDirs::new()
        .and_then(|dirs| dirs.download_dir().map(|p| p.to_path_buf()))
        .or_else(|| directories::UserDirs::new().map(|dirs| dirs.home_dir().to_path_buf()))
        .ok_or_else(|| {
            AppError::InternalError("Could not determine download directory".to_string())
        })
}
