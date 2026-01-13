//! Activity Log Manager
//!
//! This module provides a thread-safe manager for tracking and persisting
//! activity logs. It handles in-memory caching, disk persistence, and log rotation.

use crate::errors::AppError;
use crate::models::{
    ActivityLogEntry, ActivityLogQuery, ActivityLogResponse, ActivityLogSettings, ActivityLogStats,
    ActivityLogStorage, ActivityOperationType, ActivityStatus,
};
use directories::ProjectDirs;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::Emitter;
use tokio::sync::RwLock;

/// File name for activity log storage
const ACTIVITY_LOG_FILE: &str = "activity_log.json";

/// Event name for activity log updates
pub const ACTIVITY_LOG_UPDATE_EVENT: &str = "activity-log-update";

/// Activity Log Manager for thread-safe log operations
pub struct ActivityLogManager {
    /// In-memory storage of log entries
    storage: Arc<RwLock<ActivityLogStorage>>,
    /// Data directory for persistence
    data_dir: PathBuf,
    /// App handle for emitting events
    app_handle: Option<Arc<tauri::AppHandle>>,
}

impl ActivityLogManager {
    /// Create a new ActivityLogManager
    pub fn new() -> Result<Self, AppError> {
        let data_dir = Self::get_data_directory()?;

        // Ensure the data directory exists
        fs::create_dir_all(&data_dir).map_err(|e| {
            AppError::InternalError(format!("Failed to create data directory: {}", e))
        })?;

        // Load existing storage or create new
        let storage = Self::load_storage(&data_dir)?;

        Ok(Self {
            storage: Arc::new(RwLock::new(storage)),
            data_dir,
            app_handle: None,
        })
    }

    /// Set the app handle for event emission
    pub fn set_app_handle(&mut self, app_handle: tauri::AppHandle) {
        self.app_handle = Some(Arc::new(app_handle));
    }

    /// Get the application data directory
    fn get_data_directory() -> Result<PathBuf, AppError> {
        ProjectDirs::from("com", "obj", "Obj")
            .map(|dirs| dirs.data_dir().to_path_buf())
            .ok_or_else(|| {
                AppError::InternalError(
                    "Could not determine application data directory".to_string(),
                )
            })
    }

    /// Get the path to the activity log file
    fn log_file_path(&self) -> PathBuf {
        self.data_dir.join(ACTIVITY_LOG_FILE)
    }

    /// Load storage from disk
    fn load_storage(data_dir: &PathBuf) -> Result<ActivityLogStorage, AppError> {
        let path = data_dir.join(ACTIVITY_LOG_FILE);

        if !path.exists() {
            return Ok(ActivityLogStorage::default());
        }

        let content = fs::read_to_string(&path).map_err(|e| {
            AppError::InternalError(format!("Failed to read activity log file: {}", e))
        })?;

        match serde_json::from_str(&content) {
            Ok(storage) => Ok(storage),
            Err(e) => {
                log::warn!("Failed to parse activity log file, starting fresh: {}", e);
                // Return empty storage if parsing fails (corrupted file)
                Ok(ActivityLogStorage::default())
            }
        }
    }

    /// Save storage to disk
    async fn save_storage(&self) -> Result<(), AppError> {
        let storage = self.storage.read().await;

        if !storage.settings.persist_to_disk {
            return Ok(());
        }

        let path = self.log_file_path();
        let content = serde_json::to_string_pretty(&*storage).map_err(|e| {
            AppError::SerializationFailed(format!("Failed to serialize activity log: {}", e))
        })?;

        fs::write(&path, content).map_err(|e| {
            AppError::InternalError(format!("Failed to write activity log file: {}", e))
        })
    }

