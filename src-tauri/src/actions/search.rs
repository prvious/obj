/// Global search operations - search across all buckets in a connection
use crate::errors::ErrorResponse;
use crate::models::{GlobalSearchInput, GlobalSearchResponse};
use crate::{errors::AppError, s3, AppState};

/// Search for objects across all buckets in the active connection
///
/// This command:
/// 1. Uses the connection credentials from the in-memory cache
/// 2. Runs parallel ListObjectsV2 calls across all buckets (or filtered buckets)
/// 3. Filters objects by key matching the search query
/// 4. Returns results grouped by bucket with navigation links
#[tauri::command]
pub async fn global_search(
    state: tauri::State<'_, AppState>,
    input: GlobalSearchInput,
) -> Result<GlobalSearchResponse, ErrorResponse> {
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

    let client = s3::create_s3_client(&connection).await;
    s3::global_search(&client, &input, Some(&connection.region))
        .await
        .map_err(|e| e.to_response())
}
