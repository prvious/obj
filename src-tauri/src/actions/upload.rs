//! Upload actions - Tauri commands for uploading files to S3
//!
//! This module provides commands for uploading files to S3 buckets
//! with real-time progress tracking via Tauri events.

use std::collections::HashMap;
use std::sync::Arc;
use tauri::Emitter;
use tokio::sync::{watch, Mutex};

use crate::errors::{AppError, ErrorResponse};
use crate::s3::{
    self, BulkUploadProgress, CancelBulkUploadInput, CancelBulkUploadResponse, CancelUploadInput,
    CancelUploadResponse, UploadObjectInput, UploadObjectResponse, UploadObjectsBulkInput,
    UploadObjectsBulkResponse, UploadProgress,
};
use crate::AppState;

/// Global state for tracking active uploads and their cancellation tokens
lazy_static::lazy_static! {
    static ref ACTIVE_UPLOADS: Arc<Mutex<HashMap<String, watch::Sender<bool>>>> =
        Arc::new(Mutex::new(HashMap::new()));
    static ref ACTIVE_BULK_UPLOADS: Arc<Mutex<HashMap<String, watch::Sender<bool>>>> =
        Arc::new(Mutex::new(HashMap::new()));
}

/// Start uploading a file to S3 with progress tracking
///
/// This command:
/// 1. Creates a unique upload ID for tracking
/// 2. Sets up a cancellation token
/// 3. Starts the upload with progress events
/// 4. Returns the upload info for tracking
#[tauri::command]
pub async fn upload_object<R: tauri::Runtime>(
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle<R>,
    input: UploadObjectInput,
) -> Result<UploadObjectResponse, ErrorResponse> {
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

    // Generate unique upload ID
    let upload_id = uuid::Uuid::new_v4().to_string();

    // Create cancellation token
    let (cancel_tx, cancel_rx) = watch::channel(false);

    // Store the cancellation sender
    {
        let mut uploads = ACTIVE_UPLOADS.lock().await;
        uploads.insert(upload_id.clone(), cancel_tx);
    }

    // Create S3 client
    let client = s3::create_s3_client(&connection).await;

    // Perform the upload
    let result = s3::upload_object(&client, &input, &upload_id, &app_handle, cancel_rx).await;

    // Clean up the cancellation token
    {
        let mut uploads = ACTIVE_UPLOADS.lock().await;
        uploads.remove(&upload_id);
    }

    result.map_err(|e| {
        // Emit error progress event
        let file_name = std::path::Path::new(&input.file_path)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(&input.file_path)
            .to_string();

        let object_key = input
            .object_key
            .clone()
            .unwrap_or_else(|| file_name.clone());

        let error_progress = UploadProgress {
            upload_id: upload_id.clone(),
            file_name,
            object_key,
            uploaded_bytes: 0,
            total_bytes: 0,
            percentage: 0.0,
            speed: "0 B/s".to_string(),
            eta: "-".to_string(),
            status: "error".to_string(),
            error_message: Some(e.to_string()),
        };
        let _ = app_handle.emit("upload-progress", &error_progress);
        e.to_response()
    })
}

/// Cancel an active upload
///
/// This command signals an upload to stop by setting its cancellation token.
/// The upload will emit a cancellation event.
#[tauri::command]
pub async fn cancel_upload(
    input: CancelUploadInput,
) -> Result<CancelUploadResponse, ErrorResponse> {
    let mut uploads = ACTIVE_UPLOADS.lock().await;

    if let Some(cancel_tx) = uploads.get(&input.upload_id) {
        // Signal cancellation
        let _ = cancel_tx.send(true);

        // Remove from active uploads
        uploads.remove(&input.upload_id);

        Ok(CancelUploadResponse {
            upload_id: input.upload_id,
            success: true,
        })
    } else {
        // Upload not found - might already be completed or cancelled
        Ok(CancelUploadResponse {
            upload_id: input.upload_id,
            success: false,
        })
    }
}

