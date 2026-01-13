//! Download actions - Tauri commands for downloading S3 objects
//!
//! This module provides commands for downloading objects from S3 buckets
//! with real-time progress tracking via Tauri events.

use std::collections::HashMap;
use std::sync::Arc;
use tauri::Emitter;
use tokio::sync::{watch, Mutex};

use crate::errors::{AppError, ErrorResponse};
use crate::s3::{
    self, BulkDownloadProgress, CancelBulkDownloadInput, CancelBulkDownloadResponse,
    CancelDownloadInput, CancelDownloadResponse, CancelFolderDownloadInput,
    CancelFolderDownloadResponse, DownloadFolderInput, DownloadFolderResponse, DownloadObjectInput,
    DownloadObjectResponse, DownloadObjectsBulkInput, DownloadObjectsBulkResponse,
    DownloadProgress, ScanFolderResponse,
};
use crate::AppState;

/// Global state for tracking active downloads and their cancellation tokens
lazy_static::lazy_static! {
    static ref ACTIVE_DOWNLOADS: Arc<Mutex<HashMap<String, watch::Sender<bool>>>> =
        Arc::new(Mutex::new(HashMap::new()));
    static ref ACTIVE_BULK_DOWNLOADS: Arc<Mutex<HashMap<String, watch::Sender<bool>>>> =
        Arc::new(Mutex::new(HashMap::new()));
}

/// Start downloading an object from S3 with progress tracking
///
/// This command:
/// 1. Creates a unique download ID for tracking
/// 2. Sets up a cancellation token
/// 3. Starts the download with progress events
/// 4. Returns the download info for tracking
#[tauri::command]
pub async fn download_object<R: tauri::Runtime>(
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle<R>,
    input: DownloadObjectInput,
) -> Result<DownloadObjectResponse, ErrorResponse> {
    // Get connection from state
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&input.connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            input.connection_id
        ))
        .to_response()
    })?;

    // Generate unique download ID
    let download_id = uuid::Uuid::new_v4().to_string();

    // Create cancellation token
    let (cancel_tx, cancel_rx) = watch::channel(false);

    // Store the cancellation sender
    {
        let mut downloads = ACTIVE_DOWNLOADS.lock().await;
        downloads.insert(download_id.clone(), cancel_tx);
    }

    // Create S3 client
    let client = s3::create_s3_client(&connection).await;

    // Perform the download
    let result = s3::download_object(&client, &input, &download_id, &app_handle, cancel_rx).await;

    // Clean up the cancellation token
    {
        let mut downloads = ACTIVE_DOWNLOADS.lock().await;
        downloads.remove(&download_id);
    }

    result.map_err(|e| {
        // Emit error progress event
        let error_progress = DownloadProgress {
            download_id: download_id.clone(),
            file_name: input
                .object_key
                .split('/')
                .last()
                .unwrap_or(&input.object_key)
                .to_string(),
            object_key: input.object_key.clone(),
            downloaded_bytes: 0,
            total_bytes: 0,
            percentage: 0.0,
            speed: "0 B/s".to_string(),
            eta: "-".to_string(),
            status: "error".to_string(),
            error_message: Some(e.to_string()),
            saved_path: None,
        };
        let _ = app_handle.emit("download-progress", &error_progress);
        e.to_response()
    })
}

/// Cancel an active download
///
/// This command signals a download to stop by setting its cancellation token.
/// The download will clean up partial files and emit a cancellation event.
#[tauri::command]
pub async fn cancel_download(
    input: CancelDownloadInput,
) -> Result<CancelDownloadResponse, ErrorResponse> {
    let mut downloads = ACTIVE_DOWNLOADS.lock().await;

    if let Some(cancel_tx) = downloads.get(&input.download_id) {
        // Signal cancellation
        let _ = cancel_tx.send(true);

        // Remove from active downloads
        downloads.remove(&input.download_id);

        Ok(CancelDownloadResponse {
            download_id: input.download_id,
            success: true,
        })
    } else {
        // Download not found - might already be completed or cancelled
        Ok(CancelDownloadResponse {
            download_id: input.download_id,
            success: false,
        })
    }
}