    /// Add a new log entry
    pub async fn add_entry(&self, entry: ActivityLogEntry) -> Result<String, AppError> {
        let entry_id = entry.id.clone();

        {
            let mut storage = self.storage.write().await;

            // Add the entry
            storage.entries.insert(0, entry.clone());

            // Enforce maximum entries limit
            let max_entries = storage.settings.max_entries;
            if storage.entries.len() > max_entries {
                storage.entries.truncate(max_entries);
            }

            // Check if rotation is needed
            self.maybe_rotate(&mut storage).await;
        }

        // Save to disk
        self.save_storage().await?;

        // Emit update event
        self.emit_update().await;

        Ok(entry_id)
    }

    /// Update an existing log entry
    pub async fn update_entry(&self, entry: ActivityLogEntry) -> Result<(), AppError> {
        {
            let mut storage = self.storage.write().await;

            // Find and update the entry
            if let Some(existing) = storage.entries.iter_mut().find(|e| e.id == entry.id) {
                *existing = entry.clone();
            } else {
                return Err(AppError::InternalError(format!(
                    "Activity log entry '{}' not found",
                    entry.id
                )));
            }
        }

        // Save to disk
        self.save_storage().await?;

        // Emit update event
        self.emit_update().await;

        Ok(())
    }

    /// Mark an entry as completed
    pub async fn complete_entry(&self, entry_id: &str) -> Result<(), AppError> {
        {
            let mut storage = self.storage.write().await;

            if let Some(entry) = storage.entries.iter_mut().find(|e| e.id == entry_id) {
                entry.complete();
            } else {
                return Err(AppError::InternalError(format!(
                    "Activity log entry '{}' not found",
                    entry_id
                )));
            }
        }

        self.save_storage().await?;
        self.emit_update().await;

        Ok(())
    }

    /// Mark an entry as failed
    pub async fn fail_entry(
        &self,
        entry_id: &str,
        error_message: String,
        error_code: Option<String>,
    ) -> Result<(), AppError> {
        {
            let mut storage = self.storage.write().await;

            if let Some(entry) = storage.entries.iter_mut().find(|e| e.id == entry_id) {
                entry.fail(error_message, error_code);
            } else {
                return Err(AppError::InternalError(format!(
                    "Activity log entry '{}' not found",
                    entry_id
                )));
            }
        }

        self.save_storage().await?;
        self.emit_update().await;

        Ok(())
    }

    /// Query log entries with filters
    pub async fn query(&self, query: ActivityLogQuery) -> Result<ActivityLogResponse, AppError> {
        let storage = self.storage.read().await;

        let mut entries: Vec<ActivityLogEntry> = storage
            .entries
            .iter()
            .filter(|entry| {
                // Filter by operation type
                if !query.operation_types.is_empty()
                    && !query.operation_types.contains(&entry.operation_type)
                {
                    return false;
                }

                // Filter by status
                if !query.statuses.is_empty() && !query.statuses.contains(&entry.status) {
                    return false;
                }

                // Filter by connection ID
                if let Some(ref conn_id) = query.connection_id {
                    if entry.connection_id.as_ref() != Some(conn_id) {
                        return false;
                    }
                }

                // Filter by bucket name
                if let Some(ref bucket) = query.bucket_name {
                    if entry.bucket_name.as_ref() != Some(bucket) {
                        return false;
                    }
                }

                // Filter by date range
                if let Some(ref start_date) = query.start_date {
                    if entry.timestamp < *start_date {
                        return false;
                    }
                }
                if let Some(ref end_date) = query.end_date {
                    if entry.timestamp > *end_date {
                        return false;
                    }
                }

                // Filter by search term
                if let Some(ref term) = query.search_term {
                    let term_lower = term.to_lowercase();
                    let matches = entry
                        .file_name
                        .as_ref()
                        .map(|f| f.to_lowercase().contains(&term_lower))
                        .unwrap_or(false)
                        || entry
                            .object_key
                            .as_ref()
                            .map(|k| k.to_lowercase().contains(&term_lower))
                            .unwrap_or(false)
                        || entry
                            .bucket_name
                            .as_ref()
                            .map(|b| b.to_lowercase().contains(&term_lower))
                            .unwrap_or(false);
                    if !matches {
                        return false;
                    }
                }

                true
            })
            .cloned()
            .collect();

        let total_count = entries.len();

        // Apply pagination
        let offset = query.offset.unwrap_or(0);
        let limit = query.limit.unwrap_or(100);

        entries = entries.into_iter().skip(offset).take(limit).collect();

        let has_more = offset + entries.len() < total_count;

        Ok(ActivityLogResponse {
            entries,
            total_count,
            has_more,
        })
    }

