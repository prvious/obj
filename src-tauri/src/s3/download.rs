//! S3 Download Operations Module
//!
//! This module provides S3 download functionality with progress tracking
//! using Tauri's event system for real-time updates.
//!
//! Supports bandwidth throttling via the throttle module.

use aws_sdk_s3::Client;
use std::path::PathBuf;
use tauri::Emitter;
use tokio::fs::File;
use tokio::io::AsyncWriteExt;

use crate::errors::{s3_error_mapping, AppError};
use crate::models::bucket::validation;
use crate::s3::throttle::{BytesPerSecond, BANDWIDTH_MANAGER};

/// Progress update emitted during download
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgress {
    /// Unique identifier for this download
    pub download_id: String,
    /// Name of the file being downloaded
    pub file_name: String,
    /// Full object key
    pub object_key: String,
    /// Bytes downloaded so far
    pub downloaded_bytes: u64,
    /// Total bytes to download
    pub total_bytes: u64,
    /// Download percentage (0-100)
    pub percentage: f64,
    /// Human-readable transfer speed (e.g., "1.5 MB/s")
    pub speed: String,
    /// Human-readable estimated time remaining (e.g., "2m 30s")
    pub eta: String,
    /// Download status: "downloading", "completed", "cancelled", "error"
    pub status: String,
    /// Error message if status is "error"
    pub error_message: Option<String>,
    /// Path where file was saved (only set on completion)
    pub saved_path: Option<String>,
}

/// Input for downloading an object
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadObjectInput {
    /// The bucket name containing the object
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The key (path/name) of the object to download
    pub object_key: String,
    /// Optional custom download directory (uses system default if not provided)
    pub download_path: Option<String>,
    /// Optional bandwidth limit override in bytes/sec (0 = use global setting)
    pub bandwidth_limit: Option<BytesPerSecond>,
}

/// Response from starting a download
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadObjectResponse {
    /// Unique identifier for tracking this download
    pub download_id: String,
    /// The object key being downloaded
    pub object_key: String,
    /// Full path where the file will be saved
    pub save_path: String,
    /// Total size of the object in bytes
    pub total_bytes: u64,
}

/// Download cancellation input
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelDownloadInput {
    /// The download ID to cancel
    pub download_id: String,
}

