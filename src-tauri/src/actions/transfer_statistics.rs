//! Transfer Statistics Actions
//!
//! Tauri commands for managing transfer statistics including
//! aggregation, persistence, and real-time updates.

use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager, Runtime};
use tokio::sync::RwLock;

use crate::errors::{AppError, ErrorResponse};
use crate::models::transfer_statistics::{
    AggregateStatistics, PersistedStatistics, QueryTransferHistoryInput, StatisticsExport,
    StatisticsPeriod, TransferHistoryResponse, TransferRecord, TransferStatisticsManager,
    TransferStatisticsState,
};

/// Global transfer statistics manager state
pub struct TransferStatisticsAppState {
    pub manager: Arc<RwLock<TransferStatisticsManager>>,
}

impl Default for TransferStatisticsAppState {
    fn default() -> Self {
        Self {
            manager: Arc::new(RwLock::new(TransferStatisticsManager::new())),
        }
    }
}

/// Initialize transfer statistics (called on app startup)
#[tauri::command]
pub async fn init_transfer_statistics<R: Runtime>(
    app_handle: AppHandle<R>,
) -> Result<(), ErrorResponse> {
    let state = app_handle.state::<TransferStatisticsAppState>();

    // Try to load persisted statistics from storage
    if let Ok(persisted) = load_statistics_from_storage(&app_handle).await {
        let mut manager = state.manager.write().await;
        manager.load_persisted(persisted);
        log::info!("Loaded persisted transfer statistics");
    } else {
        log::info!("No persisted transfer statistics found, starting fresh");
    }

    // Emit initial state
    let manager = state.manager.read().await;
    let current_state = manager.get_state();
    let _ = app_handle.emit("transfer-statistics-update", &current_state);

    Ok(())
}

/// Get current transfer statistics state
#[tauri::command]
pub async fn get_transfer_statistics<R: Runtime>(
    app_handle: AppHandle<R>,
) -> Result<TransferStatisticsState, ErrorResponse> {
    let state = app_handle.state::<TransferStatisticsAppState>();
    let manager = state.manager.read().await;
    Ok(manager.get_state())
}

/// Get aggregate statistics for a specific period
#[tauri::command]
pub async fn get_statistics_for_period<R: Runtime>(
    app_handle: AppHandle<R>,
    period: StatisticsPeriod,
) -> Result<AggregateStatistics, ErrorResponse> {
    let state = app_handle.state::<TransferStatisticsAppState>();
    let manager = state.manager.read().await;
    Ok(manager.get_statistics_for_period(period))
}

/// Query transfer history
#[tauri::command]
pub async fn query_transfer_history<R: Runtime>(
    app_handle: AppHandle<R>,
    input: QueryTransferHistoryInput,
) -> Result<TransferHistoryResponse, ErrorResponse> {
    let state = app_handle.state::<TransferStatisticsAppState>();
    let manager = state.manager.read().await;
    Ok(manager.query_history(input))
}

/// Clear statistics for a period
#[tauri::command]
pub async fn clear_statistics<R: Runtime>(
    app_handle: AppHandle<R>,
    period: StatisticsPeriod,
) -> Result<(), ErrorResponse> {
    let state = app_handle.state::<TransferStatisticsAppState>();
    let mut manager = state.manager.write().await;
    manager.clear_statistics(period);

    // Save updated persisted stats
    let persisted = manager.get_persisted();
    drop(manager);

    if let Err(e) = save_statistics_to_storage(&app_handle, &persisted).await {
        log::warn!("Failed to save statistics after clear: {}", e);
    }

    // Emit updated state
    let manager = state.manager.read().await;
    let current_state = manager.get_state();
    let _ = app_handle.emit("transfer-statistics-update", &current_state);

    Ok(())
}

/// Export statistics
#[tauri::command]
pub async fn export_statistics<R: Runtime>(
    app_handle: AppHandle<R>,
    include_history: bool,
) -> Result<StatisticsExport, ErrorResponse> {
    let state = app_handle.state::<TransferStatisticsAppState>();
    let manager = state.manager.read().await;
    Ok(manager.export_statistics(include_history))
}

/// Reset session statistics
#[tauri::command]
pub async fn reset_session_statistics<R: Runtime>(
    app_handle: AppHandle<R>,
) -> Result<(), ErrorResponse> {
    let state = app_handle.state::<TransferStatisticsAppState>();
    let mut manager = state.manager.write().await;
    manager.reset_session();

    // Emit updated state
    let current_state = manager.get_state();
    let _ = app_handle.emit("transfer-statistics-update", &current_state);

    Ok(())
}

