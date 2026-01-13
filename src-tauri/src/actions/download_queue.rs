//! Download Queue Actions - Tauri commands for managing the download queue
//!
//! This module provides commands for queue management operations including
//! adding downloads, pausing, resuming, canceling, and configuring the queue.

use std::sync::Arc;
use tokio::sync::RwLock;

use crate::errors::{AppError, ErrorResponse};
use crate::s3::{
    self, AddToQueueInput, AddToQueueResponse, DownloadQueueManager, QueueItemInput, QueueSettings,
    QueueStateUpdate, SetPriorityInput,
};
use crate::AppState;

// Global download queue manager
lazy_static::lazy_static! {
    static ref DOWNLOAD_QUEUE: Arc<RwLock<Option<Arc<DownloadQueueManager>>>> =
        Arc::new(RwLock::new(None));
}

/// Initialize the download queue manager (called during app setup)
pub async fn init_download_queue() -> Arc<DownloadQueueManager> {
    let mut queue_guard = DOWNLOAD_QUEUE.write().await;
    if queue_guard.is_none() {
        let (manager, mut process_rx) = DownloadQueueManager::new();
        let manager = Arc::new(manager);
        *queue_guard = Some(manager.clone());

        // Spawn queue processor task
        let _queue_ref = manager.clone();
        tokio::spawn(async move {
            // Process queue items as they're added
            while process_rx.recv().await.is_some() {
                // This is a signal to check for pending downloads
                // The actual processing happens in the download commands
            }
        });

        manager
    } else {
        queue_guard.as_ref().unwrap().clone()
    }
}

/// Get the queue manager, initializing if needed
async fn get_queue_manager() -> Arc<DownloadQueueManager> {
    let queue_guard = DOWNLOAD_QUEUE.read().await;
    if let Some(manager) = queue_guard.as_ref() {
        return manager.clone();
    }
    drop(queue_guard);
    init_download_queue().await
}

/// Add objects to the download queue
#[tauri::command]
pub async fn add_to_download_queue<R: tauri::Runtime>(
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle<R>,
    input: AddToQueueInput,
) -> Result<AddToQueueResponse, ErrorResponse> {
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

    // Get queue manager
    let queue = get_queue_manager().await;

    // Add items to queue
    let response = queue
        .add_to_queue(input, &client)
        .await
        .map_err(|e| e.to_response())?;

    // Emit initial state update
    queue.emit_state_update(&app_handle).await;

    // Start processing downloads
    let queue_clone = queue.clone();
    let client_clone = client.clone();
    let app_handle_clone = app_handle.clone();

    tokio::spawn(async move {
        process_queue_downloads(queue_clone, client_clone, app_handle_clone).await;
    });

    Ok(response)
}

/// Process pending downloads in the queue
async fn process_queue_downloads<R: tauri::Runtime>(
    queue: Arc<DownloadQueueManager>,
    client: aws_sdk_s3::Client,
    app_handle: tauri::AppHandle<R>,
) {
    loop {
        // Get next download to process
        let next = queue.get_next_download().await;
        let Some(item) = next else {
            break; // No more pending downloads
        };

        // Process this download
        let result = queue.process_download(&item.id, &client, &app_handle).await;

        if let Err(e) = result {
            log::error!("Download {} failed: {}", item.id, e);
        }

        // Small delay between downloads
        tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;
    }
}

/// Get current queue state
#[tauri::command]
pub async fn get_download_queue_state<R: tauri::Runtime>(
    _app_handle: tauri::AppHandle<R>,
) -> Result<QueueStateUpdate, ErrorResponse> {
    let queue = get_queue_manager().await;
    let state = queue.get_queue_state().await;
    Ok(state)
}

/// Pause a specific download
#[tauri::command]
pub async fn pause_queue_download<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
    input: QueueItemInput,
) -> Result<(), ErrorResponse> {
    let queue = get_queue_manager().await;
    queue
        .pause_download(&input.download_id)
        .await
        .map_err(|e| e.to_response())?;
    queue.emit_state_update(&app_handle).await;
    Ok(())
}

/// Resume a paused download
#[tauri::command]
pub async fn resume_queue_download<R: tauri::Runtime>(
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle<R>,
    input: QueueItemInput,
) -> Result<(), ErrorResponse> {
    let queue = get_queue_manager().await;

    // Get the download item to find its connection
    let items = queue.get_queue_items().await;
    let item = items.iter().find(|i| i.id == input.download_id);

    let connection_id = match item {
        Some(i) => i.connection_id.clone(),
        None => {
            return Err(AppError::InternalError(format!(
                "Download {} not found",
                input.download_id
            ))
            .to_response())
        }
    };

    // Get connection
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!("Connection '{}' not found", connection_id)).to_response()
    })?;

    // Resume the download
    queue
        .resume_download(&input.download_id)
        .await
        .map_err(|e| e.to_response())?;

    queue.emit_state_update(&app_handle).await;

    // Create S3 client and start processing
    let client = s3::create_s3_client(&connection).await;
    let queue_clone = queue.clone();
    let app_handle_clone = app_handle.clone();

    tokio::spawn(async move {
        process_queue_downloads(queue_clone, client, app_handle_clone).await;
    });

    Ok(())
}