/// Download cancellation response
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelDownloadResponse {
    /// The download ID that was cancelled
    pub download_id: String,
    /// Whether the cancellation was successful
    pub success: bool,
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

/// Download an object from S3 with progress tracking
///
/// This function:
/// 1. Validates the bucket name and object key
/// 2. Gets object metadata to determine total size
/// 3. Downloads the object in chunks, emitting progress events
/// 4. Writes the file to the specified or default download directory
/// 5. Returns download completion status
pub async fn download_object<R: tauri::Runtime>(
    client: &Client,
    input: &DownloadObjectInput,
    download_id: &str,
    app_handle: &tauri::AppHandle<R>,
    cancel_token: tokio::sync::watch::Receiver<bool>,
) -> Result<DownloadObjectResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate object key is not empty
    if input.object_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.object_key.clone(),
            "Object key cannot be empty".to_string(),
        ));
    }

    // Extract filename from object key
    let file_name = extract_filename(&input.object_key);

    // Determine download directory
    let download_dir = if let Some(ref custom_path) = input.download_path {
        PathBuf::from(custom_path)
    } else {
        get_default_download_dir()?
    };

    // Full path for the downloaded file
    let save_path = download_dir.join(&file_name);
    let save_path_str = save_path.to_string_lossy().to_string();

    // Get object metadata to determine size
    let head_result = client
        .head_object()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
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

    // Emit initial progress event
    let initial_progress = DownloadProgress {
        download_id: download_id.to_string(),
        file_name: file_name.clone(),
        object_key: input.object_key.clone(),
        downloaded_bytes: 0,
        total_bytes,
        percentage: 0.0,
        speed: "0 B/s".to_string(),
        eta: "Calculating...".to_string(),
        status: "downloading".to_string(),
        error_message: None,
        saved_path: None,
    };
    let _ = app_handle.emit("download-progress", &initial_progress);

    // Download the object
    let get_result = client
        .get_object()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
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
    let mut file = File::create(&save_path)
        .await
        .map_err(|e| AppError::DownloadFailed(input.object_key.clone(), e.to_string()))?;

    // Create bandwidth throttle for this download
    let mut throttle = BANDWIDTH_MANAGER
        .create_download_throttle(input.bandwidth_limit)
        .await;

    // Read and write in chunks with progress tracking and throttling
    let mut body = get_result.body.into_async_read();
    let mut downloaded_bytes: u64 = 0;
    let mut buffer = vec![0u8; 64 * 1024]; // 64KB buffer
    let start_time = std::time::Instant::now();
    let mut last_progress_emit = start_time;

    use tokio::io::AsyncReadExt;

    loop {
        // Check for cancellation
        if *cancel_token.borrow() {
            // Clean up partial file
            let _ = tokio::fs::remove_file(&save_path).await;

            let cancel_progress = DownloadProgress {
                download_id: download_id.to_string(),
                file_name: file_name.clone(),
                object_key: input.object_key.clone(),
                downloaded_bytes,
                total_bytes,
                percentage: (downloaded_bytes as f64 / total_bytes as f64) * 100.0,
                speed: "0 B/s".to_string(),
                eta: "-".to_string(),
                status: "cancelled".to_string(),
                error_message: Some("Download cancelled by user".to_string()),
                saved_path: None,
            };
            let _ = app_handle.emit("download-progress", &cancel_progress);

            return Err(AppError::DownloadFailed(
                input.object_key.clone(),
                "Download cancelled by user".to_string(),
            ));
        }

        let bytes_read = body
            .read(&mut buffer)
            .await
            .map_err(|e| AppError::DownloadFailed(input.object_key.clone(), e.to_string()))?;

        if bytes_read == 0 {
            break; // EOF
        }

        file.write_all(&buffer[..bytes_read])
            .await
            .map_err(|e| AppError::DownloadFailed(input.object_key.clone(), e.to_string()))?;

        downloaded_bytes += bytes_read as u64;

        // Apply bandwidth throttling
        throttle.wait_for_bandwidth(bytes_read as u64).await;

        // Emit progress every 100ms or when complete
        let now = std::time::Instant::now();
        if now.duration_since(last_progress_emit).as_millis() >= 100
            || downloaded_bytes == total_bytes
        {
            let elapsed_secs = start_time.elapsed().as_secs_f64();
            let bytes_per_second = if elapsed_secs > 0.0 {
                downloaded_bytes as f64 / elapsed_secs
            } else {
                0.0
            };

            let remaining_bytes = total_bytes.saturating_sub(downloaded_bytes);
            let eta_seconds = if bytes_per_second > 0.0 {
                (remaining_bytes as f64 / bytes_per_second) as u64
            } else {
                0
            };

            let percentage = if total_bytes > 0 {
                (downloaded_bytes as f64 / total_bytes as f64) * 100.0
            } else {
                100.0
            };

            let progress = DownloadProgress {
                download_id: download_id.to_string(),
                file_name: file_name.clone(),
                object_key: input.object_key.clone(),
                downloaded_bytes,
                total_bytes,
                percentage,
                speed: format_speed(bytes_per_second),
                eta: format_eta(eta_seconds),
                status: "downloading".to_string(),
                error_message: None,
                saved_path: None,
            };
            let _ = app_handle.emit("download-progress", &progress);
            last_progress_emit = now;
        }
    }

    // Ensure file is flushed
    file.flush()
        .await
        .map_err(|e| AppError::DownloadFailed(input.object_key.clone(), e.to_string()))?;

    // Emit completion event
    let completion_progress = DownloadProgress {
        download_id: download_id.to_string(),
        file_name: file_name.clone(),
        object_key: input.object_key.clone(),
        downloaded_bytes: total_bytes,
        total_bytes,
        percentage: 100.0,
        speed: "0 B/s".to_string(),
        eta: "Complete".to_string(),
        status: "completed".to_string(),
        error_message: None,
        saved_path: Some(save_path_str.clone()),
    };
    let _ = app_handle.emit("download-progress", &completion_progress);

    Ok(DownloadObjectResponse {
        download_id: download_id.to_string(),
        object_key: input.object_key.clone(),
        save_path: save_path_str,
        total_bytes,
    })
}

