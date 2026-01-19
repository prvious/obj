//! S3 Upload Operations Module
//!
//! This module provides S3 upload functionality with progress tracking
//! using Tauri's event system for real-time updates.
//!
//! Supports both simple uploads (PutObject) for small files and
//! multipart uploads for large files (>100MB).
//!
//! Supports bandwidth throttling via the throttle module.

use aws_sdk_s3::primitives::ByteStream;
use aws_sdk_s3::types::CompletedMultipartUpload;
use aws_sdk_s3::types::CompletedPart;
use aws_sdk_s3::Client;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tauri::Emitter;
use tokio::fs::File;
use tokio::io::{AsyncReadExt, AsyncSeekExt};
use tokio::sync::Semaphore;

use crate::errors::{s3_error_mapping, AppError};
use crate::models::bucket::validation;
use crate::s3::progress_stream::{create_multipart_progress_stream, create_progress_stream};
use crate::s3::throttle::{BytesPerSecond, TransferThrottle, BANDWIDTH_MANAGER};

/// Threshold for using multipart upload (100 MB)
const MULTIPART_THRESHOLD: u64 = 100 * 1024 * 1024;

/// Part size for multipart upload (10 MB)
const MULTIPART_PART_SIZE: u64 = 10 * 1024 * 1024;

/// Maximum concurrent part uploads
const MAX_CONCURRENT_UPLOADS: usize = 4;

/// Progress update emitted during upload
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadProgress {
    /// Unique identifier for this upload
    pub upload_id: String,
    /// Name of the file being uploaded
    pub file_name: String,
    /// Full object key (destination path in S3)
    pub object_key: String,
    /// Bytes uploaded so far
    pub uploaded_bytes: u64,
    /// Total bytes to upload
    pub total_bytes: u64,
    /// Upload percentage (0-100)
    pub percentage: f64,
    /// Human-readable transfer speed (e.g., "1.5 MB/s")
    pub speed: String,
    /// Human-readable estimated time remaining (e.g., "2m 30s")
    pub eta: String,
    /// Upload status: "uploading", "completed", "cancelled", "error"
    pub status: String,
    /// Error message if status is "error"
    pub error_message: Option<String>,
}

/// Input for uploading a file
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadObjectInput {
    /// The bucket name to upload to
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The local file path to upload
    pub file_path: String,
    /// Optional custom object key (destination path in S3)
    /// If not provided, uses the file name from file_path
    pub object_key: Option<String>,
    /// Optional prefix to add to the object key (e.g., "folder/subfolder/")
    pub prefix: Option<String>,
    /// Optional bandwidth limit override in bytes/sec (0 = use global setting)
    pub bandwidth_limit: Option<BytesPerSecond>,
}

/// Response from starting an upload
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadObjectResponse {
    /// Unique identifier for tracking this upload
    pub upload_id: String,
    /// The object key where the file was uploaded
    pub object_key: String,
    /// Total size of the file in bytes
    pub total_bytes: u64,
}

/// Upload cancellation input
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelUploadInput {
    /// The upload ID to cancel
    pub upload_id: String,
}

/// Upload cancellation response
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelUploadResponse {
    /// The upload ID that was cancelled
    pub upload_id: String,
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

/// Extract filename from file path
fn extract_filename(file_path: &str) -> String {
    std::path::Path::new(file_path)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(file_path)
        .to_string()
}

/// Upload a file to S3 with progress tracking
///
/// This function:
/// 1. Validates the bucket name and file path
/// 2. Reads the file and determines total size
/// 3. Chooses upload strategy based on file size:
///    - Small files (≤100MB): Simple PutObject upload
///    - Large files (>100MB): Multipart upload with parallel parts
/// 4. Returns upload completion status
pub async fn upload_object<R: tauri::Runtime>(
    client: &Client,
    input: &UploadObjectInput,
    upload_id: &str,
    app_handle: &tauri::AppHandle<R>,
    cancel_token: tokio::sync::watch::Receiver<bool>,
) -> Result<UploadObjectResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate file path
    let file_path = PathBuf::from(&input.file_path);
    if !file_path.exists() {
        return Err(AppError::UploadFailed(
            input.file_path.clone(),
            "File not found".to_string(),
        ));
    }

    if !file_path.is_file() {
        return Err(AppError::UploadFailed(
            input.file_path.clone(),
            "Path is not a file".to_string(),
        ));
    }

    // Extract filename and build object key
    let file_name = extract_filename(&input.file_path);
    let object_key = if let Some(ref custom_key) = input.object_key {
        custom_key.clone()
    } else if let Some(ref prefix) = input.prefix {
        let prefix = prefix.trim_end_matches('/');
        if prefix.is_empty() {
            file_name.clone()
        } else {
            format!("{}/{}", prefix, file_name)
        }
    } else {
        file_name.clone()
    };

    // Validate object key
    if object_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            object_key.clone(),
            "Object key cannot be empty".to_string(),
        ));
    }

    // Get file metadata
    let metadata = tokio::fs::metadata(&file_path)
        .await
        .map_err(|e| AppError::UploadFailed(input.file_path.clone(), e.to_string()))?;

    let total_bytes = metadata.len();

    // Emit initial progress event
    let initial_progress = UploadProgress {
        upload_id: upload_id.to_string(),
        file_name: file_name.clone(),
        object_key: object_key.clone(),
        uploaded_bytes: 0,
        total_bytes,
        percentage: 0.0,
        speed: "0 B/s".to_string(),
        eta: "Calculating...".to_string(),
        status: "uploading".to_string(),
        error_message: None,
    };
    let _ = app_handle.emit("upload-progress", &initial_progress);

    // Check for cancellation before starting
    if *cancel_token.borrow() {
        emit_cancel_progress(
            app_handle,
            upload_id,
            &file_name,
            &object_key,
            0,
            total_bytes,
        );
        return Err(AppError::UploadFailed(
            object_key.clone(),
            "Upload cancelled by user".to_string(),
        ));
    }

    // Create bandwidth throttle for this upload
    let throttle = BANDWIDTH_MANAGER
        .create_upload_throttle(input.bandwidth_limit)
        .await;

    // Choose upload strategy based on file size
    if total_bytes > MULTIPART_THRESHOLD {
        // Use multipart upload for large files
        upload_multipart(
            client,
            input,
            upload_id,
            app_handle,
            cancel_token,
            &file_path,
            &file_name,
            &object_key,
            total_bytes,
            throttle,
        )
        .await
    } else {
        // Use simple upload for small files
        upload_simple(
            client,
            input,
            upload_id,
            app_handle,
            cancel_token,
            &file_path,
            &file_name,
            &object_key,
            total_bytes,
            throttle,
        )
        .await
    }
}

/// Emit a cancellation progress event
fn emit_cancel_progress<R: tauri::Runtime>(
    app_handle: &tauri::AppHandle<R>,
    upload_id: &str,
    file_name: &str,
    object_key: &str,
    uploaded_bytes: u64,
    total_bytes: u64,
) {
    let percentage = if total_bytes > 0 {
        (uploaded_bytes as f64 / total_bytes as f64) * 100.0
    } else {
        0.0
    };
    let cancel_progress = UploadProgress {
        upload_id: upload_id.to_string(),
        file_name: file_name.to_string(),
        object_key: object_key.to_string(),
        uploaded_bytes,
        total_bytes,
        percentage,
        speed: "0 B/s".to_string(),
        eta: "-".to_string(),
        status: "cancelled".to_string(),
        error_message: Some("Upload cancelled by user".to_string()),
    };
    let _ = app_handle.emit("upload-progress", &cancel_progress);
}