/// Get list of active upload IDs
///
/// This is useful for UI to check which uploads are in progress.
#[tauri::command]
pub async fn get_active_uploads() -> Result<Vec<String>, ErrorResponse> {
    let uploads = ACTIVE_UPLOADS.lock().await;
    Ok(uploads.keys().cloned().collect())
}

// ============================================================================
// Bulk Upload Commands
// ============================================================================

/// Start uploading multiple files to S3 with progress tracking
///
/// This command:
/// 1. Creates a unique bulk upload ID for tracking
/// 2. Sets up a cancellation token
/// 3. Uploads all files with progress events
/// 4. Generates S3 keys from file paths
/// 5. Handles naming conflicts based on configured strategy
#[tauri::command]
pub async fn upload_objects_bulk<R: tauri::Runtime>(
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle<R>,
    input: UploadObjectsBulkInput,
) -> Result<UploadObjectsBulkResponse, ErrorResponse> {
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

    // Generate unique bulk upload ID
    let bulk_upload_id = uuid::Uuid::new_v4().to_string();

    // Create cancellation token
    let (cancel_tx, cancel_rx) = watch::channel(false);

    // Store the cancellation sender
    {
        let mut uploads = ACTIVE_BULK_UPLOADS.lock().await;
        uploads.insert(bulk_upload_id.clone(), cancel_tx);
    }

    // Create S3 client
    let client = s3::create_s3_client(&connection).await;

    // Perform the bulk upload
    let result =
        s3::upload_objects_bulk(&client, &input, &bulk_upload_id, &app_handle, cancel_rx).await;

    // Clean up the cancellation token
    {
        let mut uploads = ACTIVE_BULK_UPLOADS.lock().await;
        uploads.remove(&bulk_upload_id);
    }

    result.map_err(|e| {
        // Emit error progress event
        let error_progress = BulkUploadProgress {
            bulk_upload_id: bulk_upload_id.clone(),
            current_index: 0,
            total_files: input.files.len(),
            current_object_key: String::new(),
            current_file_name: String::new(),
            current_uploaded_bytes: 0,
            current_total_bytes: 0,
            current_percentage: 0.0,
            total_uploaded_bytes: 0,
            total_bytes: 0,
            overall_percentage: 0.0,
            speed: "0 B/s".to_string(),
            eta: "-".to_string(),
            status: "error".to_string(),
            error_message: Some(e.to_string()),
            failed_files: Vec::new(),
            skipped_files: Vec::new(),
        };
        let _ = app_handle.emit("bulk-upload-progress", &error_progress);
        e.to_response()
    })
}

/// Cancel an active bulk upload
///
/// This command signals a bulk upload to stop by setting its cancellation token.
/// Files that have already been uploaded will remain in S3.
#[tauri::command]
pub async fn cancel_bulk_upload(
    input: CancelBulkUploadInput,
) -> Result<CancelBulkUploadResponse, ErrorResponse> {
    let mut uploads = ACTIVE_BULK_UPLOADS.lock().await;

    if let Some(cancel_tx) = uploads.get(&input.bulk_upload_id) {
        // Signal cancellation
        let _ = cancel_tx.send(true);

        // Remove from active uploads
        uploads.remove(&input.bulk_upload_id);

        Ok(CancelBulkUploadResponse {
            bulk_upload_id: input.bulk_upload_id,
            success: true,
        })
    } else {
        // Upload not found - might already be completed or cancelled
        Ok(CancelBulkUploadResponse {
            bulk_upload_id: input.bulk_upload_id,
            success: false,
        })
    }
}

/// Get list of active bulk upload IDs
///
/// This is useful for UI to check which bulk uploads are in progress.
#[tauri::command]
pub async fn get_active_bulk_uploads() -> Result<Vec<String>, ErrorResponse> {
    let uploads = ACTIVE_BULK_UPLOADS.lock().await;
    Ok(uploads.keys().cloned().collect())
}

// ============================================================================
// Folder Upload Commands
// ============================================================================

/// Global state for tracking active folder uploads and their cancellation tokens
lazy_static::lazy_static! {
    static ref ACTIVE_FOLDER_UPLOADS: Arc<Mutex<HashMap<String, watch::Sender<bool>>>> =
        Arc::new(Mutex::new(HashMap::new()));
}