/// Conflict resolution strategy for file naming conflicts
#[derive(Debug, Clone, serde::Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum ConflictStrategy {
    /// Overwrite existing files without prompting
    Overwrite,
    /// Skip files that already exist
    Skip,
    /// Rename new files by appending a number (e.g., file (1).txt)
    Rename,
}

impl Default for ConflictStrategy {
    fn default() -> Self {
        ConflictStrategy::Rename
    }
}

/// Input for downloading multiple objects
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadObjectsBulkInput {
    /// The bucket name containing the objects
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// List of object keys to download
    pub object_keys: Vec<String>,
    /// Optional custom download directory (uses system default if not provided)
    pub download_path: Option<String>,
    /// Whether to preserve the folder structure from S3 keys
    pub preserve_structure: bool,
    /// Strategy for handling naming conflicts
    #[serde(default)]
    pub conflict_strategy: ConflictStrategy,
    /// Optional common prefix to strip from keys when preserving structure
    pub strip_prefix: Option<String>,
}

/// Response from starting a bulk download
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadObjectsBulkResponse {
    /// Unique identifier for tracking this bulk download
    pub bulk_download_id: String,
    /// Total number of objects to download
    pub total_files: usize,
    /// Total bytes across all files
    pub total_bytes: u64,
    /// Base download directory
    pub download_path: String,
}

/// Progress update for bulk download operation
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BulkDownloadProgress {
    /// Unique identifier for this bulk download
    pub bulk_download_id: String,
    /// Index of current file being downloaded (1-based)
    pub current_index: usize,
    /// Total number of files to download
    pub total_files: usize,
    /// Current file's object key
    pub current_object_key: String,
    /// Current file name being displayed
    pub current_file_name: String,
    /// Bytes downloaded for current file
    pub current_downloaded_bytes: u64,
    /// Total bytes for current file
    pub current_total_bytes: u64,
    /// Percentage for current file (0-100)
    pub current_percentage: f64,
    /// Total bytes downloaded across all files
    pub total_downloaded_bytes: u64,
    /// Total bytes across all files
    pub total_bytes: u64,
    /// Overall percentage (0-100)
    pub overall_percentage: f64,
    /// Human-readable transfer speed
    pub speed: String,
    /// Human-readable estimated time remaining
    pub eta: String,
    /// Status: "downloading", "completed", "cancelled", "error"
    pub status: String,
    /// Error message if status is "error"
    pub error_message: Option<String>,
    /// List of files that failed to download
    pub failed_files: Vec<String>,
    /// List of files that were skipped (due to conflict strategy)
    pub skipped_files: Vec<String>,
    /// Path where files are being saved
    pub saved_path: Option<String>,
}

/// Input for cancelling a bulk download
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelBulkDownloadInput {
    /// The bulk download ID to cancel
    pub bulk_download_id: String,
}

/// Response from cancelling a bulk download
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelBulkDownloadResponse {
    /// The bulk download ID that was cancelled
    pub bulk_download_id: String,
    /// Whether the cancellation was successful
    pub success: bool,
}

// ============================================================================
// Folder Download Types
// ============================================================================

