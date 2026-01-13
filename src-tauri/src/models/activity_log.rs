//! Activity Log models and types
//!
//! This module provides types for tracking user actions in the application
//! including uploads, downloads, deletes, copies, and other S3 operations.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Types of operations that can be logged
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub enum ActivityOperationType {
    /// File upload operation
    Upload,
    /// File download operation
    Download,
    /// Object deletion
    Delete,
    /// Object copy/rename
    Copy,
    /// Folder creation
    CreateFolder,
    /// Bucket creation
    CreateBucket,
    /// Bucket deletion
    DeleteBucket,
    /// Metadata update
    UpdateMetadata,
    /// Connection created
    ConnectionCreated,
    /// Connection deleted
    ConnectionDeleted,
    /// Presigned URL generated
    GeneratePresignedUrl,
}

impl ActivityOperationType {
    /// Get a human-readable label for the operation type
    pub fn label(&self) -> &'static str {
        match self {
            ActivityOperationType::Upload => "Upload",
            ActivityOperationType::Download => "Download",
            ActivityOperationType::Delete => "Delete",
            ActivityOperationType::Copy => "Copy",
            ActivityOperationType::CreateFolder => "Create Folder",
            ActivityOperationType::CreateBucket => "Create Bucket",
            ActivityOperationType::DeleteBucket => "Delete Bucket",
            ActivityOperationType::UpdateMetadata => "Update Metadata",
            ActivityOperationType::ConnectionCreated => "Connection Created",
            ActivityOperationType::ConnectionDeleted => "Connection Deleted",
            ActivityOperationType::GeneratePresignedUrl => "Generate Presigned URL",
        }
    }
}

/// Status of an activity log entry
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ActivityStatus {
    /// Operation completed successfully
    Success,
    /// Operation failed
    Failed,
    /// Operation was cancelled
    Cancelled,
    /// Operation is in progress
    InProgress,
}

impl ActivityStatus {
    /// Get a human-readable label for the status
    pub fn label(&self) -> &'static str {
        match self {
            ActivityStatus::Success => "Success",
            ActivityStatus::Failed => "Failed",
            ActivityStatus::Cancelled => "Cancelled",
            ActivityStatus::InProgress => "In Progress",
        }
    }
}

/// A single activity log entry
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLogEntry {
    /// Unique identifier for this log entry
    pub id: String,
    /// Type of operation performed
    pub operation_type: ActivityOperationType,
    /// Current status of the operation
    pub status: ActivityStatus,
    /// Timestamp when the operation started (ISO 8601)
    pub timestamp: String,
    /// Timestamp when the operation completed (ISO 8601), if applicable
    pub completed_at: Option<String>,
    /// Duration of the operation in milliseconds
    pub duration_ms: Option<u64>,
    /// Connection ID associated with this operation
    pub connection_id: Option<String>,
    /// Connection name for display purposes
    pub connection_name: Option<String>,
    /// Bucket name, if applicable
    pub bucket_name: Option<String>,
    /// Object key/path, if applicable
    pub object_key: Option<String>,
    /// File name (extracted from object key)
    pub file_name: Option<String>,
    /// Size of the object in bytes, if applicable
    pub size_bytes: Option<i64>,
    /// Human-readable size string
    pub formatted_size: Option<String>,
    /// Source path for copy operations
    pub source_path: Option<String>,
    /// Destination path for copy/download operations
    pub destination_path: Option<String>,
    /// Error message if the operation failed
    pub error_message: Option<String>,
    /// Error code if the operation failed
    pub error_code: Option<String>,
    /// Additional metadata/details about the operation
    pub details: Option<HashMap<String, String>>,
}

impl ActivityLogEntry {
    /// Create a new activity log entry
    pub fn new(operation_type: ActivityOperationType) -> Self {
        Self {
            id: uuid::Uuid::new_v4().to_string(),
            operation_type,
            status: ActivityStatus::InProgress,
            timestamp: chrono::Utc::now().to_rfc3339(),
            completed_at: None,
            duration_ms: None,
            connection_id: None,
            connection_name: None,
            bucket_name: None,
            object_key: None,
            file_name: None,
            size_bytes: None,
            formatted_size: None,
            source_path: None,
            destination_path: None,
            error_message: None,
            error_code: None,
            details: None,
        }
    }