/// Simple upload for small files using PutObject
#[allow(clippy::too_many_arguments)]
async fn upload_simple<R: tauri::Runtime>(
    client: &Client,
    input: &UploadObjectInput,
    upload_id: &str,
    app_handle: &tauri::AppHandle<R>,
    cancel_token: tokio::sync::watch::Receiver<bool>,
    file_path: &PathBuf,
    file_name: &str,
    object_key: &str,
    total_bytes: u64,
    mut throttle: TransferThrottle,
) -> Result<UploadObjectResponse, AppError> {
    let mut file = File::open(file_path)
        .await
        .map_err(|e| AppError::UploadFailed(input.file_path.clone(), e.to_string()))?;

    let mut buffer = Vec::with_capacity(total_bytes as usize);
    let mut uploaded_bytes: u64 = 0;
    let mut chunk_buffer = vec![0u8; 64 * 1024]; // 64KB buffer for reading
    let start_time = std::time::Instant::now();
    let mut last_progress_emit = start_time;

    // Read file in chunks with progress tracking and throttling
    loop {
        // Check for cancellation
        if *cancel_token.borrow() {
            emit_cancel_progress(
                app_handle,
                upload_id,
                file_name,
                object_key,
                uploaded_bytes,
                total_bytes,
            );
            return Err(AppError::UploadFailed(
                object_key.to_string(),
                "Upload cancelled by user".to_string(),
            ));
        }

        let bytes_read = file
            .read(&mut chunk_buffer)
            .await
            .map_err(|e| AppError::UploadFailed(input.file_path.clone(), e.to_string()))?;

        if bytes_read == 0 {
            break; // EOF
        }

        // Apply bandwidth throttling
        throttle.wait_for_bandwidth(bytes_read as u64).await;

        buffer.extend_from_slice(&chunk_buffer[..bytes_read]);
        uploaded_bytes += bytes_read as u64;

        // Emit progress every 100ms or when complete
        let now = std::time::Instant::now();
        if now.duration_since(last_progress_emit).as_millis() >= 100
            || uploaded_bytes == total_bytes
        {
            let elapsed_secs = start_time.elapsed().as_secs_f64();
            let bytes_per_second = if elapsed_secs > 0.0 {
                uploaded_bytes as f64 / elapsed_secs
            } else {
                0.0
            };

            let remaining_bytes = total_bytes.saturating_sub(uploaded_bytes);
            let eta_seconds = if bytes_per_second > 0.0 {
                (remaining_bytes as f64 / bytes_per_second) as u64
            } else {
                0
            };

            let percentage = if total_bytes > 0 {
                (uploaded_bytes as f64 / total_bytes as f64) * 100.0
            } else {
                100.0
            };

            // During file read phase, show "reading" status
            let progress = UploadProgress {
                upload_id: upload_id.to_string(),
                file_name: file_name.to_string(),
                object_key: object_key.to_string(),
                uploaded_bytes,
                total_bytes,
                percentage: percentage * 0.5, // Reading is 50% of the progress
                speed: format_speed(bytes_per_second),
                eta: format_eta(eta_seconds),
                status: "uploading".to_string(),
                error_message: None,
            };
            let _ = app_handle.emit("upload-progress", &progress);
            last_progress_emit = now;
        }
    }

    // Emit progress at 50% (file read complete, now uploading)
    let reading_complete_progress = UploadProgress {
        upload_id: upload_id.to_string(),
        file_name: file_name.to_string(),
        object_key: object_key.to_string(),
        uploaded_bytes: total_bytes,
        total_bytes,
        percentage: 50.0,
        speed: "Uploading...".to_string(),
        eta: "Uploading to S3...".to_string(),
        status: "uploading".to_string(),
        error_message: None,
    };
    let _ = app_handle.emit("upload-progress", &reading_complete_progress);

    // Check for cancellation before S3 upload
    if *cancel_token.borrow() {
        emit_cancel_progress(
            app_handle,
            upload_id,
            file_name,
            object_key,
            total_bytes,
            total_bytes,
        );
        return Err(AppError::UploadFailed(
            object_key.to_string(),
            "Upload cancelled by user".to_string(),
        ));
    }

    // Create progress-tracking ByteStream for smoother progress updates during S3 upload
    // Progress during the upload phase goes from 50% to 100%
    let (progress_sender, mut progress_receiver) = tokio::sync::mpsc::unbounded_channel();
    let body = create_progress_stream(buffer, progress_sender, total_bytes, total_bytes / 2);

    // Spawn a task to handle progress updates from the stream
    let upload_id_for_progress = upload_id.to_string();
    let file_name_for_progress = file_name.to_string();
    let object_key_for_progress = object_key.to_string();
    let app_handle_for_progress = app_handle.clone();
    let progress_start_time = std::time::Instant::now();

    let progress_task = tokio::spawn(async move {
        while let Some(stream_progress) = progress_receiver.recv().await {
            // Calculate percentage: file reading is 50%, S3 upload is the remaining 50%
            // stream_progress.bytes_streamed includes base_bytes (total_bytes/2)
            let percentage = if stream_progress.total_bytes > 0 {
                // Map the streamed bytes to 50-100% range
                let upload_portion = stream_progress
                    .bytes_streamed
                    .saturating_sub(total_bytes / 2);
                50.0 + (upload_portion as f64 / (total_bytes / 2) as f64) * 50.0
            } else {
                100.0
            };

            let elapsed_secs = progress_start_time.elapsed().as_secs_f64();
            let bytes_per_second = if elapsed_secs > 0.0 {
                stream_progress.bytes_streamed as f64 / elapsed_secs
            } else {
                0.0
            };

            let remaining_bytes = total_bytes.saturating_sub(stream_progress.bytes_streamed);
            let eta_seconds = if bytes_per_second > 0.0 {
                (remaining_bytes as f64 / bytes_per_second) as u64
            } else {
                0
            };

            let progress = UploadProgress {
                upload_id: upload_id_for_progress.clone(),
                file_name: file_name_for_progress.clone(),
                object_key: object_key_for_progress.clone(),
                uploaded_bytes: stream_progress.bytes_streamed,
                total_bytes,
                percentage: percentage.min(99.9), // Cap at 99.9 until truly complete
                speed: format_speed(bytes_per_second),
                eta: format_eta(eta_seconds),
                status: "uploading".to_string(),
                error_message: None,
            };
            let _ = app_handle_for_progress.emit("upload-progress", &progress);
        }
    });

    // Upload to S3 using PutObject
    let upload_result = client
        .put_object()
        .bucket(&input.bucket_name)
        .key(object_key)
        .body(body)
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
        });

    // Wait for the progress task to finish (channel will close when body is dropped)
    let _ = progress_task.await;

    // Handle upload result
    upload_result?;

    // Emit completion event
    let completion_progress = UploadProgress {
        upload_id: upload_id.to_string(),
        file_name: file_name.to_string(),
        object_key: object_key.to_string(),
        uploaded_bytes: total_bytes,
        total_bytes,
        percentage: 100.0,
        speed: "0 B/s".to_string(),
        eta: "Complete".to_string(),
        status: "completed".to_string(),
        error_message: None,
    };
    let _ = app_handle.emit("upload-progress", &completion_progress);

    Ok(UploadObjectResponse {
        upload_id: upload_id.to_string(),
        object_key: object_key.to_string(),
        total_bytes,
    })
}