/// Input for downloading an entire folder recursively
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadFolderInput {
    /// The bucket name containing the folder
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The folder prefix (must end with /, e.g., "documents/reports/")
    pub folder_prefix: String,
    /// Optional custom download directory (uses system default if not provided)
    pub download_path: Option<String>,
    /// Download mode: hierarchical (preserve structure) or flat (all files in one folder)
    #[serde(default)]
    pub download_mode: FolderDownloadMode,
    /// Strategy for handling naming conflicts
    #[serde(default)]
    pub conflict_strategy: ConflictStrategy,
}

/// Download mode for folder downloads
#[derive(Debug, Clone, serde::Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub enum FolderDownloadMode {
    /// Preserve the folder structure from S3 (default)
    #[default]
    Hierarchical,
    /// Download all files to a single folder
    Flat,
}

/// Response from scanning a folder (before starting download)
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanFolderResponse {
    /// Total number of files in the folder
    pub total_files: usize,
    /// Total bytes across all files
    pub total_bytes: u64,
    /// Human-readable total size string
    pub formatted_size: String,
    /// List of file keys that will be downloaded
    pub file_keys: Vec<String>,
}

/// Response from starting a folder download
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadFolderResponse {
    /// Unique identifier for tracking this folder download (same as bulk download ID)
    pub folder_download_id: String,
    /// Total number of files to download
    pub total_files: usize,
    /// Total bytes across all files
    pub total_bytes: u64,
    /// Base download directory
    pub download_path: String,
    /// The folder prefix being downloaded
    pub folder_prefix: String,
}

/// Input for cancelling a folder download
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelFolderDownloadInput {
    /// The folder download ID to cancel (same as bulk download ID)
    pub folder_download_id: String,
}

/// Response from cancelling a folder download
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelFolderDownloadResponse {
    /// The folder download ID that was cancelled
    pub folder_download_id: String,
    /// Whether the cancellation was successful
    pub success: bool,
}

// ============================================================================
// Helper Functions
// ============================================================================

/// Reconstruct the local file path based on preserve_structure setting
fn reconstruct_folder_path(
    object_key: &str,
    base_download_path: &PathBuf,
    preserve_structure: bool,
    strip_prefix: Option<&str>,
) -> PathBuf {
    if !preserve_structure {
        // Current behavior: save in root as filename only
        return base_download_path.join(extract_filename(object_key));
    }

    // Preserve full folder structure
    let clean_key = if let Some(prefix) = strip_prefix {
        object_key
            .trim_start_matches(prefix)
            .trim_start_matches('/')
    } else {
        object_key
    };

    base_download_path.join(clean_key)
}

/// Resolve file naming conflict based on strategy
fn resolve_conflict(save_path: &PathBuf, strategy: &ConflictStrategy) -> Option<PathBuf> {
    if !save_path.exists() {
        return Some(save_path.clone());
    }

    match strategy {
        ConflictStrategy::Overwrite => Some(save_path.clone()),
        ConflictStrategy::Skip => None, // Return None to indicate skip
        ConflictStrategy::Rename => {
            // Find a unique name by appending numbers
            let parent = save_path.parent().unwrap_or(save_path);
            let stem = save_path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("file");
            let extension = save_path.extension().and_then(|e| e.to_str());

            let mut counter = 1;
            loop {
                let new_name = if let Some(ext) = extension {
                    format!("{} ({}).{}", stem, counter, ext)
                } else {
                    format!("{} ({})", stem, counter)
                };
                let new_path = parent.join(&new_name);
                if !new_path.exists() {
                    return Some(new_path);
                }
                counter += 1;
                // Safety limit
                if counter > 1000 {
                    return Some(save_path.clone()); // Fall back to overwrite
                }
            }
        }
    }
}