    /// Mark the entry as completed successfully
    pub fn complete(&mut self) {
        self.status = ActivityStatus::Success;
        self.completed_at = Some(chrono::Utc::now().to_rfc3339());
        self.calculate_duration();
    }

    /// Mark the entry as failed
    pub fn fail(&mut self, error_message: String, error_code: Option<String>) {
        self.status = ActivityStatus::Failed;
        self.completed_at = Some(chrono::Utc::now().to_rfc3339());
        self.error_message = Some(error_message);
        self.error_code = error_code;
        self.calculate_duration();
    }

    /// Mark the entry as cancelled
    pub fn cancel(&mut self) {
        self.status = ActivityStatus::Cancelled;
        self.completed_at = Some(chrono::Utc::now().to_rfc3339());
        self.calculate_duration();
    }

    /// Calculate duration from timestamp to completed_at
    fn calculate_duration(&mut self) {
        if let (Ok(start), Some(end_str)) = (
            chrono::DateTime::parse_from_rfc3339(&self.timestamp),
            &self.completed_at,
        ) {
            if let Ok(end) = chrono::DateTime::parse_from_rfc3339(end_str) {
                self.duration_ms = Some((end - start).num_milliseconds() as u64);
            }
        }
    }

    /// Set connection information
    pub fn with_connection(mut self, connection_id: &str, connection_name: Option<&str>) -> Self {
        self.connection_id = Some(connection_id.to_string());
        self.connection_name = connection_name.map(|s| s.to_string());
        self
    }

    /// Set bucket information
    pub fn with_bucket(mut self, bucket_name: &str) -> Self {
        self.bucket_name = Some(bucket_name.to_string());
        self
    }

    /// Set object information
    pub fn with_object(mut self, object_key: &str, size_bytes: Option<i64>) -> Self {
        self.object_key = Some(object_key.to_string());
        self.file_name = object_key.split('/').last().map(|s| s.to_string());
        self.size_bytes = size_bytes;
        if let Some(size) = size_bytes {
            self.formatted_size = Some(format_file_size(size));
        }
        self
    }

    /// Set source and destination paths (for copy/download operations)
    pub fn with_paths(mut self, source: Option<&str>, destination: Option<&str>) -> Self {
        self.source_path = source.map(|s| s.to_string());
        self.destination_path = destination.map(|s| s.to_string());
        self
    }

    /// Add additional details
    pub fn with_details(mut self, details: HashMap<String, String>) -> Self {
        self.details = Some(details);
        self
    }
}