/// Record a completed transfer (called internally from upload/download modules)
pub async fn record_transfer<R: Runtime>(app_handle: &AppHandle<R>, record: TransferRecord) {
    if let Some(state) = app_handle.try_state::<TransferStatisticsAppState>() {
        let mut manager = state.manager.write().await;
        manager.record_transfer(record);

        // Save persisted statistics
        let persisted = manager.get_persisted();
        drop(manager);

        if let Err(e) = save_statistics_to_storage(app_handle, &persisted).await {
            log::warn!("Failed to save transfer statistics: {}", e);
        }

        // Emit updated state
        let manager = state.manager.read().await;
        let current_state = manager.get_state();
        let _ = app_handle.emit("transfer-statistics-update", &current_state);
    }
}

/// Update active transfer counts (called periodically from transfer manager)
pub async fn update_active_counts<R: Runtime>(
    app_handle: &AppHandle<R>,
    active_uploads: u32,
    active_downloads: u32,
) {
    if let Some(state) = app_handle.try_state::<TransferStatisticsAppState>() {
        let mut manager = state.manager.write().await;
        manager.update_active_counts(active_uploads, active_downloads);

        // Emit updated state
        let current_state = manager.get_state();
        let _ = app_handle.emit("transfer-statistics-update", &current_state);
    }
}

/// Update bandwidth measurements (called periodically during transfers)
pub async fn update_bandwidth<R: Runtime>(
    app_handle: &AppHandle<R>,
    upload_bytes: u64,
    download_bytes: u64,
) {
    if let Some(state) = app_handle.try_state::<TransferStatisticsAppState>() {
        let mut manager = state.manager.write().await;
        manager.update_bandwidth(upload_bytes, download_bytes);

        // Emit bandwidth update for real-time graphs
        let bandwidth_history = &manager.get_state().session.bandwidth_history;
        if let Some(latest) = bandwidth_history.last() {
            let _ = app_handle.emit("bandwidth-update", latest);
        }
    }
}

/// Save statistics to persistent storage using tauri-plugin-store
async fn save_statistics_to_storage<R: Runtime>(
    app_handle: &AppHandle<R>,
    stats: &PersistedStatistics,
) -> Result<(), AppError> {
    use tauri_plugin_store::StoreExt;

    let store = app_handle
        .store("statistics.json")
        .map_err(|e| AppError::InternalError(format!("Failed to open statistics store: {}", e)))?;

    // Serialize stats to JSON value
    let stats_json = serde_json::to_value(stats)
        .map_err(|e| AppError::InternalError(format!("Failed to serialize statistics: {}", e)))?;

    store.set("transfer_statistics", stats_json);
    store
        .save()
        .map_err(|e| AppError::InternalError(format!("Failed to save statistics store: {}", e)))?;

    Ok(())
}

/// Load statistics from persistent storage
async fn load_statistics_from_storage<R: Runtime>(
    app_handle: &AppHandle<R>,
) -> Result<PersistedStatistics, AppError> {
    use tauri_plugin_store::StoreExt;

    let store = app_handle
        .store("statistics.json")
        .map_err(|e| AppError::InternalError(format!("Failed to open statistics store: {}", e)))?;

    let stats_json = store
        .get("transfer_statistics")
        .ok_or_else(|| AppError::InternalError("No statistics found in store".to_string()))?;

    let stats: PersistedStatistics = serde_json::from_value(stats_json.clone()).map_err(|e| {
        AppError::InternalError(format!("Failed to deserialize statistics: {}", e))
    })?;

    Ok(stats)
}

/// Helper to create a transfer record from upload/download progress
pub fn create_transfer_record(
    id: String,
    transfer_type: crate::models::transfer_statistics::StatisticsTransferType,
    bytes_transferred: u64,
    total_bytes: u64,
    started_at: u64,
    completed_at: u64,
    successful: bool,
    connection_id: String,
    bucket_name: String,
    object_key: String,
    error_message: Option<String>,
    peak_speed: f64,
) -> TransferRecord {
    let duration_ms = completed_at.saturating_sub(started_at);
    let average_speed = if duration_ms > 0 {
        (bytes_transferred as f64 / duration_ms as f64) * 1000.0
    } else {
        0.0
    };

    TransferRecord {
        id,
        transfer_type,
        bytes_transferred,
        total_bytes,
        duration_ms,
        average_speed,
        peak_speed,
        successful,
        connection_id,
        bucket_name,
        object_key,
        started_at,
        completed_at,
        error_message,
    }
}