/// Multipart upload for large files (>100MB)
///
/// This function:
/// 1. Initiates a multipart upload
/// 2. Uploads parts in parallel (up to MAX_CONCURRENT_UPLOADS)
/// 3. Completes the multipart upload with all part ETags
/// 4. Handles cancellation and cleanup (abort multipart upload)
#[allow(clippy::too_many_arguments)]
async fn upload_multipart<R: tauri::Runtime>(
    client: &Client,
    input: &UploadObjectInput,
    upload_id: &str,
    app_handle: &tauri::AppHandle<R>,
    cancel_token: tokio::sync::watch::Receiver<bool>,
    file_path: &PathBuf,
    file_name: &str,
    object_key: &str,
    total_bytes: u64,
    throttle: TransferThrottle,
) -> Result<UploadObjectResponse, AppError> {
    // Step 1: Initiate multipart upload
    let create_multipart_result = client
        .create_multipart_upload()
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

    let s3_upload_id = create_multipart_result
        .upload_id()
        .ok_or_else(|| {
            AppError::UploadFailed(
                object_key.to_string(),
                "No upload ID returned from S3".to_string(),
            )
        })?
        .to_string();

    // Calculate number of parts
    let num_parts = ((total_bytes + MULTIPART_PART_SIZE - 1) / MULTIPART_PART_SIZE) as i32;

    // Shared state for tracking progress
    let uploaded_bytes = Arc::new(AtomicU64::new(0));
    let start_time = std::time::Instant::now();

    // Semaphore to limit concurrent uploads
    let semaphore = Arc::new(Semaphore::new(MAX_CONCURRENT_UPLOADS));

    // Shared throttle for bandwidth limiting across all parts
    let throttle = Arc::new(tokio::sync::Mutex::new(throttle));

    // Collect completed parts
    let completed_parts: Arc<tokio::sync::Mutex<Vec<(i32, CompletedPart)>>> = Arc::new(
        tokio::sync::Mutex::new(Vec::with_capacity(num_parts as usize)),
    );

    // Create a channel for progress updates from all parts
    let (progress_sender, mut progress_receiver) =
        tokio::sync::mpsc::unbounded_channel::<crate::s3::progress_stream::StreamProgress>();

    // Spawn a task to handle progress updates from all parts
    let upload_id_for_progress = upload_id.to_string();
    let file_name_for_progress = file_name.to_string();
    let object_key_for_progress = object_key.to_string();
    let app_handle_for_progress = app_handle.clone();
    let start_time_for_progress = start_time;

    let progress_task = tokio::spawn(async move {
        while let Some(stream_progress) = progress_receiver.recv().await {
            let current_uploaded = stream_progress.bytes_streamed;

            let elapsed_secs = start_time_for_progress.elapsed().as_secs_f64();
            let bytes_per_second = if elapsed_secs > 0.0 {
                current_uploaded as f64 / elapsed_secs
            } else {
                0.0
            };

            let remaining_bytes = total_bytes.saturating_sub(current_uploaded);
            let eta_seconds = if bytes_per_second > 0.0 {
                (remaining_bytes as f64 / bytes_per_second) as u64
            } else {
                0
            };

            let percentage = if total_bytes > 0 {
                (current_uploaded as f64 / total_bytes as f64) * 100.0
            } else {
                100.0
            };

            let progress = UploadProgress {
                upload_id: upload_id_for_progress.clone(),
                file_name: file_name_for_progress.clone(),
                object_key: object_key_for_progress.clone(),
                uploaded_bytes: current_uploaded,
                total_bytes,
                percentage: percentage.min(99.9), // Cap at 99.9 until truly complete
                speed: format_speed(bytes_per_second),
                eta: format_eta(eta_seconds),
                status: "uploading".to_string(),
                error_message: None,
            };
            let _ = app_handle_for_progress.emit("upload-progress", &progress);
        }
    });

    // Upload parts in parallel
    let mut handles = Vec::new();

    for part_number in 1..=num_parts {
        let client = client.clone();
        let bucket_name = input.bucket_name.clone();
        let object_key_clone = object_key.to_string();
        let s3_upload_id_clone = s3_upload_id.clone();
        let semaphore_clone = semaphore.clone();
        let uploaded_bytes_clone = uploaded_bytes.clone();
        let completed_parts_clone = completed_parts.clone();
        let file_path_clone = file_path.clone();
        let cancel_token_clone = cancel_token.clone();
        let throttle_clone = throttle.clone();
        let progress_sender_clone = progress_sender.clone();

        let handle = tokio::spawn(async move {
            // Acquire semaphore permit
            let _permit = semaphore_clone.acquire().await.map_err(|_| {
                AppError::UploadFailed(
                    object_key_clone.clone(),
                    "Failed to acquire semaphore".to_string(),
                )
            })?;

            // Check for cancellation
            if *cancel_token_clone.borrow() {
                return Err(AppError::UploadFailed(
                    object_key_clone.clone(),
                    "Upload cancelled by user".to_string(),
                ));
            }

            // Calculate byte range for this part
            let start_byte = (part_number as u64 - 1) * MULTIPART_PART_SIZE;
            let end_byte = std::cmp::min(start_byte + MULTIPART_PART_SIZE, total_bytes);
            let part_size = end_byte - start_byte;

            // Read part data from file
            let mut file = File::open(&file_path_clone)
                .await
                .map_err(|e| AppError::UploadFailed(object_key_clone.clone(), e.to_string()))?;

            file.seek(std::io::SeekFrom::Start(start_byte))
                .await
                .map_err(|e| AppError::UploadFailed(object_key_clone.clone(), e.to_string()))?;

            let mut part_data = vec![0u8; part_size as usize];
            file.read_exact(&mut part_data)
                .await
                .map_err(|e| AppError::UploadFailed(object_key_clone.clone(), e.to_string()))?;

            // Apply bandwidth throttling before uploading this part
            {
                let mut throttle = throttle_clone.lock().await;
                throttle.wait_for_bandwidth(part_size).await;
            }

            // Create progress-tracking ByteStream for smoother progress updates
            let body = create_multipart_progress_stream(
                part_data,
                uploaded_bytes_clone.clone(),
                progress_sender_clone,
                total_bytes,
            );

            // Upload the part with progress tracking
            let upload_part_result = client
                .upload_part()
                .bucket(&bucket_name)
                .key(&object_key_clone)
                .upload_id(&s3_upload_id_clone)
                .part_number(part_number)
                .body(body)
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

            // Get ETag from response
            let etag = upload_part_result
                .e_tag()
                .ok_or_else(|| {
                    AppError::UploadFailed(
                        object_key_clone.clone(),
                        format!("No ETag returned for part {}", part_number),
                    )
                })?
                .to_string();

            // Store completed part
            let completed_part = CompletedPart::builder()
                .e_tag(etag)
                .part_number(part_number)
                .build();

            completed_parts_clone
                .lock()
                .await
                .push((part_number, completed_part));

            Ok::<(), AppError>(())
        });

        handles.push(handle);
    }

    // Wait for all parts to complete
    let mut upload_error: Option<AppError> = None;
    for handle in handles {
        match handle.await {
            Ok(Ok(())) => {}
            Ok(Err(e)) => {
                upload_error = Some(e);
                break;
            }
            Err(e) => {
                upload_error = Some(AppError::UploadFailed(
                    object_key.to_string(),
                    format!("Task join error: {}", e),
                ));
                break;
            }
        }
    }

    // Drop the progress sender to signal the progress task to finish
    drop(progress_sender);
    // Wait for progress task to complete
    let _ = progress_task.await;

    // Check for cancellation or error
    if *cancel_token.borrow() || upload_error.is_some() {
        // Abort the multipart upload
        let _ = client
            .abort_multipart_upload()
            .bucket(&input.bucket_name)
            .key(object_key)
            .upload_id(&s3_upload_id)
            .send()
            .await;

        if let Some(err) = upload_error {
            return Err(err);
        }

        emit_cancel_progress(
            app_handle,
            upload_id,
            file_name,
            object_key,
            uploaded_bytes.load(Ordering::SeqCst),
            total_bytes,
        );
        return Err(AppError::UploadFailed(
            object_key.to_string(),
            "Upload cancelled by user".to_string(),
        ));
    }

    // Step 3: Complete multipart upload
    let mut parts = completed_parts.lock().await;
    parts.sort_by_key(|(part_num, _)| *part_num);

    let completed_multipart_upload = CompletedMultipartUpload::builder()
        .set_parts(Some(parts.iter().map(|(_, part)| part.clone()).collect()))
        .build();

    client
        .complete_multipart_upload()
        .bucket(&input.bucket_name)
        .key(object_key)
        .upload_id(&s3_upload_id)
        .multipart_upload(completed_multipart_upload)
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

    // Emit completion event
    let completion_progress = UploadProgress {
        upload_id: upload_id.to_string(),
        file_name: file_name.to_string(),
        object_key: object_key.to_string(),
        uploaded_bytes: total_bytes,
        total_bytes,
        percentage: 100.0,
        speed: "0 B/s".to_string(),
        eta: "Complete".to_string(),
        status: "completed".to_string(),
        error_message: None,
    };
    let _ = app_handle.emit("upload-progress", &completion_progress);

    Ok(UploadObjectResponse {
        upload_id: upload_id.to_string(),
        object_key: object_key.to_string(),
        total_bytes,
    })
}

// ============================================================================
// Bulk Upload Types and Implementation
// ============================================================================

/// Information about a file to be uploaded
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileToUpload {
    /// The local file path
    pub file_path: String,
    /// The target object key (destination in S3)
    pub object_key: String,
}

/// Conflict resolution strategy for file naming conflicts
#[derive(Debug, Clone, serde::Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum UploadConflictStrategy {
    /// Overwrite existing files
    Overwrite,
    /// Skip files that exist
    Skip,
    /// Rename new files by adding a number suffix
    #[default]
    Rename,
}

/// Input for uploading multiple files
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadObjectsBulkInput {
    /// The bucket name to upload to
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// List of files to upload with their target keys
    pub files: Vec<FileToUpload>,
    /// Strategy for handling naming conflicts
    pub conflict_strategy: Option<UploadConflictStrategy>,
}

/// Response from starting a bulk upload
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadObjectsBulkResponse {
    /// Unique identifier for tracking this bulk upload
    pub bulk_upload_id: String,
    /// Total number of files to upload
    pub total_files: usize,
    /// Total bytes across all files
    pub total_bytes: u64,
}

/// Progress update for bulk upload operation
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BulkUploadProgress {
    /// Unique identifier for this bulk upload
    pub bulk_upload_id: String,
    /// Index of current file being uploaded (1-based)
    pub current_index: usize,
    /// Total number of files to upload
    pub total_files: usize,
    /// Current file's object key
    pub current_object_key: String,
    /// Current file name being displayed
    pub current_file_name: String,
    /// Bytes uploaded for current file
    pub current_uploaded_bytes: u64,
    /// Total bytes for current file
    pub current_total_bytes: u64,
    /// Percentage for current file (0-100)
    pub current_percentage: f64,
    /// Total bytes uploaded across all files
    pub total_uploaded_bytes: u64,
    /// Total bytes across all files
    pub total_bytes: u64,
    /// Overall percentage (0-100)
    pub overall_percentage: f64,
    /// Human-readable transfer speed
    pub speed: String,
    /// Human-readable estimated time remaining
    pub eta: String,
    /// Status: "uploading", "completed", "completed_with_errors", "cancelled", "error"
    pub status: String,
    /// Error message if status is "error"
    pub error_message: Option<String>,
    /// List of files that failed to upload
    pub failed_files: Vec<String>,
    /// List of files that were skipped (due to conflict strategy)
    pub skipped_files: Vec<String>,
}

/// Bulk upload cancellation input
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelBulkUploadInput {
    /// The bulk upload ID to cancel
    pub bulk_upload_id: String,
}

/// Bulk upload cancellation response
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelBulkUploadResponse {
    /// The bulk upload ID that was cancelled
    pub bulk_upload_id: String,
    /// Whether the cancellation was successful
    pub success: bool,
}

