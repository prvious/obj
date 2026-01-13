//! Activity Log Tauri Commands
//!
//! This module provides Tauri commands for managing activity logs
//! from the frontend.

use crate::errors::{ErrorCode, ErrorResponse};
use crate::models::{
    ActivityLogEntry, ActivityLogQuery, ActivityLogResponse, ActivityLogSettings, ActivityLogStats,
    ActivityOperationType, ActivityStatus,
};
use crate::s3::{get_activity_log_manager, init_activity_log_manager};

/// Initialize the activity log manager
#[tauri::command]
pub async fn init_activity_log(app_handle: tauri::AppHandle) -> Result<(), ErrorResponse> {
    init_activity_log_manager(app_handle)
        .await
        .map_err(|e| e.to_response())
}

/// Add a new activity log entry
#[tauri::command]
pub async fn add_activity_log_entry(entry: ActivityLogEntry) -> Result<String, ErrorResponse> {
    let manager_arc = get_activity_log_manager()
        .await
        .map_err(|e| e.to_response())?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager.add_entry(entry).await.map_err(|e| e.to_response())
    } else {
        Err(ErrorResponse::new(
            ErrorCode::InternalError,
            "Activity log manager not available",
        ))
    }
}

/// Query activity log entries
#[tauri::command]
pub async fn query_activity_log(
    query: ActivityLogQuery,
) -> Result<ActivityLogResponse, ErrorResponse> {
    let manager_arc = get_activity_log_manager()
        .await
        .map_err(|e| e.to_response())?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager.query(query).await.map_err(|e| e.to_response())
    } else {
        Err(ErrorResponse::new(
            ErrorCode::InternalError,
            "Activity log manager not available",
        ))
    }
}

/// Get activity log statistics
#[tauri::command]
pub async fn get_activity_log_stats() -> Result<ActivityLogStats, ErrorResponse> {
    let manager_arc = get_activity_log_manager()
        .await
        .map_err(|e| e.to_response())?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager.get_stats().await.map_err(|e| e.to_response())
    } else {
        Err(ErrorResponse::new(
            ErrorCode::InternalError,
            "Activity log manager not available",
        ))
    }
}

/// Get activity log settings
#[tauri::command]
pub async fn get_activity_log_settings() -> Result<ActivityLogSettings, ErrorResponse> {
    let manager_arc = get_activity_log_manager()
        .await
        .map_err(|e| e.to_response())?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager.get_settings().await.map_err(|e| e.to_response())
    } else {
        Err(ErrorResponse::new(
            ErrorCode::InternalError,
            "Activity log manager not available",
        ))
    }
}

/// Update activity log settings
#[tauri::command]
pub async fn update_activity_log_settings(
    settings: ActivityLogSettings,
) -> Result<(), ErrorResponse> {
    let manager_arc = get_activity_log_manager()
        .await
        .map_err(|e| e.to_response())?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager
            .update_settings(settings)
            .await
            .map_err(|e| e.to_response())
    } else {
        Err(ErrorResponse::new(
            ErrorCode::InternalError,
            "Activity log manager not available",
        ))
    }
}

/// Clear all activity log entries
#[tauri::command]
pub async fn clear_activity_log() -> Result<(), ErrorResponse> {
    let manager_arc = get_activity_log_manager()
        .await
        .map_err(|e| e.to_response())?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager.clear().await.map_err(|e| e.to_response())
    } else {
        Err(ErrorResponse::new(
            ErrorCode::InternalError,
            "Activity log manager not available",
        ))
    }
}

/// Clear activity log entries before a specific date
#[tauri::command]
pub async fn clear_activity_log_before(before_date: String) -> Result<usize, ErrorResponse> {
    let manager_arc = get_activity_log_manager()
        .await
        .map_err(|e| e.to_response())?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager
            .clear_before(&before_date)
            .await
            .map_err(|e| e.to_response())
    } else {
        Err(ErrorResponse::new(
            ErrorCode::InternalError,
            "Activity log manager not available",
        ))
    }
}

/// Export activity log entries as JSON
#[tauri::command]
pub async fn export_activity_log() -> Result<String, ErrorResponse> {
    let manager_arc = get_activity_log_manager()
        .await
        .map_err(|e| e.to_response())?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager.export().await.map_err(|e| e.to_response())
    } else {
        Err(ErrorResponse::new(
            ErrorCode::InternalError,
            "Activity log manager not available",
        ))
    }
}

/// Complete an activity log entry
#[tauri::command]
pub async fn complete_activity_log_entry(entry_id: String) -> Result<(), ErrorResponse> {
    let manager_arc = get_activity_log_manager()
        .await
        .map_err(|e| e.to_response())?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager
            .complete_entry(&entry_id)
            .await
            .map_err(|e| e.to_response())
    } else {
        Err(ErrorResponse::new(
            ErrorCode::InternalError,
            "Activity log manager not available",
        ))
    }
}

/// Fail an activity log entry
#[tauri::command]
pub async fn fail_activity_log_entry(
    entry_id: String,
    error_message: String,
    error_code: Option<String>,
) -> Result<(), ErrorResponse> {
    let manager_arc = get_activity_log_manager()
        .await
        .map_err(|e| e.to_response())?;
    let manager_guard = manager_arc.read().await;

    if let Some(ref manager) = *manager_guard {
        manager
            .fail_entry(&entry_id, error_message, error_code)
            .await
            .map_err(|e| e.to_response())
    } else {
        Err(ErrorResponse::new(
            ErrorCode::InternalError,
            "Activity log manager not available",
        ))
    }
}

/// Get all operation types (for filtering)
#[tauri::command]
pub fn get_activity_operation_types() -> Vec<ActivityOperationType> {
    vec![
        ActivityOperationType::Upload,
        ActivityOperationType::Download,
        ActivityOperationType::Delete,
        ActivityOperationType::Copy,
        ActivityOperationType::CreateFolder,
        ActivityOperationType::CreateBucket,
        ActivityOperationType::DeleteBucket,
        ActivityOperationType::UpdateMetadata,
        ActivityOperationType::ConnectionCreated,
        ActivityOperationType::ConnectionDeleted,
        ActivityOperationType::GeneratePresignedUrl,
    ]
}

/// Get all status types (for filtering)
#[tauri::command]
pub fn get_activity_status_types() -> Vec<ActivityStatus> {
    vec![
        ActivityStatus::Success,
        ActivityStatus::Failed,
        ActivityStatus::Cancelled,
        ActivityStatus::InProgress,
    ]
}
