/// Object operations - delete and list S3 objects
use crate::errors::ErrorResponse;
use crate::models::{
    DeleteObjectInput, DeleteObjectResponse, DeleteObjectsInput, DeleteObjectsResponse,
    ListObjectsInput, ListObjectsResponse,
};
use crate::{errors::AppError, s3, AppState};

/// Delete a single object from a bucket
#[tauri::command]
pub async fn delete_object(
    state: tauri::State<'_, AppState>,
    input: DeleteObjectInput,
) -> Result<DeleteObjectResponse, ErrorResponse> {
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
    s3::delete_object(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Delete multiple objects from a bucket (batch operation)
#[tauri::command]
pub async fn delete_objects(
    state: tauri::State<'_, AppState>,
    input: DeleteObjectsInput,
) -> Result<DeleteObjectsResponse, ErrorResponse> {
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
    s3::delete_objects(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// List objects in a bucket with pagination
#[tauri::command]
pub async fn list_objects(
    state: tauri::State<'_, AppState>,
    input: ListObjectsInput,
) -> Result<ListObjectsResponse, ErrorResponse> {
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
    s3::list_objects(&client, &input)
        .await
        .map_err(|e| e.to_response())
}
