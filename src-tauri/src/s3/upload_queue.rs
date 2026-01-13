//! Upload Queue Management Module
//!
//! This module provides an upload queue system with support for:
//! - Queuing multiple uploads
//! - Concurrent upload limits
//! - Pause/resume functionality
//! - Automatic retry on network failures
//! - Priority management

use aws_sdk_s3::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::Emitter;
use tokio::sync::{mpsc, watch, Mutex, RwLock, Semaphore};

use crate::errors::AppError;
use crate::models::bucket::validation;

use super::upload::{upload_object, UploadObjectInput};

/// Upload item status
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum UploadStatus {
    /// Waiting in queue
    Queued,
    /// Currently uploading
    Uploading,
    /// Upload paused
    Paused,
    /// Upload completed successfully
    Completed,
    /// Upload cancelled by user
    Cancelled,
    /// Upload failed with error
    Failed,
    /// Waiting before retry
    Retrying,
}

impl std::fmt::Display for UploadStatus {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            UploadStatus::Queued => write!(f, "queued"),
            UploadStatus::Uploading => write!(f, "uploading"),
            UploadStatus::Paused => write!(f, "paused"),
            UploadStatus::Completed => write!(f, "completed"),
            UploadStatus::Cancelled => write!(f, "cancelled"),
            UploadStatus::Failed => write!(f, "failed"),
            UploadStatus::Retrying => write!(f, "retrying"),
        }
    }
}

/// Upload priority levels
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum UploadPriority {
    Low = 0,
    Normal = 1,
    High = 2,
}

impl Default for UploadPriority {
    fn default() -> Self {
        UploadPriority::Normal
    }
}

/// A single upload item in the queue
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadQueueItem {
    /// Unique identifier for this upload
    pub id: String,
    /// Connection ID to use
    pub connection_id: String,
    /// Bucket name
    pub bucket_name: String,
    /// Local file path
    pub file_path: String,
    /// File name (extracted from file path)
    pub file_name: String,
    /// Object key (destination path in S3)
    pub object_key: String,
    /// Current status
    pub status: UploadStatus,
    /// Upload priority
    pub priority: UploadPriority,
    /// Total bytes to upload
    pub total_bytes: u64,
    /// Bytes uploaded so far
    pub uploaded_bytes: u64,
    /// Upload percentage (0-100)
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
    /// Timestamp when upload started
    pub started_at: Option<u64>,
    /// Timestamp when upload completed
    pub completed_at: Option<u64>,
    /// Bytes uploaded before pause (for resume tracking)
    pub bytes_before_pause: u64,
}

/// Input for adding items to the upload queue
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddToUploadQueueInput {
    /// Connection ID to use
    pub connection_id: String,
    /// Bucket name
    pub bucket_name: String,
    /// File paths to add to queue
    pub file_paths: Vec<String>,
    /// Optional prefix for destination keys (e.g., "folder/subfolder/")
    pub destination_prefix: Option<String>,
    /// Priority for these uploads
    #[serde(default)]
    pub priority: UploadPriority,
}

/// Response from adding items to queue
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AddToUploadQueueResponse {
    /// IDs of the newly queued uploads
    pub upload_ids: Vec<String>,
    /// Number of items added
    pub added_count: usize,
}

/// Input for queue operations on a single upload
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadQueueItemInput {
    /// The upload ID to operate on
    pub upload_id: String,
}

/// Input for changing upload priority
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetUploadPriorityInput {
    /// The upload ID
    pub upload_id: String,
    /// New priority
    pub priority: UploadPriority,
}

/// Upload queue settings
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadQueueSettings {
    /// Maximum concurrent uploads
    pub max_concurrent: usize,
    /// Maximum retry attempts for failed uploads
    pub max_retries: u32,
    /// Delay between retries (in milliseconds)
    pub retry_delay_ms: u64,
    /// Whether to auto-start uploads when added
    pub auto_start: bool,
}

