/// Object operations - delete, list, copy, and create folders for S3 objects
use crate::errors::ErrorResponse;
use crate::models::{
    CopyObjectInput, CopyObjectResponse, CreateFolderInput, CreateFolderResponse,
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

/// Copy an S3 object within the same bucket or across buckets
///
/// This function supports:
/// - Copying within the same bucket (rename/move)
/// - Copying across buckets
/// - Preserving or replacing metadata
/// - Setting storage class and ACL
///
/// # Note
/// For objects larger than 5GB, S3 requires multipart copy.
/// This implementation handles the standard copy API (up to 5GB).
#[tauri::command]
pub async fn copy_object(
    state: tauri::State<'_, AppState>,
    input: CopyObjectInput,
) -> Result<CopyObjectResponse, ErrorResponse> {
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
    s3::copy_object(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Create a folder (zero-byte object with trailing slash) in an S3 bucket
///
/// S3 doesn't have true folders - this creates a zero-byte object that
/// serves as a folder marker. The key must end with "/" to be recognized
/// as a folder by S3 clients.
#[tauri::command]
pub async fn create_folder(
    state: tauri::State<'_, AppState>,
    input: CreateFolderInput,
) -> Result<CreateFolderResponse, ErrorResponse> {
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
    s3::create_folder(&client, &input)
        .await
        .map_err(|e| e.to_response())
}