/// Cancel a specific download
#[tauri::command]
pub async fn cancel_queue_download<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
    input: QueueItemInput,
) -> Result<(), ErrorResponse> {
    let queue = get_queue_manager().await;
    queue
        .cancel_download(&input.download_id)
        .await
        .map_err(|e| e.to_response())?;
    queue.emit_state_update(&app_handle).await;
    Ok(())
}

/// Retry a failed download
#[tauri::command]
pub async fn retry_queue_download<R: tauri::Runtime>(
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle<R>,
    input: QueueItemInput,
) -> Result<(), ErrorResponse> {
    let queue = get_queue_manager().await;

    // Get the download item to find its connection
    let items = queue.get_queue_items().await;
    let item = items.iter().find(|i| i.id == input.download_id);

    let connection_id = match item {
        Some(i) => i.connection_id.clone(),
        None => {
            return Err(AppError::InternalError(format!(
                "Download {} not found",
                input.download_id
            ))
            .to_response())
        }
    };

    // Get connection
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!("Connection '{}' not found", connection_id)).to_response()
    })?;

    // Retry the download
    queue
        .retry_download(&input.download_id)
        .await
        .map_err(|e| e.to_response())?;

    queue.emit_state_update(&app_handle).await;

    // Create S3 client and start processing
    let client = s3::create_s3_client(&connection).await;
    let queue_clone = queue.clone();
    let app_handle_clone = app_handle.clone();

    tokio::spawn(async move {
        process_queue_downloads(queue_clone, client, app_handle_clone).await;
    });

    Ok(())
}

/// Remove a download from the queue
#[tauri::command]
pub async fn remove_queue_download<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
    input: QueueItemInput,
) -> Result<(), ErrorResponse> {
    let queue = get_queue_manager().await;
    queue
        .remove_download(&input.download_id)
        .await
        .map_err(|e| e.to_response())?;
    queue.emit_state_update(&app_handle).await;
    Ok(())
}

/// Set download priority
#[tauri::command]
pub async fn set_queue_download_priority<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
    input: SetPriorityInput,
) -> Result<(), ErrorResponse> {
    let queue = get_queue_manager().await;
    queue
        .set_priority(&input.download_id, input.priority)
        .await
        .map_err(|e| e.to_response())?;
    queue.emit_state_update(&app_handle).await;
    Ok(())
}

/// Pause all downloads
#[tauri::command]
pub async fn pause_all_downloads<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
) -> Result<(), ErrorResponse> {
    let queue = get_queue_manager().await;
    queue.pause_all().await;
    queue.emit_state_update(&app_handle).await;
    Ok(())
}

/// Resume all downloads
#[tauri::command]
pub async fn resume_all_downloads<R: tauri::Runtime>(
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle<R>,
) -> Result<(), ErrorResponse> {
    let queue = get_queue_manager().await;
    queue.resume_all().await;
    queue.emit_state_update(&app_handle).await;

    // Get a connection to start processing - use the first queued item's connection
    let items = queue.get_queue_items().await;
    let queued_item = items.iter().find(|i| {
        matches!(
            i.status,
            s3::DownloadStatus::Queued | s3::DownloadStatus::Retrying
        )
    });

    if let Some(item) = queued_item {
        let connection = {
            let connections = state.connections.lock().unwrap();
            connections.get(&item.connection_id).cloned()
        };

        if let Some(conn) = connection {
            let client = s3::create_s3_client(&conn).await;
            let queue_clone = queue.clone();
            let app_handle_clone = app_handle.clone();

            tokio::spawn(async move {
                process_queue_downloads(queue_clone, client, app_handle_clone).await;
            });
        }
    }

    Ok(())
}

/// Cancel all downloads
#[tauri::command]
pub async fn cancel_all_downloads<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
) -> Result<(), ErrorResponse> {
    let queue = get_queue_manager().await;
    queue.cancel_all().await;
    queue.emit_state_update(&app_handle).await;
    Ok(())
}

/// Clear completed downloads from queue
#[tauri::command]
pub async fn clear_completed_downloads<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
) -> Result<(), ErrorResponse> {
    let queue = get_queue_manager().await;
    queue.clear_completed().await;
    queue.emit_state_update(&app_handle).await;
    Ok(())
}

/// Clear failed downloads from queue
#[tauri::command]
pub async fn clear_failed_downloads<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
) -> Result<(), ErrorResponse> {
    let queue = get_queue_manager().await;
    queue.clear_failed().await;
    queue.emit_state_update(&app_handle).await;
    Ok(())
}

/// Get queue settings
#[tauri::command]
pub async fn get_download_queue_settings() -> Result<QueueSettings, ErrorResponse> {
    let queue = get_queue_manager().await;
    Ok(queue.get_settings().await)
}

/// Update queue settings
#[tauri::command]
pub async fn update_download_queue_settings<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
    settings: QueueSettings,
) -> Result<(), ErrorResponse> {
    let queue = get_queue_manager().await;
    queue.update_settings(settings).await;
    queue.emit_state_update(&app_handle).await;
    Ok(())
}