/// Scan a local folder to gather information for upload
///
/// This command:
/// 1. Recursively scans the folder for all files
/// 2. Calculates total size
/// 3. Identifies empty directories
/// 4. Returns file count and size information
#[tauri::command]
pub async fn scan_folder_for_upload(
    input: s3::ScanFolderForUploadInput,
) -> Result<s3::ScanFolderForUploadResponse, ErrorResponse> {
    s3::scan_folder_for_upload(&input).map_err(|e| e.to_response())
}

/// Start uploading a folder to S3 with progress tracking
///
/// This command:
/// 1. Creates a unique folder upload ID for tracking
/// 2. Sets up a cancellation token
/// 3. Recursively uploads all files with progress events
/// 4. Optionally creates placeholder objects for empty directories
/// 5. Handles naming conflicts based on configured strategy
#[tauri::command]
pub async fn upload_folder<R: tauri::Runtime>(
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle<R>,
    input: s3::UploadFolderInput,
) -> Result<s3::UploadFolderResponse, ErrorResponse> {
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

    // Generate unique folder upload ID
    let folder_upload_id = uuid::Uuid::new_v4().to_string();

    // Create cancellation token
    let (cancel_tx, cancel_rx) = watch::channel(false);

    // Store the cancellation sender
    {
        let mut uploads = ACTIVE_FOLDER_UPLOADS.lock().await;
        uploads.insert(folder_upload_id.clone(), cancel_tx);
    }

    // Create S3 client
    let client = s3::create_s3_client(&connection).await;

    // Perform the folder upload
    let result =
        s3::upload_folder(&client, &input, &folder_upload_id, &app_handle, cancel_rx).await;

    // Clean up the cancellation token
    {
        let mut uploads = ACTIVE_FOLDER_UPLOADS.lock().await;
        uploads.remove(&folder_upload_id);
    }

    result.map_err(|e| {
        // Emit error progress event
        let error_progress = s3::FolderUploadProgress {
            folder_upload_id: folder_upload_id.clone(),
            current_index: 0,
            total_files: 0,
            current_object_key: String::new(),
            current_file_name: String::new(),
            current_uploaded_bytes: 0,
            current_total_bytes: 0,
            current_percentage: 0.0,
            total_uploaded_bytes: 0,
            total_bytes: 0,
            overall_percentage: 0.0,
            speed: "0 B/s".to_string(),
            eta: "-".to_string(),
            status: "error".to_string(),
            error_message: Some(e.to_string()),
            failed_files: Vec::new(),
            skipped_files: Vec::new(),
        };
        let _ = app_handle.emit("folder-upload-progress", &error_progress);
        e.to_response()
    })
}

/// Cancel an active folder upload
///
/// This command signals a folder upload to stop by setting its cancellation token.
/// Files that have already been uploaded will remain in S3.
#[tauri::command]
pub async fn cancel_folder_upload(
    input: s3::CancelFolderUploadInput,
) -> Result<s3::CancelFolderUploadResponse, ErrorResponse> {
    let mut uploads = ACTIVE_FOLDER_UPLOADS.lock().await;

    if let Some(cancel_tx) = uploads.get(&input.folder_upload_id) {
        // Signal cancellation
        let _ = cancel_tx.send(true);

        // Remove from active uploads
        uploads.remove(&input.folder_upload_id);

        Ok(s3::CancelFolderUploadResponse {
            folder_upload_id: input.folder_upload_id,
            success: true,
        })
    } else {
        // Upload not found - might already be completed or cancelled
        Ok(s3::CancelFolderUploadResponse {
            folder_upload_id: input.folder_upload_id,
            success: false,
        })
    }
}

/// Get list of active folder upload IDs
///
/// This is useful for UI to check which folder uploads are in progress.
#[tauri::command]
pub async fn get_active_folder_uploads() -> Result<Vec<String>, ErrorResponse> {
    let uploads = ACTIVE_FOLDER_UPLOADS.lock().await;
    Ok(uploads.keys().cloned().collect())
}