/// Check if an object already exists in S3
async fn object_exists(client: &Client, bucket_name: &str, object_key: &str) -> bool {
    client
        .head_object()
        .bucket(bucket_name)
        .key(object_key)
        .send()
        .await
        .is_ok()
}

/// Generate a unique object key by adding a number suffix
fn generate_unique_key(object_key: &str, attempt: u32) -> String {
    if attempt == 0 {
        return object_key.to_string();
    }

    // Split into path and extension
    let path = std::path::Path::new(object_key);
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(object_key);
    let extension = path.extension().and_then(|s| s.to_str());
    let parent = path.parent().and_then(|p| p.to_str()).unwrap_or("");

    if let Some(ext) = extension {
        if parent.is_empty() {
            format!("{} ({}).{}", stem, attempt, ext)
        } else {
            format!("{}/{} ({}).{}", parent, stem, attempt, ext)
        }
    } else if parent.is_empty() {
        format!("{} ({})", stem, attempt)
    } else {
        format!("{}/{} ({})", parent, stem, attempt)
    }
}

/// Upload multiple files to S3 with progress tracking
///
/// This function:
/// 1. Validates all file paths and calculates total size
/// 2. Uploads files sequentially with progress events
/// 3. Handles conflicts based on the configured strategy
/// 4. Reports failed and skipped files
#[allow(clippy::too_many_arguments)]
pub async fn upload_objects_bulk<R: tauri::Runtime>(
    client: &Client,
    input: &UploadObjectsBulkInput,
    bulk_upload_id: &str,
    app_handle: &tauri::AppHandle<R>,
    cancel_token: tokio::sync::watch::Receiver<bool>,
) -> Result<UploadObjectsBulkResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    if input.files.is_empty() {
        return Err(AppError::UploadFailed(
            "bulk upload".to_string(),
            "No files to upload".to_string(),
        ));
    }

    let conflict_strategy = input
        .conflict_strategy
        .clone()
        .unwrap_or(UploadConflictStrategy::Rename);

    // Calculate total size and validate all files first
    let mut file_infos: Vec<(String, String, u64)> = Vec::new(); // (file_path, object_key, size)
    let mut total_bytes: u64 = 0;

    for file in &input.files {
        let file_path = PathBuf::from(&file.file_path);

        if !file_path.exists() {
            return Err(AppError::UploadFailed(
                file.file_path.clone(),
                "File not found".to_string(),
            ));
        }

        if !file_path.is_file() {
            return Err(AppError::UploadFailed(
                file.file_path.clone(),
                "Path is not a file".to_string(),
            ));
        }

        let metadata = tokio::fs::metadata(&file_path)
            .await
            .map_err(|e| AppError::UploadFailed(file.file_path.clone(), e.to_string()))?;

        let size = metadata.len();
        total_bytes += size;
        file_infos.push((file.file_path.clone(), file.object_key.clone(), size));
    }

    let total_files = file_infos.len();
    let start_time = std::time::Instant::now();
    let mut total_uploaded_bytes: u64 = 0;
    let mut completed_files_bytes: u64 = 0;
    let mut failed_files: Vec<String> = Vec::new();
    let mut skipped_files: Vec<String> = Vec::new();

    // Emit initial progress
    let initial_progress = BulkUploadProgress {
        bulk_upload_id: bulk_upload_id.to_string(),
        current_index: 0,
        total_files,
        current_object_key: String::new(),
        current_file_name: "Preparing...".to_string(),
        current_uploaded_bytes: 0,
        current_total_bytes: 0,
        current_percentage: 0.0,
        total_uploaded_bytes: 0,
        total_bytes,
        overall_percentage: 0.0,
        speed: "0 B/s".to_string(),
        eta: "Calculating...".to_string(),
        status: "uploading".to_string(),
        error_message: None,
        failed_files: Vec::new(),
        skipped_files: Vec::new(),
    };
    let _ = app_handle.emit("bulk-upload-progress", &initial_progress);

    // Upload files sequentially
    for (index, (file_path, object_key, file_size)) in file_infos.iter().enumerate() {
        // Check for cancellation
        if *cancel_token.borrow() {
            let cancel_progress = BulkUploadProgress {
                bulk_upload_id: bulk_upload_id.to_string(),
                current_index: index + 1,
                total_files,
                current_object_key: object_key.clone(),
                current_file_name: extract_filename(file_path),
                current_uploaded_bytes: 0,
                current_total_bytes: *file_size,
                current_percentage: 0.0,
                total_uploaded_bytes,
                total_bytes,
                overall_percentage: (total_uploaded_bytes as f64 / total_bytes as f64) * 100.0,
                speed: "0 B/s".to_string(),
                eta: "-".to_string(),
                status: "cancelled".to_string(),
                error_message: Some("Upload cancelled by user".to_string()),
                failed_files: failed_files.clone(),
                skipped_files: skipped_files.clone(),
            };
            let _ = app_handle.emit("bulk-upload-progress", &cancel_progress);
            return Err(AppError::UploadFailed(
                "bulk upload".to_string(),
                "Upload cancelled by user".to_string(),
            ));
        }

        let file_name = extract_filename(file_path);
        let mut final_object_key = object_key.clone();

        // Handle conflict strategy
        match conflict_strategy {
            UploadConflictStrategy::Skip => {
                if object_exists(client, &input.bucket_name, object_key).await {
                    skipped_files.push(object_key.clone());
                    completed_files_bytes += file_size;
                    total_uploaded_bytes = completed_files_bytes;
                    continue;
                }
            }
            UploadConflictStrategy::Rename => {
                // Find a unique name if the object exists
                let mut attempt = 0;
                while object_exists(client, &input.bucket_name, &final_object_key).await {
                    attempt += 1;
                    final_object_key = generate_unique_key(object_key, attempt);
                    if attempt > 100 {
                        // Safety limit
                        break;
                    }
                }
            }
            UploadConflictStrategy::Overwrite => {
                // Just use the original key, S3 PutObject overwrites by default
            }
        }

        // Emit progress for starting this file
        let elapsed_secs = start_time.elapsed().as_secs_f64();
        let bytes_per_second = if elapsed_secs > 0.0 {
            total_uploaded_bytes as f64 / elapsed_secs
        } else {
            0.0
        };

        let file_start_progress = BulkUploadProgress {
            bulk_upload_id: bulk_upload_id.to_string(),
            current_index: index + 1,
            total_files,
            current_object_key: final_object_key.clone(),
            current_file_name: file_name.clone(),
            current_uploaded_bytes: 0,
            current_total_bytes: *file_size,
            current_percentage: 0.0,
            total_uploaded_bytes,
            total_bytes,
            overall_percentage: (total_uploaded_bytes as f64 / total_bytes as f64) * 100.0,
            speed: format_speed(bytes_per_second),
            eta: calculate_eta(total_bytes, total_uploaded_bytes, bytes_per_second),
            status: "uploading".to_string(),
            error_message: None,
            failed_files: failed_files.clone(),
            skipped_files: skipped_files.clone(),
        };
        let _ = app_handle.emit("bulk-upload-progress", &file_start_progress);

        // Upload the file
        let upload_result = upload_single_file_for_bulk(
            client,
            &input.bucket_name,
            file_path,
            &final_object_key,
            *file_size,
            bulk_upload_id,
            index + 1,
            total_files,
            total_uploaded_bytes,
            total_bytes,
            &failed_files,
            &skipped_files,
            app_handle,
            cancel_token.clone(),
            start_time,
        )
        .await;

        match upload_result {
            Ok(()) => {
                completed_files_bytes += file_size;
                total_uploaded_bytes = completed_files_bytes;
            }
            Err(e) => {
                if e.to_string().contains("cancelled") {
                    // Propagate cancellation
                    let cancel_progress = BulkUploadProgress {
                        bulk_upload_id: bulk_upload_id.to_string(),
                        current_index: index + 1,
                        total_files,
                        current_object_key: final_object_key.clone(),
                        current_file_name: file_name.clone(),
                        current_uploaded_bytes: 0,
                        current_total_bytes: *file_size,
                        current_percentage: 0.0,
                        total_uploaded_bytes,
                        total_bytes,
                        overall_percentage: (total_uploaded_bytes as f64 / total_bytes as f64)
                            * 100.0,
                        speed: "0 B/s".to_string(),
                        eta: "-".to_string(),
                        status: "cancelled".to_string(),
                        error_message: Some("Upload cancelled by user".to_string()),
                        failed_files: failed_files.clone(),
                        skipped_files: skipped_files.clone(),
                    };
                    let _ = app_handle.emit("bulk-upload-progress", &cancel_progress);
                    return Err(e);
                }
                // Record the failure but continue with other files
                failed_files.push(object_key.clone());
                completed_files_bytes += file_size;
                total_uploaded_bytes = completed_files_bytes;
            }
        }
    }

    // Determine final status
    let final_status = if failed_files.is_empty() {
        "completed"
    } else {
        "completed_with_errors"
    };

    // Emit completion event
    let completion_progress = BulkUploadProgress {
        bulk_upload_id: bulk_upload_id.to_string(),
        current_index: total_files,
        total_files,
        current_object_key: String::new(),
        current_file_name: String::new(),
        current_uploaded_bytes: 0,
        current_total_bytes: 0,
        current_percentage: 100.0,
        total_uploaded_bytes,
        total_bytes,
        overall_percentage: 100.0,
        speed: "0 B/s".to_string(),
        eta: "Complete".to_string(),
        status: final_status.to_string(),
        error_message: None,
        failed_files: failed_files.clone(),
        skipped_files: skipped_files.clone(),
    };
    let _ = app_handle.emit("bulk-upload-progress", &completion_progress);

    Ok(UploadObjectsBulkResponse {
        bulk_upload_id: bulk_upload_id.to_string(),
        total_files,
        total_bytes,
    })
}