/// Get list of active download IDs
///
/// This is useful for UI to check which downloads are in progress.
#[tauri::command]
pub async fn get_active_downloads() -> Result<Vec<String>, ErrorResponse> {
    let downloads = ACTIVE_DOWNLOADS.lock().await;
    Ok(downloads.keys().cloned().collect())
}

/// Start downloading multiple objects from S3 with progress tracking
///
/// This command:
/// 1. Creates a unique bulk download ID for tracking
/// 2. Sets up a cancellation token
/// 3. Downloads all files with progress events
/// 4. Creates folder structure matching S3 key prefixes
/// 5. Handles naming conflicts based on configured strategy
#[tauri::command]
pub async fn download_objects_bulk<R: tauri::Runtime>(
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle<R>,
    input: DownloadObjectsBulkInput,
) -> Result<DownloadObjectsBulkResponse, ErrorResponse> {
    // Get connection from state
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&input.connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            input.connection_id
        ))
        .to_response()
    })?;

    // Generate unique bulk download ID
    let bulk_download_id = uuid::Uuid::new_v4().to_string();

    // Create cancellation token
    let (cancel_tx, cancel_rx) = watch::channel(false);

    // Store the cancellation sender
    {
        let mut downloads = ACTIVE_BULK_DOWNLOADS.lock().await;
        downloads.insert(bulk_download_id.clone(), cancel_tx);
    }

    // Create S3 client
    let client = s3::create_s3_client(&connection).await;

    // Perform the bulk download
    let result =
        s3::download_objects_bulk(&client, &input, &bulk_download_id, &app_handle, cancel_rx).await;

    // Clean up the cancellation token
    {
        let mut downloads = ACTIVE_BULK_DOWNLOADS.lock().await;
        downloads.remove(&bulk_download_id);
    }

    result.map_err(|e| {
        // Emit error progress event
        let error_progress = BulkDownloadProgress {
            bulk_download_id: bulk_download_id.clone(),
            current_index: 0,
            total_files: input.object_keys.len(),
            current_object_key: String::new(),
            current_file_name: String::new(),
            current_downloaded_bytes: 0,
            current_total_bytes: 0,
            current_percentage: 0.0,
            total_downloaded_bytes: 0,
            total_bytes: 0,
            overall_percentage: 0.0,
            speed: "0 B/s".to_string(),
            eta: "-".to_string(),
            status: "error".to_string(),
            error_message: Some(e.to_string()),
            failed_files: Vec::new(),
            skipped_files: Vec::new(),
            saved_path: None,
        };
        let _ = app_handle.emit("bulk-download-progress", &error_progress);
        e.to_response()
    })
}

/// Cancel an active bulk download
///
/// This command signals a bulk download to stop by setting its cancellation token.
/// Files that are currently downloading will be cleaned up.
#[tauri::command]
pub async fn cancel_bulk_download(
    input: CancelBulkDownloadInput,
) -> Result<CancelBulkDownloadResponse, ErrorResponse> {
    let mut downloads = ACTIVE_BULK_DOWNLOADS.lock().await;

    if let Some(cancel_tx) = downloads.get(&input.bulk_download_id) {
        // Signal cancellation
        let _ = cancel_tx.send(true);

        // Remove from active downloads
        downloads.remove(&input.bulk_download_id);

        Ok(CancelBulkDownloadResponse {
            bulk_download_id: input.bulk_download_id,
            success: true,
        })
    } else {
        // Download not found - might already be completed or cancelled
        Ok(CancelBulkDownloadResponse {
            bulk_download_id: input.bulk_download_id,
            success: false,
        })
    }
}

/// Get list of active bulk download IDs
///
/// This is useful for UI to check which bulk downloads are in progress.
#[tauri::command]
pub async fn get_active_bulk_downloads() -> Result<Vec<String>, ErrorResponse> {
    let downloads = ACTIVE_BULK_DOWNLOADS.lock().await;
    Ok(downloads.keys().cloned().collect())
}

// ============================================================================
// Folder Download Commands
// ============================================================================

/// Input for scanning a folder before download
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanFolderInput {
    /// The bucket name containing the folder
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The folder prefix (must end with /, e.g., "documents/reports/")
    pub folder_prefix: String,
}

