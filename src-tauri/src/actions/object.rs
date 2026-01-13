/// Object operations - delete, list, copy, create folders, metadata, content, ACLs, tagging, presigned URLs, and rename for S3 objects
use crate::errors::ErrorResponse;
use crate::models::{
    BulkPutObjectTaggingInput, BulkPutObjectTaggingResponse, CopyObjectInput, CopyObjectResponse,
    CreateFolderInput, CreateFolderResponse, DeleteObjectInput, DeleteObjectResponse,
    DeleteObjectTaggingInput, DeleteObjectTaggingResponse, DeleteObjectsInput,
    DeleteObjectsResponse, GetObjectAclInput, GetObjectAclResponse, GetObjectContentInput,
    GetObjectContentResponse, GetObjectMetadataInput, GetObjectMetadataResponse,
    GetObjectTaggingInput, GetObjectTaggingResponse, GetPresignedUrlInput, GetPresignedUrlResponse,
    ListObjectsInput, ListObjectsResponse, ObjectAclInfo, PutObjectAclInput, PutObjectAclResponse,
    PutObjectTaggingInput, PutObjectTaggingResponse, RenameObjectInput, RenameObjectResponse,
    UpdateObjectMetadataInput, UpdateObjectMetadataResponse,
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

/// Get metadata for an S3 object
///
/// Retrieves all metadata for an object including:
/// - System metadata (content-type, cache-control, etc.)
/// - User-defined metadata (x-amz-meta-*)
#[tauri::command]
pub async fn get_object_metadata(
    state: tauri::State<'_, AppState>,
    input: GetObjectMetadataInput,
) -> Result<GetObjectMetadataResponse, ErrorResponse> {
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
    s3::get_object_metadata(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Update metadata for an S3 object
///
/// S3 does not allow direct modification of object metadata. This operation
/// copies the object to itself with the new metadata using MetadataDirective::REPLACE.
///
/// **Important:** This operation replaces ALL metadata. Any metadata
/// not specified in the input will be removed.
#[tauri::command]
pub async fn update_object_metadata(
    state: tauri::State<'_, AppState>,
    input: UpdateObjectMetadataInput,
) -> Result<UpdateObjectMetadataResponse, ErrorResponse> {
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
    s3::update_object_metadata(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Generate a presigned URL for an S3 object
///
/// Creates a temporary, pre-authenticated URL for accessing an object.
/// Useful for previewing images and other content in the browser without
/// exposing credentials.
#[tauri::command]
pub async fn get_presigned_url(
    state: tauri::State<'_, AppState>,
    input: GetPresignedUrlInput,
) -> Result<GetPresignedUrlResponse, ErrorResponse> {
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
    s3::get_presigned_url(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Get object content for text preview
///
/// Retrieves the content of an S3 object as text, suitable for previewing
/// text-based files (txt, json, xml, csv, log, md, etc.)
///
/// # Notes
/// - Maximum size is enforced to prevent loading very large files (default 1MB)
/// - Content is decoded as UTF-8 with lossy conversion for non-UTF8 bytes
/// - Binary files may not display correctly
#[tauri::command]
pub async fn get_object_content(
    state: tauri::State<'_, AppState>,
    input: GetObjectContentInput,
) -> Result<GetObjectContentResponse, ErrorResponse> {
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
    s3::get_object_content(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Get the ACL for an S3 object
///
/// Retrieves the Access Control List for an object, showing who has
/// what permissions on the object.
#[tauri::command]
pub async fn get_object_acl(
    state: tauri::State<'_, AppState>,
    input: GetObjectAclInput,
) -> Result<GetObjectAclResponse, ErrorResponse> {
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
    s3::get_object_acl(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Set the ACL for an S3 object using a canned ACL
///
/// Applies a canned (predefined) Access Control List to an object.
///
/// # Warning
/// Public ACLs (public-read, public-read-write) make the object
/// accessible to anyone on the internet!
#[tauri::command]
pub async fn put_object_acl(
    state: tauri::State<'_, AppState>,
    input: PutObjectAclInput,
) -> Result<PutObjectAclResponse, ErrorResponse> {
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
    s3::put_object_acl(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Get information about all available canned ACLs
///
/// Returns descriptions of each canned ACL option to help users
/// understand what each ACL does before applying it.
#[tauri::command]
pub fn get_object_acl_options() -> Vec<ObjectAclInfo> {
    s3::get_object_acl_info()
}

// ============================================================================
// Object Tagging Commands
// ============================================================================

/// Get tags for an S3 object
///
/// Retrieves all tags associated with an object.
#[tauri::command]
pub async fn get_object_tagging(
    state: tauri::State<'_, AppState>,
    input: GetObjectTaggingInput,
) -> Result<GetObjectTaggingResponse, ErrorResponse> {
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
    s3::get_object_tagging(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Set tags for an S3 object
///
/// Sets the tags on an object. This replaces all existing tags.
///
/// # Notes
/// - Maximum of 10 tags per object
/// - Tag keys can be up to 128 Unicode characters
/// - Tag values can be up to 256 Unicode characters
#[tauri::command]
pub async fn put_object_tagging(
    state: tauri::State<'_, AppState>,
    input: PutObjectTaggingInput,
) -> Result<PutObjectTaggingResponse, ErrorResponse> {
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
    s3::put_object_tagging(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Delete all tags from an S3 object
///
/// Removes all tags from an object. This operation is idempotent.
#[tauri::command]
pub async fn delete_object_tagging(
    state: tauri::State<'_, AppState>,
    input: DeleteObjectTaggingInput,
) -> Result<DeleteObjectTaggingResponse, ErrorResponse> {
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
    s3::delete_object_tagging(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Bulk set tags for multiple S3 objects
///
/// Sets the same tags on multiple objects in a single operation.
/// Useful for tagging multiple selected files at once.
///
/// # Notes
/// - Individual object failures don't affect other objects
/// - Partial failures are returned in the response, not as errors
#[tauri::command]
pub async fn bulk_put_object_tagging(
    state: tauri::State<'_, AppState>,
    input: BulkPutObjectTaggingInput,
) -> Result<BulkPutObjectTaggingResponse, ErrorResponse> {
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
    s3::bulk_put_object_tagging(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Rename an S3 object by copying to a new key and deleting the original
///
/// S3 does not have a native rename operation. This is implemented as:
/// 1. Copy the object to the new key (preserving metadata)
/// 2. Delete the original object
///
/// # Notes
/// - This is an atomic operation from the user's perspective
/// - If the copy succeeds but delete fails, the error is returned but the copy still exists
/// - For objects larger than 5GB, S3 requires multipart copy (handled by copy_object)
#[tauri::command]
pub async fn rename_object(
    state: tauri::State<'_, AppState>,
    input: RenameObjectInput,
) -> Result<RenameObjectResponse, ErrorResponse> {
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
    s3::rename_object(&client, &input)
        .await
        .map_err(|e| e.to_response())
}