/// Calculate ETA string
fn calculate_eta(total_bytes: u64, uploaded_bytes: u64, bytes_per_second: f64) -> String {
    if bytes_per_second <= 0.0 {
        return "Calculating...".to_string();
    }
    let remaining_bytes = total_bytes.saturating_sub(uploaded_bytes);
    let eta_seconds = (remaining_bytes as f64 / bytes_per_second) as u64;
    format_eta(eta_seconds)
}

/// Upload a single file as part of bulk upload with progress reporting
#[allow(clippy::too_many_arguments)]
async fn upload_single_file_for_bulk<R: tauri::Runtime>(
    client: &Client,
    bucket_name: &str,
    file_path: &str,
    object_key: &str,
    file_size: u64,
    bulk_upload_id: &str,
    current_index: usize,
    total_files: usize,
    base_total_uploaded: u64,
    total_bytes: u64,
    failed_files: &[String],
    skipped_files: &[String],
    app_handle: &tauri::AppHandle<R>,
    cancel_token: tokio::sync::watch::Receiver<bool>,
    start_time: std::time::Instant,
) -> Result<(), AppError> {
    let file_name = extract_filename(file_path);
    let path = PathBuf::from(file_path);

    // Use simple upload for all files in bulk (for simplicity and progress tracking)
    let mut file = File::open(&path)
        .await
        .map_err(|e| AppError::UploadFailed(file_path.to_string(), e.to_string()))?;

    let mut buffer = Vec::with_capacity(file_size as usize);
    let mut uploaded_bytes: u64 = 0;
    let mut chunk_buffer = vec![0u8; 64 * 1024]; // 64KB buffer for reading
    let mut last_progress_emit = std::time::Instant::now();

    // Read file in chunks with progress tracking
    loop {
        // Check for cancellation
        if *cancel_token.borrow() {
            return Err(AppError::UploadFailed(
                object_key.to_string(),
                "Upload cancelled by user".to_string(),
            ));
        }

        let bytes_read = file
            .read(&mut chunk_buffer)
            .await
            .map_err(|e| AppError::UploadFailed(file_path.to_string(), e.to_string()))?;

        if bytes_read == 0 {
            break; // EOF
        }

        buffer.extend_from_slice(&chunk_buffer[..bytes_read]);
        uploaded_bytes += bytes_read as u64;

        // Emit progress every 100ms or when complete
        let now = std::time::Instant::now();
        if now.duration_since(last_progress_emit).as_millis() >= 100 || uploaded_bytes == file_size
        {
            let current_percentage = if file_size > 0 {
                (uploaded_bytes as f64 / file_size as f64) * 100.0 * 0.5 // Reading is 50%
            } else {
                50.0
            };

            let actual_total_uploaded = base_total_uploaded + (uploaded_bytes / 2); // Account for read phase
            let overall_percentage = if total_bytes > 0 {
                (actual_total_uploaded as f64 / total_bytes as f64) * 100.0
            } else {
                0.0
            };

            let elapsed_secs = start_time.elapsed().as_secs_f64();
            let bytes_per_second = if elapsed_secs > 0.0 {
                actual_total_uploaded as f64 / elapsed_secs
            } else {
                0.0
            };

            let progress = BulkUploadProgress {
                bulk_upload_id: bulk_upload_id.to_string(),
                current_index,
                total_files,
                current_object_key: object_key.to_string(),
                current_file_name: file_name.clone(),
                current_uploaded_bytes: uploaded_bytes,
                current_total_bytes: file_size,
                current_percentage,
                total_uploaded_bytes: actual_total_uploaded,
                total_bytes,
                overall_percentage,
                speed: format_speed(bytes_per_second),
                eta: calculate_eta(total_bytes, actual_total_uploaded, bytes_per_second),
                status: "uploading".to_string(),
                error_message: None,
                failed_files: failed_files.to_vec(),
                skipped_files: skipped_files.to_vec(),
            };
            let _ = app_handle.emit("bulk-upload-progress", &progress);
            last_progress_emit = now;
        }
    }

    // Check for cancellation before S3 upload
    if *cancel_token.borrow() {
        return Err(AppError::UploadFailed(
            object_key.to_string(),
            "Upload cancelled by user".to_string(),
        ));
    }

    // Emit progress at ~50% (file read complete, now uploading)
    let actual_total_uploaded = base_total_uploaded + (file_size / 2);
    let elapsed_secs = start_time.elapsed().as_secs_f64();
    let bytes_per_second = if elapsed_secs > 0.0 {
        actual_total_uploaded as f64 / elapsed_secs
    } else {
        0.0
    };

    let uploading_progress = BulkUploadProgress {
        bulk_upload_id: bulk_upload_id.to_string(),
        current_index,
        total_files,
        current_object_key: object_key.to_string(),
        current_file_name: file_name.clone(),
        current_uploaded_bytes: file_size,
        current_total_bytes: file_size,
        current_percentage: 50.0,
        total_uploaded_bytes: actual_total_uploaded,
        total_bytes,
        overall_percentage: (actual_total_uploaded as f64 / total_bytes as f64) * 100.0,
        speed: format_speed(bytes_per_second),
        eta: calculate_eta(total_bytes, actual_total_uploaded, bytes_per_second),
        status: "uploading".to_string(),
        error_message: None,
        failed_files: failed_files.to_vec(),
        skipped_files: skipped_files.to_vec(),
    };
    let _ = app_handle.emit("bulk-upload-progress", &uploading_progress);

    // Create ByteStream from buffer
    let body = ByteStream::from(buffer);

    // Upload to S3 using PutObject
    client
        .put_object()
        .bucket(bucket_name)
        .key(object_key)
        .body(body)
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

    // Emit completion for this file
    let final_total_uploaded = base_total_uploaded + file_size;
    let final_elapsed = start_time.elapsed().as_secs_f64();
    let final_speed = if final_elapsed > 0.0 {
        final_total_uploaded as f64 / final_elapsed
    } else {
        0.0
    };

    let completion_progress = BulkUploadProgress {
        bulk_upload_id: bulk_upload_id.to_string(),
        current_index,
        total_files,
        current_object_key: object_key.to_string(),
        current_file_name: file_name.clone(),
        current_uploaded_bytes: file_size,
        current_total_bytes: file_size,
        current_percentage: 100.0,
        total_uploaded_bytes: final_total_uploaded,
        total_bytes,
        overall_percentage: (final_total_uploaded as f64 / total_bytes as f64) * 100.0,
        speed: format_speed(final_speed),
        eta: calculate_eta(total_bytes, final_total_uploaded, final_speed),
        status: "uploading".to_string(),
        error_message: None,
        failed_files: failed_files.to_vec(),
        skipped_files: skipped_files.to_vec(),
    };
    let _ = app_handle.emit("bulk-upload-progress", &completion_progress);

    Ok(())
}

// ============================================================================
// Folder Upload Types and Implementation
// ============================================================================

/// Input for scanning a local folder for upload
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanFolderForUploadInput {
    /// The local folder path to scan
    pub folder_path: String,
    /// Optional prefix to add to all object keys (e.g., "destination/folder/")
    pub destination_prefix: Option<String>,
}

/// Response from scanning a local folder
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanFolderForUploadResponse {
    /// Total number of files found
    pub total_files: usize,
    /// Total size in bytes
    pub total_bytes: u64,
    /// Human-readable formatted size
    pub formatted_size: String,
    /// List of files with their relative paths (for display)
    pub file_paths: Vec<String>,
    /// Whether any empty directories were found (will create placeholder objects)
    pub has_empty_directories: bool,
    /// Number of empty directories found
    pub empty_directory_count: usize,
}

/// Upload mode for folder structure
#[derive(Debug, Clone, serde::Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum FolderUploadMode {
    /// Preserve the folder hierarchy from the local filesystem
    #[default]
    Hierarchical,
    /// Flatten all files into the destination (no subdirectories)
    Flat,
}

/// Input for uploading a folder
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadFolderInput {
    /// The bucket name to upload to
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The local folder path to upload
    pub folder_path: String,
    /// Optional prefix to add to all object keys (e.g., "destination/folder/")
    pub destination_prefix: Option<String>,
    /// Upload mode (hierarchical or flat)
    pub upload_mode: Option<FolderUploadMode>,
    /// Strategy for handling naming conflicts
    pub conflict_strategy: Option<UploadConflictStrategy>,
    /// Whether to create placeholder objects for empty directories
    pub include_empty_directories: Option<bool>,
}