/// Format file size to human-readable string
fn format_file_size(bytes: i64) -> String {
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

/// Input for querying activity logs
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLogQuery {
    /// Filter by operation types (empty = all types)
    #[serde(default)]
    pub operation_types: Vec<ActivityOperationType>,
    /// Filter by status (empty = all statuses)
    #[serde(default)]
    pub statuses: Vec<ActivityStatus>,
    /// Filter by connection ID
    #[serde(default)]
    pub connection_id: Option<String>,
    /// Filter by bucket name
    #[serde(default)]
    pub bucket_name: Option<String>,
    /// Start date filter (ISO 8601)
    #[serde(default)]
    pub start_date: Option<String>,
    /// End date filter (ISO 8601)
    #[serde(default)]
    pub end_date: Option<String>,
    /// Search term for file names/object keys
    #[serde(default)]
    pub search_term: Option<String>,
    /// Maximum number of entries to return
    #[serde(default)]
    pub limit: Option<usize>,
    /// Offset for pagination
    #[serde(default)]
    pub offset: Option<usize>,
}

/// Response from querying activity logs
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLogResponse {
    /// Log entries matching the query
    pub entries: Vec<ActivityLogEntry>,
    /// Total count of entries matching the query (before pagination)
    pub total_count: usize,
    /// Whether there are more entries available
    pub has_more: bool,
}

/// Settings for log retention and rotation
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLogSettings {
    /// Maximum number of log entries to keep in memory
    pub max_entries: usize,
    /// Maximum age of log entries in days (0 = unlimited)
    pub max_age_days: u32,
    /// Whether to persist logs to disk
    pub persist_to_disk: bool,
    /// Maximum size of persisted log file in MB
    pub max_file_size_mb: u32,
    /// Number of log file backups to keep
    pub max_backup_files: u32,
}

impl Default for ActivityLogSettings {
    fn default() -> Self {
        Self {
            max_entries: 10000,
            max_age_days: 30,
            persist_to_disk: true,
            max_file_size_mb: 10,
            max_backup_files: 5,
        }
    }
}

/// Storage structure for persisted logs
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLogStorage {
    /// Version for future migrations
    pub version: u32,
    /// Log entries
    pub entries: Vec<ActivityLogEntry>,
    /// Settings
    pub settings: ActivityLogSettings,
    /// Last rotation timestamp
    pub last_rotation: Option<String>,
}

impl Default for ActivityLogStorage {
    fn default() -> Self {
        Self {
            version: 1,
            entries: Vec::new(),
            settings: ActivityLogSettings::default(),
            last_rotation: None,
        }
    }
}

/// Summary statistics for activity logs
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLogStats {
    /// Total number of entries
    pub total_entries: usize,
    /// Count by operation type
    pub by_operation_type: HashMap<String, usize>,
    /// Count by status
    pub by_status: HashMap<String, usize>,
    /// Total bytes transferred (uploads + downloads)
    pub total_bytes_transferred: i64,
    /// Formatted total bytes transferred
    pub formatted_total_transferred: String,
    /// Count of successful operations
    pub success_count: usize,
    /// Count of failed operations
    pub failed_count: usize,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_activity_log_entry_creation() {
        let entry = ActivityLogEntry::new(ActivityOperationType::Upload);
        assert_eq!(entry.operation_type, ActivityOperationType::Upload);
        assert_eq!(entry.status, ActivityStatus::InProgress);
        assert!(!entry.id.is_empty());
    }

    #[test]
    fn test_activity_log_entry_complete() {
        let mut entry = ActivityLogEntry::new(ActivityOperationType::Download);
        entry.complete();
        assert_eq!(entry.status, ActivityStatus::Success);
        assert!(entry.completed_at.is_some());
    }

    #[test]
    fn test_activity_log_entry_fail() {
        let mut entry = ActivityLogEntry::new(ActivityOperationType::Delete);
        entry.fail("Access denied".to_string(), Some("E403".to_string()));
        assert_eq!(entry.status, ActivityStatus::Failed);
        assert_eq!(entry.error_message, Some("Access denied".to_string()));
        assert_eq!(entry.error_code, Some("E403".to_string()));
    }

    #[test]
    fn test_format_file_size() {
        assert_eq!(format_file_size(500), "500 B");
        assert_eq!(format_file_size(1024), "1.00 KB");
        assert_eq!(format_file_size(1048576), "1.00 MB");
        assert_eq!(format_file_size(1073741824), "1.00 GB");
    }

    #[test]
    fn test_activity_log_entry_with_object() {
        let entry = ActivityLogEntry::new(ActivityOperationType::Upload)
            .with_bucket("my-bucket")
            .with_object("folder/subfolder/file.txt", Some(1024));

        assert_eq!(entry.bucket_name, Some("my-bucket".to_string()));
        assert_eq!(
            entry.object_key,
            Some("folder/subfolder/file.txt".to_string())
        );
        assert_eq!(entry.file_name, Some("file.txt".to_string()));
        assert_eq!(entry.formatted_size, Some("1.00 KB".to_string()));
    }

    #[test]
    fn test_operation_type_labels() {
        assert_eq!(ActivityOperationType::Upload.label(), "Upload");
        assert_eq!(ActivityOperationType::Download.label(), "Download");
        assert_eq!(ActivityOperationType::Delete.label(), "Delete");
    }

    #[test]
    fn test_status_labels() {
        assert_eq!(ActivityStatus::Success.label(), "Success");
        assert_eq!(ActivityStatus::Failed.label(), "Failed");
        assert_eq!(ActivityStatus::Cancelled.label(), "Cancelled");
    }
}