    /// Get statistics for the activity log
    pub async fn get_stats(&self) -> Result<ActivityLogStats, AppError> {
        let storage = self.storage.read().await;

        let mut by_operation_type: HashMap<String, usize> = HashMap::new();
        let mut by_status: HashMap<String, usize> = HashMap::new();
        let mut total_bytes_transferred: i64 = 0;
        let mut success_count = 0;
        let mut failed_count = 0;

        for entry in &storage.entries {
            // Count by operation type
            *by_operation_type
                .entry(entry.operation_type.label().to_string())
                .or_insert(0) += 1;

            // Count by status
            *by_status
                .entry(entry.status.label().to_string())
                .or_insert(0) += 1;

            // Calculate total bytes for uploads and downloads
            if matches!(
                entry.operation_type,
                ActivityOperationType::Upload | ActivityOperationType::Download
            ) {
                if let Some(size) = entry.size_bytes {
                    total_bytes_transferred += size;
                }
            }

            // Count success/failure
            match entry.status {
                ActivityStatus::Success => success_count += 1,
                ActivityStatus::Failed => failed_count += 1,
                _ => {}
            }
        }

        Ok(ActivityLogStats {
            total_entries: storage.entries.len(),
            by_operation_type,
            by_status,
            total_bytes_transferred,
            formatted_total_transferred: format_bytes(total_bytes_transferred),
            success_count,
            failed_count,
        })
    }

    /// Get current settings
    pub async fn get_settings(&self) -> Result<ActivityLogSettings, AppError> {
        let storage = self.storage.read().await;
        Ok(storage.settings.clone())
    }

    /// Update settings
    pub async fn update_settings(&self, settings: ActivityLogSettings) -> Result<(), AppError> {
        {
            let mut storage = self.storage.write().await;
            storage.settings = settings;

            // Enforce new max_entries limit
            let max_entries = storage.settings.max_entries;
            if storage.entries.len() > max_entries {
                storage.entries.truncate(max_entries);
            }
        }

        self.save_storage().await
    }

    /// Clear all log entries
    pub async fn clear(&self) -> Result<(), AppError> {
        {
            let mut storage = self.storage.write().await;
            storage.entries.clear();
        }

        self.save_storage().await?;
        self.emit_update().await;

        Ok(())
    }

    /// Clear entries older than a certain date
    pub async fn clear_before(&self, before_date: &str) -> Result<usize, AppError> {
        let removed_count;

        {
            let mut storage = self.storage.write().await;
            let original_len = storage.entries.len();
            let before_date_owned = before_date.to_string();
            storage.entries.retain(|e| e.timestamp >= before_date_owned);
            removed_count = original_len - storage.entries.len();
        }

        self.save_storage().await?;
        self.emit_update().await;

        Ok(removed_count)
    }

    /// Check if log rotation is needed and perform it
    async fn maybe_rotate(&self, storage: &mut ActivityLogStorage) {
        let settings = &storage.settings;

        // Check age-based rotation
        if settings.max_age_days > 0 {
            let cutoff = chrono::Utc::now() - chrono::Duration::days(settings.max_age_days as i64);
            let cutoff_str = cutoff.to_rfc3339();

            storage.entries.retain(|e| e.timestamp >= cutoff_str);
        }

        // Update rotation timestamp
        storage.last_rotation = Some(chrono::Utc::now().to_rfc3339());
    }

