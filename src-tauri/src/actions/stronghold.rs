/// Stronghold operations - secure credential storage with IOTA Stronghold
use crate::errors::{AppError, ErrorResponse};
use crate::models::{S3ConnectionConfig, S3ConnectionSanitized};
use crate::storage::stronghold::{StrongholdInfo, StrongholdService, VaultInitStatus};
use crate::AppState;

/// Get Stronghold vault information (path and status)
#[tauri::command]
pub fn get_stronghold_info(
    state: tauri::State<'_, AppState>,
) -> Result<StrongholdInfo, ErrorResponse> {
    let stronghold_guard = state.get_stronghold().map_err(|e| e.to_response())?;
    let stronghold = stronghold_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Stronghold service not initialized".to_string()).to_response()
    })?;

    Ok(stronghold.get_info())
}

/// Get the Stronghold vault path
#[tauri::command]
pub fn get_stronghold_vault_path(
    state: tauri::State<'_, AppState>,
) -> Result<String, ErrorResponse> {
    let stronghold_guard = state.get_stronghold().map_err(|e| e.to_response())?;
    let stronghold = stronghold_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Stronghold service not initialized".to_string()).to_response()
    })?;

    Ok(stronghold.get_vault_path_string())
}

/// Generate a record path for a connection ID
#[tauri::command]
pub fn get_stronghold_record_path(connection_id: String) -> String {
    StrongholdService::connection_record_path(&connection_id)
}

/// Serialize a connection configuration to bytes for Stronghold storage
#[tauri::command]
pub fn serialize_connection_for_stronghold(
    config: S3ConnectionConfig,
) -> Result<Vec<u8>, ErrorResponse> {
    StrongholdService::serialize_connection(&config).map_err(|e| e.to_response())
}

/// Deserialize a connection configuration from Stronghold bytes
#[tauri::command]
pub fn deserialize_connection_from_stronghold(
    data: Vec<u8>,
) -> Result<S3ConnectionConfig, ErrorResponse> {
    StrongholdService::deserialize_connection(&data).map_err(|e| e.to_response())
}

/// Load a connection into memory from deserialized data
#[tauri::command]
pub fn load_connection_to_memory(
    state: tauri::State<'_, AppState>,
    config: S3ConnectionConfig,
) -> Result<S3ConnectionSanitized, ErrorResponse> {
    let sanitized = config.to_sanitized();

    let mut connections = state.connections.lock().unwrap();
    connections.insert(config.id.clone(), config);

    Ok(sanitized)
}

/// Get the vault initialization status
#[tauri::command]
pub fn get_vault_init_status(
    state: tauri::State<'_, AppState>,
    password_stored: bool,
) -> Result<VaultInitStatus, ErrorResponse> {
    let stronghold_guard = state.get_stronghold().map_err(|e| e.to_response())?;
    let stronghold = stronghold_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Stronghold service not initialized".to_string()).to_response()
    })?;

    Ok(stronghold.get_vault_init_status(password_stored))
}