/// Response from starting a folder upload
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadFolderResponse {
    /// Unique identifier for tracking this folder upload
    pub folder_upload_id: String,
    /// Total number of files to upload
    pub total_files: usize,
    /// Total bytes across all files
    pub total_bytes: u64,
}

/// Progress update for folder upload operation
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderUploadProgress {
    /// Unique identifier for this folder upload
    pub folder_upload_id: String,
    /// Index of current file being uploaded (1-based)
    pub current_index: usize,
    /// Total number of files to upload
    pub total_files: usize,
    /// Current file's object key
    pub current_object_key: String,
    /// Current file name being displayed
    pub current_file_name: String,
    /// Bytes uploaded for current file
    pub current_uploaded_bytes: u64,
    /// Total bytes for current file
    pub current_total_bytes: u64,
    /// Percentage for current file (0-100)
    pub current_percentage: f64,
    /// Total bytes uploaded across all files
    pub total_uploaded_bytes: u64,
    /// Total bytes across all files
    pub total_bytes: u64,
    /// Overall percentage (0-100)
    pub overall_percentage: f64,
    /// Human-readable transfer speed
    pub speed: String,
    /// Human-readable estimated time remaining
    pub eta: String,
    /// Status: "uploading", "completed", "completed_with_errors", "cancelled", "error"
    pub status: String,
    /// Error message if status is "error"
    pub error_message: Option<String>,
    /// List of files that failed to upload
    pub failed_files: Vec<String>,
    /// List of files that were skipped (due to conflict strategy)
    pub skipped_files: Vec<String>,
}

/// Folder upload cancellation input
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelFolderUploadInput {
    /// The folder upload ID to cancel
    pub folder_upload_id: String,
}

/// Folder upload cancellation response
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CancelFolderUploadResponse {
    /// The folder upload ID that was cancelled
    pub folder_upload_id: String,
    /// Whether the cancellation was successful
    pub success: bool,
}

/// Format bytes into human-readable size string
fn format_size(bytes: u64) -> String {
    const KB: u64 = 1024;
    const MB: u64 = KB * 1024;
    const GB: u64 = MB * 1024;
    const TB: u64 = GB * 1024;

    if bytes < KB {
        format!("{} B", bytes)
    } else if bytes < MB {
        format!("{:.1} KB", bytes as f64 / KB as f64)
    } else if bytes < GB {
        format!("{:.2} MB", bytes as f64 / MB as f64)
    } else if bytes < TB {
        format!("{:.2} GB", bytes as f64 / GB as f64)
    } else {
        format!("{:.2} TB", bytes as f64 / TB as f64)
    }
}

/// Recursively collect all files in a directory
fn collect_files_recursive(
    base_path: &std::path::Path,
    current_path: &std::path::Path,
    files: &mut Vec<(std::path::PathBuf, String)>, // (absolute path, relative path)
    empty_dirs: &mut Vec<String>,                  // relative paths of empty directories
) -> Result<(), AppError> {
    let entries = std::fs::read_dir(current_path).map_err(|e| {
        AppError::UploadFailed(
            current_path.display().to_string(),
            format!("Failed to read directory: {}", e),
        )
    })?;

    let mut has_entries = false;
    let mut has_files = false;

    for entry in entries {
        has_entries = true;
        let entry = entry.map_err(|e| {
            AppError::UploadFailed(
                current_path.display().to_string(),
                format!("Failed to read directory entry: {}", e),
            )
        })?;

        let path = entry.path();
        let relative_path = path
            .strip_prefix(base_path)
            .map_err(|e| {
                AppError::UploadFailed(
                    path.display().to_string(),
                    format!("Failed to get relative path: {}", e),
                )
            })?
            .to_string_lossy()
            .to_string();

        if path.is_dir() {
            // Recursively process subdirectory
            collect_files_recursive(base_path, &path, files, empty_dirs)?;
        } else if path.is_file() {
            has_files = true;
            // Convert backslashes to forward slashes for S3 keys
            let normalized_path = relative_path.replace('\\', "/");
            files.push((path, normalized_path));
        }
    }

    // Check if this directory is empty (has entries but no files in this dir or subdirs)
    if has_entries && !has_files {
        // Check if any files were added from subdirectories
        let current_rel = current_path
            .strip_prefix(base_path)
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();

        if !current_rel.is_empty() {
            let current_rel_normalized = current_rel.replace('\\', "/");
            let has_files_in_subtree = files
                .iter()
                .any(|(_, rel)| rel.starts_with(&current_rel_normalized));
            if !has_files_in_subtree {
                empty_dirs.push(format!("{}/", current_rel_normalized));
            }
        }
    } else if !has_entries {
        // Completely empty directory
        let current_rel = current_path
            .strip_prefix(base_path)
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();

        if !current_rel.is_empty() {
            empty_dirs.push(format!("{}/", current_rel.replace('\\', "/")));
        }
    }

    Ok(())
}

/// Scan a local folder to gather information for upload
pub fn scan_folder_for_upload(
    input: &ScanFolderForUploadInput,
) -> Result<ScanFolderForUploadResponse, AppError> {
    let folder_path = PathBuf::from(&input.folder_path);

    // Validate folder exists and is a directory
    if !folder_path.exists() {
        return Err(AppError::UploadFailed(
            input.folder_path.clone(),
            "Folder not found".to_string(),
        ));
    }

    if !folder_path.is_dir() {
        return Err(AppError::UploadFailed(
            input.folder_path.clone(),
            "Path is not a directory".to_string(),
        ));
    }

    // Collect all files recursively
    let mut files: Vec<(PathBuf, String)> = Vec::new();
    let mut empty_dirs: Vec<String> = Vec::new();
    collect_files_recursive(&folder_path, &folder_path, &mut files, &mut empty_dirs)?;

    // Calculate total size
    let mut total_bytes: u64 = 0;
    for (file_path, _) in &files {
        let metadata = std::fs::metadata(file_path).map_err(|e| {
            AppError::UploadFailed(
                file_path.display().to_string(),
                format!("Failed to get file metadata: {}", e),
            )
        })?;
        total_bytes += metadata.len();
    }

    // Build file paths list for display
    let file_paths: Vec<String> = files.iter().map(|(_, rel)| rel.clone()).collect();

    Ok(ScanFolderForUploadResponse {
        total_files: files.len(),
        total_bytes,
        formatted_size: format_size(total_bytes),
        file_paths,
        has_empty_directories: !empty_dirs.is_empty(),
        empty_directory_count: empty_dirs.len(),
    })
}