/// Download multiple objects from S3 with progress tracking
///
/// This function:
/// 1. Validates inputs and gets metadata for all files
/// 2. Downloads files sequentially with progress events
/// 3. Preserves folder structure if requested
/// 4. Handles naming conflicts based on strategy
pub async fn download_objects_bulk<R: tauri::Runtime>(
    client: &Client,
    input: &DownloadObjectsBulkInput,
    bulk_download_id: &str,
    app_handle: &tauri::AppHandle<R>,
    cancel_token: tokio::sync::watch::Receiver<bool>,
) -> Result<DownloadObjectsBulkResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate we have objects to download
    if input.object_keys.is_empty() {
        return Err(AppError::InternalError(
            "No objects specified for download".to_string(),
        ));
    }

    // Determine download directory
    let download_dir = if let Some(ref custom_path) = input.download_path {
        PathBuf::from(custom_path)
    } else {
        get_default_download_dir()?
    };
    let download_path_str = download_dir.to_string_lossy().to_string();

    // Get metadata for all files to calculate total size
    let mut file_sizes: Vec<(String, u64)> = Vec::new();
    let mut total_bytes: u64 = 0;

    for object_key in &input.object_keys {
        // Check for cancellation early
        if *cancel_token.borrow() {
            return Err(AppError::DownloadFailed(
                "bulk".to_string(),
                "Download cancelled by user".to_string(),
            ));
        }

        // Get metadata for this file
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

        let size = head_result.content_length().unwrap_or(0) as u64;
        file_sizes.push((object_key.clone(), size));
        total_bytes += size;
    }

    let total_files = file_sizes.len();

    // Emit initial progress event
    let initial_progress = BulkDownloadProgress {
        bulk_download_id: bulk_download_id.to_string(),
        current_index: 0,
        total_files,
        current_object_key: String::new(),
        current_file_name: String::new(),
        current_downloaded_bytes: 0,
        current_total_bytes: 0,
        current_percentage: 0.0,
        total_downloaded_bytes: 0,
        total_bytes,
        overall_percentage: 0.0,
        speed: "0 B/s".to_string(),
        eta: "Calculating...".to_string(),
        status: "downloading".to_string(),
        error_message: None,
        failed_files: Vec::new(),
        skipped_files: Vec::new(),
        saved_path: Some(download_path_str.clone()),
    };
    let _ = app_handle.emit("bulk-download-progress", &initial_progress);

    // Download each file
    let mut total_downloaded_bytes: u64 = 0;
    let mut failed_files: Vec<String> = Vec::new();
    let mut skipped_files: Vec<String> = Vec::new();
    let start_time = std::time::Instant::now();

    for (index, (object_key, file_size)) in file_sizes.iter().enumerate() {
        // Check for cancellation
        if *cancel_token.borrow() {
            let cancel_progress = BulkDownloadProgress {
                bulk_download_id: bulk_download_id.to_string(),
                current_index: index + 1,
                total_files,
                current_object_key: object_key.clone(),
                current_file_name: extract_filename(object_key),
                current_downloaded_bytes: 0,
                current_total_bytes: *file_size,
                current_percentage: 0.0,
                total_downloaded_bytes,
                total_bytes,
                overall_percentage: (total_downloaded_bytes as f64 / total_bytes as f64) * 100.0,
                speed: "0 B/s".to_string(),
                eta: "-".to_string(),
                status: "cancelled".to_string(),
                error_message: Some("Download cancelled by user".to_string()),
                failed_files: failed_files.clone(),
                skipped_files: skipped_files.clone(),
                saved_path: Some(download_path_str.clone()),
            };
            let _ = app_handle.emit("bulk-download-progress", &cancel_progress);

            return Err(AppError::DownloadFailed(
                "bulk".to_string(),
                "Download cancelled by user".to_string(),
            ));
        }

        // Determine save path
        let save_path = reconstruct_folder_path(
            object_key,
            &download_dir,
            input.preserve_structure,
            input.strip_prefix.as_deref(),
        );

        // Handle conflict resolution
        let resolved_path = resolve_conflict(&save_path, &input.conflict_strategy);
        let Some(final_save_path) = resolved_path else {
            // Skip this file
            skipped_files.push(object_key.clone());
            total_downloaded_bytes += file_size;
            continue;
        };

        // Create parent directories if needed
        if let Some(parent) = final_save_path.parent() {
            if !parent.exists() {
                tokio::fs::create_dir_all(parent)
                    .await
                    .map_err(|e| AppError::DownloadFailed(object_key.clone(), e.to_string()))?;
            }
        }

        let file_name = extract_filename(object_key);

        // Download this file
        let download_result = download_single_file_for_bulk(
            client,
            &input.bucket_name,
            object_key,
            &final_save_path,
            *file_size,
            bulk_download_id,
            index + 1,
            total_files,
            total_downloaded_bytes,
            total_bytes,
            &file_name,
            &download_path_str,
            &failed_files,
            &skipped_files,
            start_time,
            app_handle,
            &cancel_token,
        )
        .await;

        match download_result {
            Ok(bytes_downloaded) => {
                total_downloaded_bytes += bytes_downloaded;
            }
            Err(e) => {
                failed_files.push(object_key.clone());
                // Continue with next file instead of failing completely
                log::error!("Failed to download {}: {}", object_key, e);
                // Still count the bytes for progress calculation
                total_downloaded_bytes += file_size;
            }
        }
    }

    // Emit completion event
    let final_status = if !failed_files.is_empty() {
        "completed_with_errors"
    } else {
        "completed"
    };

    let completion_progress = BulkDownloadProgress {
        bulk_download_id: bulk_download_id.to_string(),
        current_index: total_files,
        total_files,
        current_object_key: String::new(),
        current_file_name: String::new(),
        current_downloaded_bytes: 0,
        current_total_bytes: 0,
        current_percentage: 100.0,
        total_downloaded_bytes,
        total_bytes,
        overall_percentage: 100.0,
        speed: "0 B/s".to_string(),
        eta: "Complete".to_string(),
        status: final_status.to_string(),
        error_message: if failed_files.is_empty() {
            None
        } else {
            Some(format!("{} file(s) failed to download", failed_files.len()))
        },
        failed_files,
        skipped_files,
        saved_path: Some(download_path_str.clone()),
    };
    let _ = app_handle.emit("bulk-download-progress", &completion_progress);

    Ok(DownloadObjectsBulkResponse {
        bulk_download_id: bulk_download_id.to_string(),
        total_files,
        total_bytes,
        download_path: download_path_str,
    })
}

