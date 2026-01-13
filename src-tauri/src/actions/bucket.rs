/// Bucket operations - create, delete, list buckets
use crate::errors::{AppError, ErrorResponse};
use crate::models::{
    CreateBucketInput, CreateBucketResponse, DeleteBucketEncryptionInput, DeleteBucketTaggingInput,
    DeleteObjectVersionInput, DeleteObjectVersionResponse, GetBucketEncryptionInput,
    GetBucketEncryptionResponse, GetBucketPropertiesInput, GetBucketPropertiesResponse,
    GetBucketSizeInput, GetBucketSizeResponse, GetBucketTaggingInput, GetBucketTaggingResponse,
    GetBucketVersioningInput, GetBucketVersioningResponse, ListObjectVersionsInput,
    ListObjectVersionsResponse, PutBucketEncryptionInput, PutBucketEncryptionResponse,
    PutBucketTaggingInput, PutBucketTaggingResponse, PutBucketVersioningInput,
    PutBucketVersioningResponse, RestoreObjectVersionInput, RestoreObjectVersionResponse,
    S3BucketInfo,
};
use crate::{s3, AppState};

/// Create a new S3 bucket
#[tauri::command]
pub async fn create_bucket(
    state: tauri::State<'_, AppState>,
    input: CreateBucketInput,
) -> Result<CreateBucketResponse, ErrorResponse> {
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
    s3::create_bucket(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// List all buckets for a connection
#[tauri::command]
pub async fn list_buckets(
    state: tauri::State<'_, AppState>,
    connection_id: String,
) -> Result<Vec<S3BucketInfo>, ErrorResponse> {
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            connection_id
        ))
        .to_response()
    })?;

    let client = s3::create_s3_client(&connection).await;
    s3::list_buckets(&client, Some(&connection.region))
        .await
        .map_err(|e| e.to_response())
}

/// Delete an empty S3 bucket
#[tauri::command]
pub async fn delete_bucket(
    state: tauri::State<'_, AppState>,
    connection_id: String,
    bucket_name: String,
) -> Result<(), ErrorResponse> {
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            connection_id
        ))
        .to_response()
    })?;

    let client = s3::create_s3_client(&connection).await;
    s3::delete_bucket(&client, &bucket_name)
        .await
        .map_err(|e| e.to_response())
}

/// Calculate the total size of all objects in a bucket
#[tauri::command]
pub async fn get_bucket_size(
    state: tauri::State<'_, AppState>,
    input: GetBucketSizeInput,
) -> Result<GetBucketSizeResponse, ErrorResponse> {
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
    s3::get_bucket_size(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Create bucket with explicit credentials (no stored connection)
#[tauri::command]
pub async fn create_bucket_with_credentials(
    bucket_name: String,
    region: String,
    acl: Option<crate::models::BucketAcl>,
    endpoint: String,
    access_key: String,
    secret_key: String,
    path_style: Option<bool>,
) -> Result<CreateBucketResponse, ErrorResponse> {
    if bucket_name.trim().is_empty() {
        return Err(AppError::InvalidBucketName(
            String::new(),
            "Bucket name is required".to_string(),
        )
        .to_response());
    }
    if region.trim().is_empty() {
        return Err(AppError::ValidationRegionRequired.to_response());
    }
    if endpoint.trim().is_empty() {
        return Err(AppError::ValidationEndpointRequired.to_response());
    }
    if access_key.trim().is_empty() {
        return Err(AppError::ValidationAccessKeyRequired.to_response());
    }
    if secret_key.trim().is_empty() {
        return Err(AppError::ValidationSecretKeyRequired.to_response());
    }

    let input = CreateBucketInput {
        bucket_name,
        region: region.clone(),
        acl: acl.unwrap_or_default(),
        connection_id: String::new(),
    };

    let client = s3::create_s3_client_from_params(
        &endpoint,
        &region,
        &access_key,
        &secret_key,
        path_style.unwrap_or(false),
    )
    .await;

    s3::create_bucket(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Get detailed bucket properties (versioning, encryption, location, tags)
#[tauri::command]
pub async fn get_bucket_properties(
    state: tauri::State<'_, AppState>,
    input: GetBucketPropertiesInput,
) -> Result<GetBucketPropertiesResponse, ErrorResponse> {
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
    s3::get_bucket_properties(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Get bucket encryption configuration
#[tauri::command]
pub async fn get_bucket_encryption(
    state: tauri::State<'_, AppState>,
    input: GetBucketEncryptionInput,
) -> Result<GetBucketEncryptionResponse, ErrorResponse> {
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
    s3::get_bucket_encryption_config(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Set bucket encryption configuration
#[tauri::command]
pub async fn put_bucket_encryption(
    state: tauri::State<'_, AppState>,
    input: PutBucketEncryptionInput,
) -> Result<PutBucketEncryptionResponse, ErrorResponse> {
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
    s3::put_bucket_encryption(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Delete bucket encryption configuration
#[tauri::command]
pub async fn delete_bucket_encryption(
    state: tauri::State<'_, AppState>,
    input: DeleteBucketEncryptionInput,
) -> Result<(), ErrorResponse> {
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
    s3::delete_bucket_encryption(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Get bucket tagging configuration
#[tauri::command]
pub async fn get_bucket_tagging(
    state: tauri::State<'_, AppState>,
    input: GetBucketTaggingInput,
) -> Result<GetBucketTaggingResponse, ErrorResponse> {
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
    s3::get_bucket_tagging(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Set bucket tagging configuration
#[tauri::command]
pub async fn put_bucket_tagging(
    state: tauri::State<'_, AppState>,
    input: PutBucketTaggingInput,
) -> Result<PutBucketTaggingResponse, ErrorResponse> {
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
    s3::put_bucket_tagging(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Delete bucket tagging configuration
#[tauri::command]
pub async fn delete_bucket_tagging(
    state: tauri::State<'_, AppState>,
    input: DeleteBucketTaggingInput,
) -> Result<(), ErrorResponse> {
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
    s3::delete_bucket_tagging(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

// ============================================================================
// Bucket Versioning Operations
// ============================================================================

/// Get bucket versioning configuration
#[tauri::command]
pub async fn get_bucket_versioning(
    state: tauri::State<'_, AppState>,
    input: GetBucketVersioningInput,
) -> Result<GetBucketVersioningResponse, ErrorResponse> {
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
    s3::get_bucket_versioning_config(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Set bucket versioning configuration (enable or suspend)
#[tauri::command]
pub async fn put_bucket_versioning(
    state: tauri::State<'_, AppState>,
    input: PutBucketVersioningInput,
) -> Result<PutBucketVersioningResponse, ErrorResponse> {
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
    s3::put_bucket_versioning(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// List object versions in a bucket
#[tauri::command]
pub async fn list_object_versions(
    state: tauri::State<'_, AppState>,
    input: ListObjectVersionsInput,
) -> Result<ListObjectVersionsResponse, ErrorResponse> {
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
    s3::list_object_versions(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Delete a specific object version
#[tauri::command]
pub async fn delete_object_version(
    state: tauri::State<'_, AppState>,
    input: DeleteObjectVersionInput,
) -> Result<DeleteObjectVersionResponse, ErrorResponse> {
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
    s3::delete_object_version(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Restore a previous object version
#[tauri::command]
pub async fn restore_object_version(
    state: tauri::State<'_, AppState>,
    input: RestoreObjectVersionInput,
) -> Result<RestoreObjectVersionResponse, ErrorResponse> {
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
    s3::restore_object_version(&client, &input)
        .await
        .map_err(|e| e.to_response())
}