/// Upload a folder to S3 with progress tracking
///
/// This function:
/// 1. Validates the folder path
/// 2. Recursively scans for all files
/// 3. Uploads files sequentially with progress events
/// 4. Optionally creates placeholder objects for empty directories
/// 5. Handles conflicts based on the configured strategy
#[allow(clippy::too_many_arguments)]
pub async fn upload_folder<R: tauri::Runtime>(
    client: &Client,
    input: &UploadFolderInput,
    folder_upload_id: &str,
    app_handle: &tauri::AppHandle<R>,
    cancel_token: tokio::sync::watch::Receiver<bool>,
) -> Result<UploadFolderResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    let folder_path = PathBuf::from(&input.folder_path);

    // Validate folder exists
    if !folder_path.exists() {
        return Err(AppError::UploadFailed(
            input.folder_path.clone(),
            "Folder not found".to_string(),
        ));
    }

    if !folder_path.is_dir() {
        return Err(AppError::UploadFailed(
            input.folder_path.clone(),
            "Path is not a directory".to_string(),
        ));
    }

    let conflict_strategy = input
        .conflict_strategy
        .clone()
        .unwrap_or(UploadConflictStrategy::Rename);

    let upload_mode = input
        .upload_mode
        .clone()
        .unwrap_or(FolderUploadMode::Hierarchical);

    let include_empty_dirs = input.include_empty_directories.unwrap_or(false);

    // Get the folder name to use as base prefix
    let folder_name = folder_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("upload")
        .to_string();

    // Collect all files recursively
    let mut files: Vec<(PathBuf, String)> = Vec::new();
    let mut empty_dirs: Vec<String> = Vec::new();
    collect_files_recursive(&folder_path, &folder_path, &mut files, &mut empty_dirs)?;

    if files.is_empty() && empty_dirs.is_empty() {
        return Err(AppError::UploadFailed(
            input.folder_path.clone(),
            "Folder is empty".to_string(),
        ));
    }

    // Calculate total size
    let mut file_infos: Vec<(PathBuf, String, u64)> = Vec::new(); // (absolute path, object key, size)
    let mut total_bytes: u64 = 0;

    for (file_path, relative_path) in &files {
        let metadata = tokio::fs::metadata(file_path)
            .await
            .map_err(|e| AppError::UploadFailed(file_path.display().to_string(), e.to_string()))?;

        let size = metadata.len();
        total_bytes += size;

        // Build object key based on mode and destination prefix
        let object_key = match upload_mode {
            FolderUploadMode::Hierarchical => {
                // Include folder structure: destination_prefix/folder_name/relative_path
                let base = if let Some(ref prefix) = input.destination_prefix {
                    let prefix = prefix.trim_end_matches('/');
                    if prefix.is_empty() {
                        folder_name.clone()
                    } else {
                        format!("{}/{}", prefix, folder_name)
                    }
                } else {
                    folder_name.clone()
                };
                format!("{}/{}", base, relative_path)
            }
            FolderUploadMode::Flat => {
                // Flatten: destination_prefix/filename (no subdirectories)
                let file_name = std::path::Path::new(relative_path)
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or(relative_path);

                if let Some(ref prefix) = input.destination_prefix {
                    let prefix = prefix.trim_end_matches('/');
                    if prefix.is_empty() {
                        file_name.to_string()
                    } else {
                        format!("{}/{}", prefix, file_name)
                    }
                } else {
                    file_name.to_string()
                }
            }
        };

        file_infos.push((file_path.clone(), object_key, size));
    }

    let total_files = file_infos.len();
    let start_time = std::time::Instant::now();
    let mut total_uploaded_bytes: u64 = 0;
    let mut completed_files_bytes: u64 = 0;
    let mut failed_files: Vec<String> = Vec::new();
    let mut skipped_files: Vec<String> = Vec::new();

    // Emit initial progress
    let initial_progress = FolderUploadProgress {
        folder_upload_id: folder_upload_id.to_string(),
        current_index: 0,
        total_files,
        current_object_key: String::new(),
        current_file_name: "Preparing...".to_string(),
        current_uploaded_bytes: 0,
        current_total_bytes: 0,
        current_percentage: 0.0,
        total_uploaded_bytes: 0,
        total_bytes,
        overall_percentage: 0.0,
        speed: "0 B/s".to_string(),
        eta: "Calculating...".to_string(),
        status: "uploading".to_string(),
        error_message: None,
        failed_files: Vec::new(),
        skipped_files: Vec::new(),
    };
    let _ = app_handle.emit("folder-upload-progress", &initial_progress);

    // Upload files sequentially
    for (index, (file_path, object_key, file_size)) in file_infos.iter().enumerate() {
        // Check for cancellation
        if *cancel_token.borrow() {
            let cancel_progress = FolderUploadProgress {
                folder_upload_id: folder_upload_id.to_string(),
                current_index: index + 1,
                total_files,
                current_object_key: object_key.clone(),
                current_file_name: extract_filename(&file_path.display().to_string()),
                current_uploaded_bytes: 0,
                current_total_bytes: *file_size,
                current_percentage: 0.0,
                total_uploaded_bytes,
                total_bytes,
                overall_percentage: (total_uploaded_bytes as f64 / total_bytes as f64) * 100.0,
                speed: "0 B/s".to_string(),
                eta: "-".to_string(),
                status: "cancelled".to_string(),
                error_message: Some("Upload cancelled by user".to_string()),
                failed_files: failed_files.clone(),
                skipped_files: skipped_files.clone(),
            };
            let _ = app_handle.emit("folder-upload-progress", &cancel_progress);
            return Err(AppError::UploadFailed(
                "folder upload".to_string(),
                "Upload cancelled by user".to_string(),
            ));
        }

        let file_name = extract_filename(&file_path.display().to_string());
        let mut final_object_key = object_key.clone();

        // Handle conflict strategy
        match conflict_strategy {
            UploadConflictStrategy::Skip => {
                if object_exists(client, &input.bucket_name, object_key).await {
                    skipped_files.push(object_key.clone());
                    completed_files_bytes += file_size;
                    total_uploaded_bytes = completed_files_bytes;
                    continue;
                }
            }
            UploadConflictStrategy::Rename => {
                // Find a unique name if the object exists
                let mut attempt = 0;
                while object_exists(client, &input.bucket_name, &final_object_key).await {
                    attempt += 1;
                    final_object_key = generate_unique_key(object_key, attempt);
                    if attempt > 100 {
                        // Safety limit
                        break;
                    }
                }
            }
            UploadConflictStrategy::Overwrite => {
                // Just use the original key, S3 PutObject overwrites by default
            }
        }

        // Emit progress for starting this file
        let elapsed_secs = start_time.elapsed().as_secs_f64();
        let bytes_per_second = if elapsed_secs > 0.0 {
            total_uploaded_bytes as f64 / elapsed_secs
        } else {
            0.0
        };

        let file_start_progress = FolderUploadProgress {
            folder_upload_id: folder_upload_id.to_string(),
            current_index: index + 1,
            total_files,
            current_object_key: final_object_key.clone(),
            current_file_name: file_name.clone(),
            current_uploaded_bytes: 0,
            current_total_bytes: *file_size,
            current_percentage: 0.0,
            total_uploaded_bytes,
            total_bytes,
            overall_percentage: (total_uploaded_bytes as f64 / total_bytes as f64) * 100.0,
            speed: format_speed(bytes_per_second),
            eta: calculate_eta(total_bytes, total_uploaded_bytes, bytes_per_second),
            status: "uploading".to_string(),
            error_message: None,
            failed_files: failed_files.clone(),
            skipped_files: skipped_files.clone(),
        };
        let _ = app_handle.emit("folder-upload-progress", &file_start_progress);

        // Upload the file
        let upload_result = upload_single_file_for_folder(
            client,
            &input.bucket_name,
            &file_path.display().to_string(),
            &final_object_key,
            *file_size,
            folder_upload_id,
            index + 1,
            total_files,
            total_uploaded_bytes,
            total_bytes,
            &failed_files,
            &skipped_files,
            app_handle,
            cancel_token.clone(),
            start_time,
        )
        .await;

        match upload_result {
            Ok(()) => {
                completed_files_bytes += file_size;
                total_uploaded_bytes = completed_files_bytes;
            }
            Err(e) => {
                if e.to_string().contains("cancelled") {
                    // Propagate cancellation
                    let cancel_progress = FolderUploadProgress {
                        folder_upload_id: folder_upload_id.to_string(),
                        current_index: index + 1,
                        total_files,
                        current_object_key: final_object_key.clone(),
                        current_file_name: file_name.clone(),
                        current_uploaded_bytes: 0,
                        current_total_bytes: *file_size,
                        current_percentage: 0.0,
                        total_uploaded_bytes,
                        total_bytes,
                        overall_percentage: (total_uploaded_bytes as f64 / total_bytes as f64)
                            * 100.0,
                        speed: "0 B/s".to_string(),
                        eta: "-".to_string(),
                        status: "cancelled".to_string(),
                        error_message: Some("Upload cancelled by user".to_string()),
                        failed_files: failed_files.clone(),
                        skipped_files: skipped_files.clone(),
                    };
                    let _ = app_handle.emit("folder-upload-progress", &cancel_progress);
                    return Err(e);
                }
                // Record the failure but continue with other files
                failed_files.push(object_key.clone());
                completed_files_bytes += file_size;
                total_uploaded_bytes = completed_files_bytes;
            }
        }
    }

    // Create placeholder objects for empty directories if requested
    if include_empty_dirs && !empty_dirs.is_empty() {
        for empty_dir in &empty_dirs {
            // Build object key for empty directory placeholder
            let placeholder_key = if let Some(ref prefix) = input.destination_prefix {
                let prefix = prefix.trim_end_matches('/');
                if prefix.is_empty() {
                    format!("{}/{}", folder_name, empty_dir)
                } else {
                    format!("{}/{}/{}", prefix, folder_name, empty_dir)
                }
            } else {
                format!("{}/{}", folder_name, empty_dir)
            };

            // Create empty object as placeholder
            let result = client
                .put_object()
                .bucket(&input.bucket_name)
                .key(&placeholder_key)
                .body(ByteStream::from(Vec::new()))
                .send()
                .await;

            if let Err(e) = result {
                log::warn!(
                    "Failed to create empty directory placeholder {}: {}",
                    placeholder_key,
                    e
                );
            }
        }
    }

    // Determine final status
    let final_status = if failed_files.is_empty() {
        "completed"
    } else {
        "completed_with_errors"
    };

    // Emit completion event
    let completion_progress = FolderUploadProgress {
        folder_upload_id: folder_upload_id.to_string(),
        current_index: total_files,
        total_files,
        current_object_key: String::new(),
        current_file_name: String::new(),
        current_uploaded_bytes: 0,
        current_total_bytes: 0,
        current_percentage: 100.0,
        total_uploaded_bytes,
        total_bytes,
        overall_percentage: 100.0,
        speed: "0 B/s".to_string(),
        eta: "Complete".to_string(),
        status: final_status.to_string(),
        error_message: None,
        failed_files: failed_files.clone(),
        skipped_files: skipped_files.clone(),
    };
    let _ = app_handle.emit("folder-upload-progress", &completion_progress);

    Ok(UploadFolderResponse {
        folder_upload_id: folder_upload_id.to_string(),
        total_files,
        total_bytes,
    })
}