impl Default for UploadQueueSettings {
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
pub struct UploadQueueStateUpdate {
    /// All items in the queue
    pub items: Vec<UploadQueueItem>,
    /// Current queue settings
    pub settings: UploadQueueSettings,
    /// Number of active uploads
    pub active_count: usize,
    /// Number of queued uploads
    pub queued_count: usize,
    /// Number of completed uploads
    pub completed_count: usize,
    /// Number of failed uploads
    pub failed_count: usize,
    /// Total bytes across all uploads
    pub total_bytes: u64,
    /// Total bytes uploaded
    pub total_uploaded_bytes: u64,
    /// Overall percentage
    pub overall_percentage: f64,
}

/// Upload queue manager
pub struct UploadQueueManager {
    /// Queue items indexed by ID
    items: Arc<RwLock<HashMap<String, UploadQueueItem>>>,
    /// Queue settings
    settings: Arc<RwLock<UploadQueueSettings>>,
    /// Semaphore for controlling concurrent uploads
    semaphore: Arc<Semaphore>,
    /// Cancel tokens for active uploads
    cancel_tokens: Arc<Mutex<HashMap<String, watch::Sender<bool>>>>,
    /// Pause flags for uploads
    pause_flags: Arc<Mutex<HashMap<String, watch::Sender<bool>>>>,
    /// Channel to trigger queue processing
    process_tx: mpsc::Sender<()>,
    /// Whether the queue is paused globally
    is_paused: Arc<RwLock<bool>>,
}

impl UploadQueueManager {
    /// Create a new upload queue manager
    pub fn new() -> (Self, mpsc::Receiver<()>) {
        let settings = UploadQueueSettings::default();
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
    pub async fn get_settings(&self) -> UploadQueueSettings {
        self.settings.read().await.clone()
    }

    /// Update queue settings
    pub async fn update_settings(&self, new_settings: UploadQueueSettings) {
        let old_max = self.settings.read().await.max_concurrent;
        let new_max = new_settings.max_concurrent;

        *self.settings.write().await = new_settings;

        // If max concurrent changed, log the change
        if new_max != old_max {
            log::info!(
                "Concurrent upload limit changed from {} to {}",
                old_max,
                new_max
            );
        }
    }

    /// Add items to the upload queue
    pub async fn add_to_queue(
        &self,
        input: AddToUploadQueueInput,
    ) -> Result<AddToUploadQueueResponse, AppError> {
        // Validate bucket name
        validation::validate_bucket_name(&input.bucket_name)
            .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

        let settings = self.settings.read().await.clone();
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;

        let mut upload_ids = Vec::new();

        for file_path in &input.file_paths {
            // Validate file exists and is a file
            let path = PathBuf::from(file_path);
            if !path.exists() {
                return Err(AppError::UploadFailed(
                    file_path.clone(),
                    "File not found".to_string(),
                ));
            }
            if !path.is_file() {
                return Err(AppError::UploadFailed(
                    file_path.clone(),
                    "Path is not a file".to_string(),
                ));
            }

            // Get file size
            let metadata = std::fs::metadata(&path).map_err(|e| {
                AppError::UploadFailed(file_path.clone(), format!("Cannot read file: {}", e))
            })?;
            let total_bytes = metadata.len();

            // Extract filename
            let file_name = path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or(file_path)
                .to_string();

            // Build object key
            let object_key = if let Some(ref prefix) = input.destination_prefix {
                let prefix = prefix.trim_end_matches('/');
                if prefix.is_empty() {
                    file_name.clone()
                } else {
                    format!("{}/{}", prefix, file_name)
                }
            } else {
                file_name.clone()
            };

            let upload_id = uuid::Uuid::new_v4().to_string();

            let item = UploadQueueItem {
                id: upload_id.clone(),
                connection_id: input.connection_id.clone(),
                bucket_name: input.bucket_name.clone(),
                file_path: file_path.clone(),
                file_name,
                object_key,
                status: UploadStatus::Queued,
                priority: input.priority,
                total_bytes,
                uploaded_bytes: 0,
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

            self.items.write().await.insert(upload_id.clone(), item);
            upload_ids.push(upload_id);
        }

        // Trigger queue processing if auto-start is enabled
        if settings.auto_start {
            let _ = self.process_tx.send(()).await;
        }

        Ok(AddToUploadQueueResponse {
            added_count: upload_ids.len(),
            upload_ids,
        })
    }

    /// Get all queue items
    pub async fn get_queue_items(&self) -> Vec<UploadQueueItem> {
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
    pub async fn get_queue_state(&self) -> UploadQueueStateUpdate {
        let items = self.get_queue_items().await;
        let settings = self.settings.read().await.clone();

        let mut active_count = 0;
        let mut queued_count = 0;
        let mut completed_count = 0;
        let mut failed_count = 0;
        let mut total_bytes: u64 = 0;
        let mut total_uploaded_bytes: u64 = 0;

        for item in &items {
            match item.status {
                UploadStatus::Uploading => active_count += 1,
                UploadStatus::Queued | UploadStatus::Retrying => queued_count += 1,
                UploadStatus::Completed => completed_count += 1,
                UploadStatus::Failed => failed_count += 1,
                _ => {}
            }
            total_bytes += item.total_bytes;
            total_uploaded_bytes += item.uploaded_bytes;
        }

        let overall_percentage = if total_bytes > 0 {
            (total_uploaded_bytes as f64 / total_bytes as f64) * 100.0
        } else {
            0.0
        };

        UploadQueueStateUpdate {
            items,
            settings,
            active_count,
            queued_count,
            completed_count,
            failed_count,
            total_bytes,
            total_uploaded_bytes,
            overall_percentage,
        }
    }

    /// Pause a specific upload
    pub async fn pause_upload(&self, upload_id: &str) -> Result<(), AppError> {
        let mut items = self.items.write().await;
        let item = items
            .get_mut(upload_id)
            .ok_or_else(|| AppError::InternalError(format!("Upload {} not found", upload_id)))?;

        match item.status {
            UploadStatus::Uploading => {
                // Send pause signal
                if let Some(pause_tx) = self.pause_flags.lock().await.get(upload_id) {
                    let _ = pause_tx.send(true);
                }
                item.bytes_before_pause = item.uploaded_bytes;
                item.status = UploadStatus::Paused;
                Ok(())
            }
            UploadStatus::Queued => {
                item.status = UploadStatus::Paused;
                Ok(())
            }
            _ => Err(AppError::InternalError(format!(
                "Cannot pause upload in {} status",
                item.status
            ))),
        }
    }

    /// Resume a paused upload
    pub async fn resume_upload(&self, upload_id: &str) -> Result<(), AppError> {
        let mut items = self.items.write().await;
        let item = items
            .get_mut(upload_id)
            .ok_or_else(|| AppError::InternalError(format!("Upload {} not found", upload_id)))?;

        if item.status != UploadStatus::Paused {
            return Err(AppError::InternalError(format!(
                "Cannot resume upload in {} status",
                item.status
            )));
        }

        item.status = UploadStatus::Queued;
        drop(items);

        // Trigger queue processing
        let _ = self.process_tx.send(()).await;

        Ok(())
    }

    /// Cancel an upload
    pub async fn cancel_upload(&self, upload_id: &str) -> Result<(), AppError> {
        let mut items = self.items.write().await;
        let item = items
            .get_mut(upload_id)
            .ok_or_else(|| AppError::InternalError(format!("Upload {} not found", upload_id)))?;

        match item.status {
            UploadStatus::Uploading => {
                // Send cancel signal
                if let Some(cancel_tx) = self.cancel_tokens.lock().await.get(upload_id) {
                    let _ = cancel_tx.send(true);
                }
                item.status = UploadStatus::Cancelled;
            }
            UploadStatus::Queued | UploadStatus::Paused | UploadStatus::Retrying => {
                item.status = UploadStatus::Cancelled;
            }
            UploadStatus::Completed | UploadStatus::Cancelled | UploadStatus::Failed => {
                // Already in terminal state, nothing to do
            }
        }

        Ok(())
    }

    /// Retry a failed upload
    pub async fn retry_upload(&self, upload_id: &str) -> Result<(), AppError> {
        let mut items = self.items.write().await;
        let item = items
            .get_mut(upload_id)
            .ok_or_else(|| AppError::InternalError(format!("Upload {} not found", upload_id)))?;

        if item.status != UploadStatus::Failed {
            return Err(AppError::InternalError(format!(
                "Cannot retry upload in {} status",
                item.status
            )));
        }

        item.status = UploadStatus::Queued;
        item.retry_count = 0;
        item.uploaded_bytes = 0;
        item.bytes_before_pause = 0;
        item.percentage = 0.0;
        item.error_message = None;
        drop(items);

        // Trigger queue processing
        let _ = self.process_tx.send(()).await;

        Ok(())
    }

    /// Remove an upload from the queue
    pub async fn remove_upload(&self, upload_id: &str) -> Result<(), AppError> {
        // First cancel if active
        let _ = self.cancel_upload(upload_id).await;

        // Remove from items
        self.items.write().await.remove(upload_id);

        // Clean up tokens
        self.cancel_tokens.lock().await.remove(upload_id);
        self.pause_flags.lock().await.remove(upload_id);

        Ok(())
    }

    /// Set upload priority
    pub async fn set_priority(
        &self,
        upload_id: &str,
        priority: UploadPriority,
    ) -> Result<(), AppError> {
        let mut items = self.items.write().await;
        let item = items
            .get_mut(upload_id)
            .ok_or_else(|| AppError::InternalError(format!("Upload {} not found", upload_id)))?;

        item.priority = priority;
        Ok(())
    }

    /// Clear completed uploads from the queue
    pub async fn clear_completed(&self) {
        let mut items = self.items.write().await;
        items.retain(|_, item| item.status != UploadStatus::Completed);
    }

    /// Clear all failed uploads
    pub async fn clear_failed(&self) {
        let mut items = self.items.write().await;
        items.retain(|_, item| item.status != UploadStatus::Failed);
    }

    /// Pause all uploads
    pub async fn pause_all(&self) {
        *self.is_paused.write().await = true;

        let items = self.items.read().await;
        for (id, item) in items.iter() {
            if item.status == UploadStatus::Uploading {
                if let Some(pause_tx) = self.pause_flags.lock().await.get(id) {
                    let _ = pause_tx.send(true);
                }
            }
        }

        // Update status for all active uploads
        drop(items);
        let mut items = self.items.write().await;
        for item in items.values_mut() {
            if item.status == UploadStatus::Uploading || item.status == UploadStatus::Queued {
                item.status = UploadStatus::Paused;
                item.bytes_before_pause = item.uploaded_bytes;
            }
        }
    }

    /// Resume all paused uploads
    pub async fn resume_all(&self) {
        *self.is_paused.write().await = false;

        let mut items = self.items.write().await;
        for item in items.values_mut() {
            if item.status == UploadStatus::Paused {
                item.status = UploadStatus::Queued;
            }
        }
        drop(items);

        // Trigger queue processing
        let _ = self.process_tx.send(()).await;
    }

    /// Cancel all uploads
    pub async fn cancel_all(&self) {
        let items = self.items.read().await;
        for (id, item) in items.iter() {
            if item.status == UploadStatus::Uploading {
                if let Some(cancel_tx) = self.cancel_tokens.lock().await.get(id) {
                    let _ = cancel_tx.send(true);
                }
            }
        }

        drop(items);
        let mut items = self.items.write().await;
        for item in items.values_mut() {
            match item.status {
                UploadStatus::Uploading
                | UploadStatus::Queued
                | UploadStatus::Paused
                | UploadStatus::Retrying => {
                    item.status = UploadStatus::Cancelled;
                }
                _ => {}
            }
        }
    }

    /// Get the next upload to process from the queue
    pub async fn get_next_upload(&self) -> Option<UploadQueueItem> {
        if *self.is_paused.read().await {
            return None;
        }

        let items = self.items.read().await;
        let mut candidates: Vec<_> = items
            .values()
            .filter(|item| item.status == UploadStatus::Queued)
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

    /// Process a single upload
    pub async fn process_upload<R: tauri::Runtime>(
        &self,
        upload_id: &str,
        client: &Client,
        app_handle: &tauri::AppHandle<R>,
    ) -> Result<(), AppError> {
        // Acquire semaphore permit
        let _permit = self.semaphore.acquire().await.map_err(|_| {
            AppError::InternalError("Failed to acquire upload semaphore".to_string())
        })?;

        // Set up cancel and pause tokens
        let (cancel_tx, cancel_rx) = watch::channel(false);
        let (pause_tx, pause_rx) = watch::channel(false);

        {
            let mut cancel_tokens = self.cancel_tokens.lock().await;
            cancel_tokens.insert(upload_id.to_string(), cancel_tx);
        }
        {
            let mut pause_flags = self.pause_flags.lock().await;
            pause_flags.insert(upload_id.to_string(), pause_tx);
        }

        // Update status to uploading
        let item = {
            let mut items = self.items.write().await;
            let item = items.get_mut(upload_id).ok_or_else(|| {
                AppError::InternalError(format!("Upload {} not found", upload_id))
            })?;
            item.status = UploadStatus::Uploading;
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

        // Perform the upload
        let result = self
            .upload_with_retry(&item, client, app_handle, cancel_rx, pause_rx)
            .await;

        // Clean up tokens
        {
            let mut cancel_tokens = self.cancel_tokens.lock().await;
            cancel_tokens.remove(upload_id);
        }
        {
            let mut pause_flags = self.pause_flags.lock().await;
            pause_flags.remove(upload_id);
        }

        // Update final status
        {
            let mut items = self.items.write().await;
            if let Some(item) = items.get_mut(upload_id) {
                match &result {
                    Ok(_) => {
                        item.status = UploadStatus::Completed;
                        item.uploaded_bytes = item.total_bytes;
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
                            item.status = UploadStatus::Cancelled;
                        } else if error_msg.contains("paused") {
                            item.status = UploadStatus::Paused;
                        } else {
                            item.status = UploadStatus::Failed;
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

    /// Upload with automatic retry
    async fn upload_with_retry<R: tauri::Runtime>(
        &self,
        item: &UploadQueueItem,
        client: &Client,
        app_handle: &tauri::AppHandle<R>,
        cancel_rx: watch::Receiver<bool>,
        pause_rx: watch::Receiver<bool>,
    ) -> Result<(), AppError> {
        let settings = self.settings.read().await.clone();
        let mut retry_count = 0;

        loop {
            let result = self
                .execute_upload(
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
                            "Retrying upload {} (attempt {}/{}): {}",
                            item.id,
                            retry_count,
                            settings.max_retries,
                            error_msg
                        );

                        // Update status to retrying
                        {
                            let mut items = self.items.write().await;
                            if let Some(queue_item) = items.get_mut(&item.id) {
                                queue_item.status = UploadStatus::Retrying;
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
                            return Err(AppError::UploadFailed(
                                item.object_key.clone(),
                                "Upload cancelled by user".to_string(),
                            ));
                        }
                    } else {
                        return Err(e);
                    }
                }
            }
        }
    }

    /// Execute the actual upload
    async fn execute_upload<R: tauri::Runtime>(
        &self,
        item: &UploadQueueItem,
        client: &Client,
        app_handle: &tauri::AppHandle<R>,
        cancel_rx: watch::Receiver<bool>,
        pause_rx: watch::Receiver<bool>,
    ) -> Result<(), AppError> {
        // Check if already cancelled
        if *cancel_rx.borrow() {
            return Err(AppError::UploadFailed(
                item.object_key.clone(),
                "Upload cancelled by user".to_string(),
            ));
        }

        // Check if paused
        if *pause_rx.borrow() {
            return Err(AppError::UploadFailed(
                item.object_key.clone(),
                "Upload paused by user".to_string(),
            ));
        }

        // Create input for upload_object
        let input = UploadObjectInput {
            bucket_name: item.bucket_name.clone(),
            connection_id: item.connection_id.clone(),
            file_path: item.file_path.clone(),
            object_key: Some(item.object_key.clone()),
            prefix: None,
            bandwidth_limit: None, // Use global throttle settings
        };

        // Clone values for progress monitoring
        let items_clone = self.items.clone();
        let item_id = item.id.clone();

        // Create a task to monitor progress events and update our queue item
        let progress_task = {
            let items = items_clone;
            let id = item_id;

            tokio::spawn(async move {
                // This runs while upload_object is executing
                // Progress updates come through events, we just need to periodically
                // check if the upload is still running
                loop {
                    tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;

                    // Check if the item is still uploading
                    let items_guard = items.read().await;
                    if let Some(item) = items_guard.get(&id) {
                        if item.status != UploadStatus::Uploading {
                            break;
                        }
                    } else {
                        break;
                    }
                }
            })
        };

        // Perform the upload using the existing upload_object function
        let result = upload_object(client, &input, &item.id, app_handle, cancel_rx.clone()).await;

        // Cancel the progress monitoring task
        progress_task.abort();

        match result {
            Ok(_) => Ok(()),
            Err(e) => {
                let error_msg = e.to_string();
                if error_msg.contains("cancelled") {
                    Err(AppError::UploadFailed(
                        item.object_key.clone(),
                        "Upload cancelled by user".to_string(),
                    ))
                } else if *pause_rx.borrow() {
                    Err(AppError::UploadFailed(
                        item.object_key.clone(),
                        "Upload paused by user".to_string(),
                    ))
                } else {
                    Err(e)
                }
            }
        }
    }

    /// Emit queue state update to frontend
    pub async fn emit_state_update<R: tauri::Runtime>(&self, app_handle: &tauri::AppHandle<R>) {
        let state = self.get_queue_state().await;
        let _ = app_handle.emit("upload-queue-update", &state);
    }

    /// Trigger queue processing
    pub async fn trigger_process(&self) {
        let _ = self.process_tx.send(()).await;
    }

    /// Update an item's progress from upload events
    pub async fn update_item_progress(
        &self,
        upload_id: &str,
        uploaded_bytes: u64,
        percentage: f64,
        speed: String,
        eta: String,
    ) {
        let mut items = self.items.write().await;
        if let Some(item) = items.get_mut(upload_id) {
            item.uploaded_bytes = uploaded_bytes;
            item.percentage = percentage;
            item.speed = speed;
            item.eta = eta;
        }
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