/// Scan a folder to get file count and total size before downloading
///
/// This command:
/// 1. Lists all objects recursively under the folder prefix
/// 2. Returns total count, size, and list of file keys
/// 3. Does not start any download
#[tauri::command]
pub async fn scan_folder(
    state: tauri::State<'_, AppState>,
    input: ScanFolderInput,
) -> Result<ScanFolderResponse, ErrorResponse> {
    // Get connection from state
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&input.connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            input.connection_id
        ))
        .to_response()
    })?;

    // Create S3 client
    let client = s3::create_s3_client(&connection).await;

    // Scan the folder
    s3::scan_folder(&client, &input.bucket_name, &input.folder_prefix)
        .await
        .map_err(|e| e.to_response())
}

/// Start downloading an entire folder from S3 with progress tracking
///
/// This command:
/// 1. Lists all objects recursively under the folder prefix
/// 2. Creates a unique folder download ID for tracking
/// 3. Sets up a cancellation token
/// 4. Downloads all files with progress events
/// 5. Creates folder structure based on download mode (hierarchical or flat)
/// 6. Returns the download info for tracking
///
/// Progress is reported via the existing "bulk-download-progress" event.
#[tauri::command]
pub async fn download_folder<R: tauri::Runtime>(
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle<R>,
    input: DownloadFolderInput,
) -> Result<DownloadFolderResponse, ErrorResponse> {
    // Get connection from state
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&input.connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            input.connection_id
        ))
        .to_response()
    })?;

    // Generate unique folder download ID (uses same format as bulk download)
    let folder_download_id = uuid::Uuid::new_v4().to_string();

    // Create cancellation token
    let (cancel_tx, cancel_rx) = watch::channel(false);

    // Store the cancellation sender (reuse bulk downloads map)
    {
        let mut downloads = ACTIVE_BULK_DOWNLOADS.lock().await;
        downloads.insert(folder_download_id.clone(), cancel_tx);
    }

    // Create S3 client
    let client = s3::create_s3_client(&connection).await;

    // Perform the folder download
    let result =
        s3::download_folder(&client, &input, &folder_download_id, &app_handle, cancel_rx).await;

    // Clean up the cancellation token
    {
        let mut downloads = ACTIVE_BULK_DOWNLOADS.lock().await;
        downloads.remove(&folder_download_id);
    }

    result.map_err(|e| {
        // Emit error progress event
        let error_progress = BulkDownloadProgress {
            bulk_download_id: folder_download_id.clone(),
            current_index: 0,
            total_files: 0,
            current_object_key: String::new(),
            current_file_name: String::new(),
            current_downloaded_bytes: 0,
            current_total_bytes: 0,
            current_percentage: 0.0,
            total_downloaded_bytes: 0,
            total_bytes: 0,
            overall_percentage: 0.0,
            speed: "0 B/s".to_string(),
            eta: "-".to_string(),
            status: "error".to_string(),
            error_message: Some(e.to_string()),
            failed_files: Vec::new(),
            skipped_files: Vec::new(),
            saved_path: None,
        };
        let _ = app_handle.emit("bulk-download-progress", &error_progress);
        e.to_response()
    })
}

/// Cancel an active folder download
///
/// This command signals a folder download to stop by setting its cancellation token.
/// Files that are currently downloading will be cleaned up.
#[tauri::command]
pub async fn cancel_folder_download(
    input: CancelFolderDownloadInput,
) -> Result<CancelFolderDownloadResponse, ErrorResponse> {
    // Folder downloads use the same map as bulk downloads
    let mut downloads = ACTIVE_BULK_DOWNLOADS.lock().await;

    if let Some(cancel_tx) = downloads.get(&input.folder_download_id) {
        // Signal cancellation
        let _ = cancel_tx.send(true);

        // Remove from active downloads
        downloads.remove(&input.folder_download_id);

        Ok(CancelFolderDownloadResponse {
            folder_download_id: input.folder_download_id,
            success: true,
        })
    } else {
        // Download not found - might already be completed or cancelled
        Ok(CancelFolderDownloadResponse {
            folder_download_id: input.folder_download_id,
            success: false,
        })
    }
}