/// Download a single file as part of bulk download operation
#[allow(clippy::too_many_arguments)]
async fn download_single_file_for_bulk<R: tauri::Runtime>(
    client: &Client,
    bucket_name: &str,
    object_key: &str,
    save_path: &PathBuf,
    file_size: u64,
    bulk_download_id: &str,
    current_index: usize,
    total_files: usize,
    previous_total_downloaded: u64,
    total_bytes: u64,
    file_name: &str,
    download_path_str: &str,
    failed_files: &[String],
    skipped_files: &[String],
    start_time: std::time::Instant,
    app_handle: &tauri::AppHandle<R>,
    cancel_token: &tokio::sync::watch::Receiver<bool>,
) -> Result<u64, AppError> {
    use tokio::io::AsyncReadExt;

    // Download the object
    let get_result = client
        .get_object()
        .bucket(bucket_name)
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

    // Create file for writing
    let mut file = File::create(save_path)
        .await
        .map_err(|e| AppError::DownloadFailed(object_key.to_string(), e.to_string()))?;

    // Read and write in chunks with progress tracking
    let mut body = get_result.body.into_async_read();
    let mut current_downloaded_bytes: u64 = 0;
    let mut buffer = vec![0u8; 64 * 1024]; // 64KB buffer
    let mut last_progress_emit = std::time::Instant::now();

    loop {
        // Check for cancellation
        if *cancel_token.borrow() {
            // Clean up partial file
            let _ = tokio::fs::remove_file(save_path).await;
            return Err(AppError::DownloadFailed(
                object_key.to_string(),
                "Download cancelled by user".to_string(),
            ));
        }

        let bytes_read = body
            .read(&mut buffer)
            .await
            .map_err(|e| AppError::DownloadFailed(object_key.to_string(), e.to_string()))?;

        if bytes_read == 0 {
            break; // EOF
        }

        file.write_all(&buffer[..bytes_read])
            .await
            .map_err(|e| AppError::DownloadFailed(object_key.to_string(), e.to_string()))?;

        current_downloaded_bytes += bytes_read as u64;

        // Emit progress every 100ms
        let now = std::time::Instant::now();
        if now.duration_since(last_progress_emit).as_millis() >= 100
            || current_downloaded_bytes == file_size
        {
            let total_downloaded_so_far = previous_total_downloaded + current_downloaded_bytes;
            let elapsed_secs = start_time.elapsed().as_secs_f64();
            let bytes_per_second = if elapsed_secs > 0.0 {
                total_downloaded_so_far as f64 / elapsed_secs
            } else {
                0.0
            };

            let remaining_bytes = total_bytes.saturating_sub(total_downloaded_so_far);
            let eta_seconds = if bytes_per_second > 0.0 {
                (remaining_bytes as f64 / bytes_per_second) as u64
            } else {
                0
            };

            let current_percentage = if file_size > 0 {
                (current_downloaded_bytes as f64 / file_size as f64) * 100.0
            } else {
                100.0
            };

            let overall_percentage = if total_bytes > 0 {
                (total_downloaded_so_far as f64 / total_bytes as f64) * 100.0
            } else {
                100.0
            };

            let progress = BulkDownloadProgress {
                bulk_download_id: bulk_download_id.to_string(),
                current_index,
                total_files,
                current_object_key: object_key.to_string(),
                current_file_name: file_name.to_string(),
                current_downloaded_bytes,
                current_total_bytes: file_size,
                current_percentage,
                total_downloaded_bytes: total_downloaded_so_far,
                total_bytes,
                overall_percentage,
                speed: format_speed(bytes_per_second),
                eta: format_eta(eta_seconds),
                status: "downloading".to_string(),
                error_message: None,
                failed_files: failed_files.to_vec(),
                skipped_files: skipped_files.to_vec(),
                saved_path: Some(download_path_str.to_string()),
            };
            let _ = app_handle.emit("bulk-download-progress", &progress);
            last_progress_emit = now;
        }
    }

    // Ensure file is flushed
    file.flush()
        .await
        .map_err(|e| AppError::DownloadFailed(object_key.to_string(), e.to_string()))?;

    Ok(file_size)
}

