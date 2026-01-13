/// Startup operations - handle app initialization and routing
use crate::errors::{AppError, ErrorResponse};
use crate::AppState;
use serde::{Deserialize, Serialize};

/// Response for startup route determination
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupRoute {
    /// The route to navigate to on startup
    pub route: String,
}

/// Get the startup route based on active connection
/// Returns the route to the active connection if it exists, otherwise returns the home route
#[tauri::command]
pub fn get_startup_route<R: tauri::Runtime>(
    state: tauri::State<'_, AppState>,
    app: tauri::AppHandle<R>,
) -> Result<StartupRoute, ErrorResponse> {
    use tauri_plugin_store::StoreExt;

    log::info!("🔵 get_startup_route called");

    // Try to get the active connection from the store
    let store = app.store("store.json").map_err(|e| {
        log::error!("❌ Failed to get store: {}", e);
        AppError::InternalError(format!("Failed to get store: {}", e)).to_response()
    })?;

    let active_connection_id: Option<String> = store
        .get("active-connection-id")
        .and_then(|v| v.as_str().map(|s| s.to_string()));

    log::info!(
        "🔵 Active connection ID from store: {:?}",
        active_connection_id
    );

    // If no active connection, return home route
    let Some(connection_id) = active_connection_id else {
        log::info!("✅ No active connection, navigating to home");
        return Ok(StartupRoute {
            route: "/".to_string(),
        });
    };

    // Check if the connection still exists in storage
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    match storage.connection_exists(&connection_id) {
        Ok(true) => {
            log::info!(
                "✅ Active connection exists, navigating to: /{}/buckets",
                connection_id
            );
            Ok(StartupRoute {
                route: format!("/{}/buckets", connection_id),
            })
        }
        Ok(false) => {
            log::info!("⚠️  Active connection no longer exists, clearing and navigating to home");
            // Clear the active connection from store since it no longer exists
            store.delete("active-connection-id");
            if let Err(e) = store.save() {
                log::error!("❌ Failed to save store: {}", e);
            }
            Ok(StartupRoute {
                route: "/".to_string(),
            })
        }
        Err(e) => {
            log::error!("❌ Failed to check connection existence: {}", e);
            Ok(StartupRoute {
                route: "/".to_string(),
            })
        }
    }
}