/// Upload a single file as part of folder upload with progress reporting
#[allow(clippy::too_many_arguments)]
async fn upload_single_file_for_folder<R: tauri::Runtime>(
    client: &Client,
    bucket_name: &str,
    file_path: &str,
    object_key: &str,
    file_size: u64,
    folder_upload_id: &str,
    current_index: usize,
    total_files: usize,
    base_total_uploaded: u64,
    total_bytes: u64,
    failed_files: &[String],
    skipped_files: &[String],
    app_handle: &tauri::AppHandle<R>,
    cancel_token: tokio::sync::watch::Receiver<bool>,
    start_time: std::time::Instant,
) -> Result<(), AppError> {
    let file_name = extract_filename(file_path);
    let path = PathBuf::from(file_path);

    // Use simple upload for all files
    let mut file = File::open(&path)
        .await
        .map_err(|e| AppError::UploadFailed(file_path.to_string(), e.to_string()))?;

    let mut buffer = Vec::with_capacity(file_size as usize);
    let mut uploaded_bytes: u64 = 0;
    let mut chunk_buffer = vec![0u8; 64 * 1024]; // 64KB buffer for reading
    let mut last_progress_emit = std::time::Instant::now();

    // Read file in chunks with progress tracking
    loop {
        // Check for cancellation
        if *cancel_token.borrow() {
            return Err(AppError::UploadFailed(
                object_key.to_string(),
                "Upload cancelled by user".to_string(),
            ));
        }

        let bytes_read = file
            .read(&mut chunk_buffer)
            .await
            .map_err(|e| AppError::UploadFailed(file_path.to_string(), e.to_string()))?;

        if bytes_read == 0 {
            break; // EOF
        }

        buffer.extend_from_slice(&chunk_buffer[..bytes_read]);
        uploaded_bytes += bytes_read as u64;

        // Emit progress every 100ms or when complete
        let now = std::time::Instant::now();
        if now.duration_since(last_progress_emit).as_millis() >= 100 || uploaded_bytes == file_size
        {
            let current_percentage = if file_size > 0 {
                (uploaded_bytes as f64 / file_size as f64) * 100.0 * 0.5 // Reading is 50%
            } else {
                50.0
            };

            let actual_total_uploaded = base_total_uploaded + (uploaded_bytes / 2); // Account for read phase
            let overall_percentage = if total_bytes > 0 {
                (actual_total_uploaded as f64 / total_bytes as f64) * 100.0
            } else {
                0.0
            };

            let elapsed_secs = start_time.elapsed().as_secs_f64();
            let bytes_per_second = if elapsed_secs > 0.0 {
                actual_total_uploaded as f64 / elapsed_secs
            } else {
                0.0
            };

            let progress = FolderUploadProgress {
                folder_upload_id: folder_upload_id.to_string(),
                current_index,
                total_files,
                current_object_key: object_key.to_string(),
                current_file_name: file_name.clone(),
                current_uploaded_bytes: uploaded_bytes,
                current_total_bytes: file_size,
                current_percentage,
                total_uploaded_bytes: actual_total_uploaded,
                total_bytes,
                overall_percentage,
                speed: format_speed(bytes_per_second),
                eta: calculate_eta(total_bytes, actual_total_uploaded, bytes_per_second),
                status: "uploading".to_string(),
                error_message: None,
                failed_files: failed_files.to_vec(),
                skipped_files: skipped_files.to_vec(),
            };
            let _ = app_handle.emit("folder-upload-progress", &progress);
            last_progress_emit = now;
        }
    }

    // Check for cancellation before S3 upload
    if *cancel_token.borrow() {
        return Err(AppError::UploadFailed(
            object_key.to_string(),
            "Upload cancelled by user".to_string(),
        ));
    }

    // Emit progress at ~50% (file read complete, now uploading)
    let actual_total_uploaded = base_total_uploaded + (file_size / 2);
    let elapsed_secs = start_time.elapsed().as_secs_f64();
    let bytes_per_second = if elapsed_secs > 0.0 {
        actual_total_uploaded as f64 / elapsed_secs
    } else {
        0.0
    };

    let uploading_progress = FolderUploadProgress {
        folder_upload_id: folder_upload_id.to_string(),
        current_index,
        total_files,
        current_object_key: object_key.to_string(),
        current_file_name: file_name.clone(),
        current_uploaded_bytes: file_size,
        current_total_bytes: file_size,
        current_percentage: 50.0,
        total_uploaded_bytes: actual_total_uploaded,
        total_bytes,
        overall_percentage: (actual_total_uploaded as f64 / total_bytes as f64) * 100.0,
        speed: format_speed(bytes_per_second),
        eta: calculate_eta(total_bytes, actual_total_uploaded, bytes_per_second),
        status: "uploading".to_string(),
        error_message: None,
        failed_files: failed_files.to_vec(),
        skipped_files: skipped_files.to_vec(),
    };
    let _ = app_handle.emit("folder-upload-progress", &uploading_progress);

    // Create ByteStream from buffer
    let body = ByteStream::from(buffer);

    // Upload to S3 using PutObject
    client
        .put_object()
        .bucket(bucket_name)
        .key(object_key)
        .body(body)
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

    // Emit completion for this file
    let final_total_uploaded = base_total_uploaded + file_size;
    let final_elapsed = start_time.elapsed().as_secs_f64();
    let final_speed = if final_elapsed > 0.0 {
        final_total_uploaded as f64 / final_elapsed
    } else {
        0.0
    };

    let completion_progress = FolderUploadProgress {
        folder_upload_id: folder_upload_id.to_string(),
        current_index,
        total_files,
        current_object_key: object_key.to_string(),
        current_file_name: file_name.clone(),
        current_uploaded_bytes: file_size,
        current_total_bytes: file_size,
        current_percentage: 100.0,
        total_uploaded_bytes: final_total_uploaded,
        total_bytes,
        overall_percentage: (final_total_uploaded as f64 / total_bytes as f64) * 100.0,
        speed: format_speed(final_speed),
        eta: calculate_eta(total_bytes, final_total_uploaded, final_speed),
        status: "uploading".to_string(),
        error_message: None,
        failed_files: failed_files.to_vec(),
        skipped_files: skipped_files.to_vec(),
    };
    let _ = app_handle.emit("folder-upload-progress", &completion_progress);

    Ok(())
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
        assert_eq!(extract_filename("/path/to/file.txt"), "file.txt");
        assert_eq!(extract_filename("/folder/subfolder/file.txt"), "file.txt");
        // Windows-style paths are handled correctly on Windows
        // On Unix, the backslash is treated as part of the filename
        #[cfg(windows)]
        assert_eq!(extract_filename("C:\\Users\\file.txt"), "file.txt");
    }

    #[test]
    fn test_multipart_threshold_is_100mb() {
        // 100 MB = 100 * 1024 * 1024 bytes
        assert_eq!(MULTIPART_THRESHOLD, 104_857_600);
    }

    #[test]
    fn test_multipart_part_size_is_10mb() {
        // 10 MB = 10 * 1024 * 1024 bytes
        assert_eq!(MULTIPART_PART_SIZE, 10_485_760);
    }

    #[test]
    fn test_max_concurrent_uploads() {
        // Should have a reasonable number of concurrent uploads
        assert_eq!(MAX_CONCURRENT_UPLOADS, 4);
    }

    #[test]
    fn test_num_parts_calculation() {
        // Test that num_parts is calculated correctly for various file sizes
        // 100 MB file should use 10 parts (10 MB each)
        let file_size_100mb = 100 * 1024 * 1024;
        let num_parts = ((file_size_100mb + MULTIPART_PART_SIZE - 1) / MULTIPART_PART_SIZE) as i32;
        assert_eq!(num_parts, 10);

        // 101 MB file should use 11 parts
        let file_size_101mb = 101 * 1024 * 1024;
        let num_parts = ((file_size_101mb + MULTIPART_PART_SIZE - 1) / MULTIPART_PART_SIZE) as i32;
        assert_eq!(num_parts, 11);

        // 1 GB file should use 103 parts (1024 / 10 = 102.4 -> 103)
        let file_size_1gb = 1024 * 1024 * 1024;
        let num_parts = ((file_size_1gb + MULTIPART_PART_SIZE - 1) / MULTIPART_PART_SIZE) as i32;
        assert_eq!(num_parts, 103);
    }

    #[test]
    fn test_file_size_below_threshold_uses_simple_upload() {
        // Files <= 100 MB should use simple upload
        let small_file = 50 * 1024 * 1024; // 50 MB
        assert!(small_file <= MULTIPART_THRESHOLD);

        let exactly_100mb = 100 * 1024 * 1024; // 100 MB
        assert!(exactly_100mb <= MULTIPART_THRESHOLD);
    }

    #[test]
    fn test_file_size_above_threshold_uses_multipart() {
        // Files > 100 MB should use multipart upload
        let large_file = 101 * 1024 * 1024; // 101 MB
        assert!(large_file > MULTIPART_THRESHOLD);

        let very_large = 500 * 1024 * 1024; // 500 MB
        assert!(very_large > MULTIPART_THRESHOLD);
    }
}