// ============================================================================
// Folder Download Functions
// ============================================================================

/// Download an entire folder from S3 recursively with progress tracking
///
/// This function:
/// 1. Lists all objects under the folder prefix recursively
/// 2. Downloads all files with progress events
/// 3. Creates folder structure based on download mode (hierarchical or flat)
/// 4. Handles naming conflicts based on strategy
///
/// This reuses the bulk download infrastructure internally.
pub async fn download_folder<R: tauri::Runtime>(
    client: &Client,
    input: &DownloadFolderInput,
    folder_download_id: &str,
    app_handle: &tauri::AppHandle<R>,
    cancel_token: tokio::sync::watch::Receiver<bool>,
) -> Result<DownloadFolderResponse, AppError> {
    use crate::models::ListAllObjectsInput;
    use crate::s3::list_all_objects;

    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate folder prefix (must end with /)
    if !input.folder_prefix.ends_with('/') {
        return Err(AppError::InvalidObjectKey(
            input.folder_prefix.clone(),
            "Folder prefix must end with '/'".to_string(),
        ));
    }

    // List all objects under the folder prefix
    let list_input = ListAllObjectsInput {
        bucket_name: input.bucket_name.clone(),
        connection_id: input.connection_id.clone(),
        prefix: input.folder_prefix.clone(),
    };

    let list_result = list_all_objects(client, &list_input).await?;

    if list_result.objects.is_empty() {
        return Err(AppError::InternalError(
            "Folder is empty or does not contain any files".to_string(),
        ));
    }

    // Convert to object keys for bulk download
    let object_keys: Vec<String> = list_result.objects.iter().map(|o| o.key.clone()).collect();

    // Determine preserve_structure based on download mode
    let preserve_structure = input.download_mode == FolderDownloadMode::Hierarchical;

    // Create bulk download input
    let bulk_input = DownloadObjectsBulkInput {
        bucket_name: input.bucket_name.clone(),
        connection_id: input.connection_id.clone(),
        object_keys,
        download_path: input.download_path.clone(),
        preserve_structure,
        conflict_strategy: input.conflict_strategy.clone(),
        // Strip the folder prefix so the downloaded structure starts from the folder name
        // e.g., "documents/reports/file.txt" with prefix "documents/" becomes "reports/file.txt"
        strip_prefix: Some(input.folder_prefix.clone()),
    };

    // Use the existing bulk download function
    let bulk_result = download_objects_bulk(
        client,
        &bulk_input,
        folder_download_id,
        app_handle,
        cancel_token,
    )
    .await?;

    Ok(DownloadFolderResponse {
        folder_download_id: folder_download_id.to_string(),
        total_files: bulk_result.total_files,
        total_bytes: bulk_result.total_bytes,
        download_path: bulk_result.download_path,
        folder_prefix: input.folder_prefix.clone(),
    })
}

