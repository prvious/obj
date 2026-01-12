/// Storage operations - persist connections to encrypted local storage
use crate::errors::{AppError, ErrorResponse};
use crate::models::{CreateConnectionInput, S3ConnectionConfig, S3ConnectionSanitized};
use crate::storage::StorageInfo;
use crate::AppState;

/// Save a connection to persistent local storage (encrypted)
#[tauri::command]
pub fn save_connection_to_storage(
    state: tauri::State<'_, AppState>,
    config: S3ConnectionConfig,
) -> Result<(), ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    storage
        .save_connection(&config)
        .map_err(|e| e.to_response())
}

/// Load a connection from persistent local storage (decrypted)
#[tauri::command]
pub fn load_connection_from_storage(
    state: tauri::State<'_, AppState>,
    id: String,
) -> Result<S3ConnectionSanitized, ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    let config = storage.load_connection(&id).map_err(|e| e.to_response())?;
    let sanitized = config.to_sanitized();

    let mut connections = state.connections.lock().unwrap();
    connections.insert(config.id.clone(), config);

    Ok(sanitized)
}

/// Load a connection with full credentials for editing
#[tauri::command]
pub fn load_connection_with_credentials(
    state: tauri::State<'_, AppState>,
    id: String,
) -> Result<S3ConnectionConfig, ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    let config = storage.load_connection(&id).map_err(|e| e.to_response())?;

    // Also ensure it's in memory
    let mut connections = state.connections.lock().unwrap();
    connections.insert(config.id.clone(), config.clone());

    Ok(config)
}

/// Delete a connection from persistent local storage
#[tauri::command]
pub fn delete_connection_from_storage(
    state: tauri::State<'_, AppState>,
    id: String,
) -> Result<(), ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    storage
        .delete_connection(&id)
        .map_err(|e| e.to_response())?;

    let mut connections = state.connections.lock().unwrap();
    connections.remove(&id);

    Ok(())
}

/// List all connections from persistent local storage
#[tauri::command]
pub fn list_connections_from_storage(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<S3ConnectionSanitized>, ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    storage.list_connections().map_err(|e| e.to_response())
}

/// Update an existing connection in persistent local storage
#[tauri::command]
pub fn update_connection_in_storage(
    state: tauri::State<'_, AppState>,
    config: S3ConnectionConfig,
) -> Result<(), ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    storage
        .update_connection(&config)
        .map_err(|e| e.to_response())?;

    let mut connections = state.connections.lock().unwrap();
    connections.insert(config.id.clone(), config);

    Ok(())
}

/// Get storage information (path and connection count)
#[tauri::command]
pub fn get_storage_info(state: tauri::State<'_, AppState>) -> Result<StorageInfo, ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    let connections = storage.list_connections().map_err(|e| e.to_response())?;

    Ok(StorageInfo {
        storage_path: storage.get_storage_path().to_string_lossy().to_string(),
        connection_count: connections.len(),
    })
}

/// Create a connection and save it to persistent storage
#[tauri::command]
pub fn create_and_save_connection(
    state: tauri::State<'_, AppState>,
    input: CreateConnectionInput,
) -> Result<S3ConnectionSanitized, ErrorResponse> {
    if input.name.trim().is_empty() {
        return Err(AppError::ValidationNameRequired.to_response());
    }
    if input.endpoint.trim().is_empty() {
        return Err(AppError::ValidationEndpointRequired.to_response());
    }
    if input.region.trim().is_empty() {
        return Err(AppError::ValidationRegionRequired.to_response());
    }
    if input.access_key.trim().is_empty() {
        return Err(AppError::ValidationAccessKeyRequired.to_response());
    }
    if input.secret_key.trim().is_empty() {
        return Err(AppError::ValidationSecretKeyRequired.to_response());
    }

    let config = input.into_config();
    let sanitized = config.to_sanitized();

    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;
    storage
        .save_connection(&config)
        .map_err(|e| e.to_response())?;

    let mut connections = state.connections.lock().unwrap();
    connections.insert(config.id.clone(), config);

    Ok(sanitized)
}

/// Load all connections from storage into memory cache
#[tauri::command]
pub fn load_all_connections_to_memory(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<S3ConnectionSanitized>, ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    let sanitized_connections = storage.list_connections().map_err(|e| e.to_response())?;

    let mut connections = state.connections.lock().unwrap();
    for sanitized in &sanitized_connections {
        if let Ok(config) = storage.load_connection(&sanitized.id) {
            connections.insert(config.id.clone(), config);
        }
    }

    Ok(sanitized_connections)
}