    /// Emit an update event
    async fn emit_update(&self) {
        if let Some(ref app_handle) = self.app_handle {
            if let Ok(stats) = self.get_stats().await {
                let _ = app_handle.emit(ACTIVITY_LOG_UPDATE_EVENT, &stats);
            }
        }
    }

    /// Export logs to JSON
    pub async fn export(&self) -> Result<String, AppError> {
        let storage = self.storage.read().await;
        serde_json::to_string_pretty(&storage.entries).map_err(|e| {
            AppError::SerializationFailed(format!("Failed to export activity log: {}", e))
        })
    }
}

/// Format bytes to human-readable string
fn format_bytes(bytes: i64) -> String {
    const KB: i64 = 1024;
    const MB: i64 = KB * 1024;
    const GB: i64 = MB * 1024;
    const TB: i64 = GB * 1024;

    if bytes >= TB {
        format!("{:.2} TB", bytes as f64 / TB as f64)
    } else if bytes >= GB {
        format!("{:.2} GB", bytes as f64 / GB as f64)
    } else if bytes >= MB {
        format!("{:.2} MB", bytes as f64 / MB as f64)
    } else if bytes >= KB {
        format!("{:.2} KB", bytes as f64 / KB as f64)
    } else {
        format!("{} B", bytes)
    }
}

// Global instance using lazy_static
lazy_static::lazy_static! {
    static ref ACTIVITY_LOG_MANAGER: Arc<RwLock<Option<ActivityLogManager>>> = Arc::new(RwLock::new(None));
}

/// Initialize the global activity log manager
pub async fn init_activity_log_manager(app_handle: tauri::AppHandle) -> Result<(), AppError> {
    let mut manager = ActivityLogManager::new()?;
    manager.set_app_handle(app_handle);

    let mut global = ACTIVITY_LOG_MANAGER.write().await;
    *global = Some(manager);

    Ok(())
}

/// Get the global activity log manager
pub async fn get_activity_log_manager() -> Result<Arc<RwLock<Option<ActivityLogManager>>>, AppError>
{
    let global = ACTIVITY_LOG_MANAGER.read().await;
    if global.is_none() {
        return Err(AppError::InternalError(
            "Activity log manager not initialized".to_string(),
        ));
    }
    drop(global);

    Ok(ACTIVITY_LOG_MANAGER.clone())
}

/// Helper function to log an activity
pub async fn log_activity(entry: ActivityLogEntry) -> Result<String, AppError> {
    let manager_arc = get_activity_log_manager().await?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager.add_entry(entry).await
    } else {
        Err(AppError::InternalError(
            "Activity log manager not available".to_string(),
        ))
    }
}

/// Helper function to complete an activity
pub async fn complete_activity(entry_id: &str) -> Result<(), AppError> {
    let manager_arc = get_activity_log_manager().await?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager.complete_entry(entry_id).await
    } else {
        Err(AppError::InternalError(
            "Activity log manager not available".to_string(),
        ))
    }
}

/// Helper function to fail an activity
pub async fn fail_activity(
    entry_id: &str,
    error_message: String,
    error_code: Option<String>,
) -> Result<(), AppError> {
    let manager_arc = get_activity_log_manager().await?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager
            .fail_entry(entry_id, error_message, error_code)
            .await
    } else {
        Err(AppError::InternalError(
            "Activity log manager not available".to_string(),
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_activity_log_manager_creation() {
        // This test would need a temporary directory setup
        // For now, we just verify the default storage works
        let storage = ActivityLogStorage::default();
        assert_eq!(storage.version, 1);
        assert!(storage.entries.is_empty());
    }

    #[test]
    fn test_format_bytes() {
        assert_eq!(format_bytes(500), "500 B");
        assert_eq!(format_bytes(1024), "1.00 KB");
        assert_eq!(format_bytes(1048576), "1.00 MB");
        assert_eq!(format_bytes(1073741824), "1.00 GB");
    }
}