/// Scan a folder to get file count and total size before downloading
///
/// This is useful for showing the user what will be downloaded before starting.
pub async fn scan_folder(
    client: &Client,
    bucket_name: &str,
    folder_prefix: &str,
) -> Result<ScanFolderResponse, AppError> {
    use crate::models::ListAllObjectsInput;
    use crate::s3::list_all_objects;

    // Validate bucket name
    validation::validate_bucket_name(bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(bucket_name.to_string(), msg))?;

    // Validate folder prefix (must end with /)
    if !folder_prefix.ends_with('/') {
        return Err(AppError::InvalidObjectKey(
            folder_prefix.to_string(),
            "Folder prefix must end with '/'".to_string(),
        ));
    }

    // List all objects under the folder prefix
    let list_input = ListAllObjectsInput {
        bucket_name: bucket_name.to_string(),
        connection_id: String::new(), // Not used in scan - we already have the client
        prefix: folder_prefix.to_string(),
    };

    let list_result = list_all_objects(client, &list_input).await?;

    // Get file keys
    let file_keys: Vec<String> = list_result.objects.iter().map(|o| o.key.clone()).collect();

    Ok(ScanFolderResponse {
        total_files: list_result.total_count,
        total_bytes: list_result.total_size as u64,
        formatted_size: list_result.formatted_size,
        file_keys,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_format_speed() {
        assert_eq!(format_speed(500.0), "500 B/s");
        assert_eq!(format_speed(1024.0), "1.0 KB/s");
        assert_eq!(format_speed(1536.0), "1.5 KB/s");
        assert_eq!(format_speed(1048576.0), "1.00 MB/s");
        assert_eq!(format_speed(1572864.0), "1.50 MB/s");
        assert_eq!(format_speed(1073741824.0), "1.00 GB/s");
    }

    #[test]
    fn test_format_eta() {
        assert_eq!(format_eta(30), "30s");
        assert_eq!(format_eta(60), "1m");
        assert_eq!(format_eta(90), "1m 30s");
        assert_eq!(format_eta(3600), "1h");
        assert_eq!(format_eta(3660), "1h 1m");
        assert_eq!(format_eta(7200), "2h");
    }

    #[test]
    fn test_extract_filename() {
        assert_eq!(extract_filename("file.txt"), "file.txt");
        assert_eq!(extract_filename("folder/file.txt"), "file.txt");
        assert_eq!(extract_filename("folder/subfolder/file.txt"), "file.txt");
        assert_eq!(extract_filename(""), "");
    }
}
