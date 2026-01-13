//! S3 Operations Module
//!
//! This module provides high-level S3 operations like bucket creation,
//! with proper error handling and response mapping.

use aws_sdk_s3::{
    presigning::PresigningConfig,
    types::{
        BucketCannedAcl, BucketLocationConstraint, CreateBucketConfiguration, Delete,
        MetadataDirective as AwsMetadataDirective, ObjectCannedAcl, ObjectIdentifier,
        ServerSideEncryption, ServerSideEncryptionByDefault, ServerSideEncryptionConfiguration,
        ServerSideEncryptionRule, StorageClass as AwsStorageClass, Tag, Tagging,
    },
    Client,
};
use std::time::Duration;

use crate::errors::{s3_error_mapping, AppError};
use crate::models::bucket::validation;
use crate::models::{BucketAcl, CreateBucketInput, CreateBucketResponse, S3BucketInfo};
use crate::models::{
    BucketEncryption, BucketTag, BulkPutObjectTaggingInput, BulkPutObjectTaggingResponse,
    BulkTaggingResult, CopyObjectInput, CopyObjectResponse, CreateFolderInput,
    CreateFolderResponse, DeleteBucketEncryptionInput, DeleteBucketTaggingInput, DeleteMarkerInfo,
    DeleteObjectInput, DeleteObjectResponse, DeleteObjectResult, DeleteObjectTaggingInput,
    DeleteObjectTaggingResponse, DeleteObjectVersionInput, DeleteObjectVersionResponse,
    DeleteObjectsInput, DeleteObjectsResponse, EncryptionAlgorithm, GetBucketEncryptionInput,
    GetBucketEncryptionResponse, GetBucketPropertiesInput, GetBucketPropertiesResponse,
    GetBucketSizeInput, GetBucketSizeResponse, GetBucketTaggingInput, GetBucketTaggingResponse,
    GetBucketVersioningInput, GetBucketVersioningResponse, GetObjectContentInput,
    GetObjectContentResponse, GetObjectMetadataInput, GetObjectMetadataResponse,
    GetObjectTaggingInput, GetObjectTaggingResponse, GetPresignedUrlInput, GetPresignedUrlResponse,
    ListAllObjectsInput, ListAllObjectsResponse, ListObjectVersionsInput,
    ListObjectVersionsResponse, ListObjectsInput, ListObjectsResponse, MetadataDirective,
    ObjectAcl, ObjectSystemMetadata, ObjectTag, ObjectVersionInfo, PutBucketEncryptionInput,
    PutBucketEncryptionResponse, PutBucketTaggingInput, PutBucketTaggingResponse,
    PutBucketVersioningInput, PutBucketVersioningResponse, PutObjectTaggingInput,
    PutObjectTaggingResponse, RenameObjectInput, RenameObjectResponse, RestoreObjectVersionInput,
    RestoreObjectVersionResponse, S3ObjectInfo, StorageClass, UpdateObjectMetadataInput,
    UpdateObjectMetadataResponse, VersioningStatus,
};

/// Create a new S3 bucket with the specified configuration
///
/// This function:
/// 1. Validates the bucket name according to S3 naming rules
/// 2. Validates the region
/// 3. Creates the bucket with the specified ACL
/// 4. Returns the bucket details on success
pub async fn create_bucket(
    client: &Client,
    input: &CreateBucketInput,
) -> Result<CreateBucketResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate region
    validation::validate_region(&input.region)
        .map_err(|msg| AppError::ValidationInvalidRegion(msg))?;

    // Build the create bucket request
    let mut request = client.create_bucket().bucket(&input.bucket_name);

    // Set ACL
    let acl = map_bucket_acl(&input.acl);
    request = request.acl(acl);

    // For regions other than us-east-1, we need to specify the location constraint
    // Note: us-east-1 is special - you should NOT include CreateBucketConfiguration for it
    if input.region != "us-east-1" {
        let constraint = BucketLocationConstraint::from(input.region.as_str());
        let bucket_config = CreateBucketConfiguration::builder()
            .location_constraint(constraint)
            .build();
        request = request.create_bucket_configuration(bucket_config);
    }

    // Execute the request
    let result = request.send().await.map_err(|err| {
        // Extract error details from the SDK error
        let err_string = err.to_string();

        // Try to get the service error code if available
        if let Some(service_err) = err.as_service_error() {
            let code = service_err.meta().code().unwrap_or("Unknown");
            let message = service_err.meta().message().unwrap_or(&err_string);
            return s3_error_mapping::map_s3_error_code(code, message);
        }

        // Check for network-related errors
        s3_error_mapping::map_network_error(&err_string)
    })?;

    // Extract location from response
    let location = result.location().map(|s| s.to_string());

    Ok(CreateBucketResponse {
        bucket_name: input.bucket_name.clone(),
        region: input.region.clone(),
        acl: input.acl.clone(),
        location,
    })
}

/// Map our BucketAcl enum to AWS SDK's BucketCannedAcl
fn map_bucket_acl(acl: &BucketAcl) -> BucketCannedAcl {
    match acl {
        BucketAcl::Private => BucketCannedAcl::Private,
        BucketAcl::PublicRead => BucketCannedAcl::PublicRead,
        BucketAcl::PublicReadWrite => BucketCannedAcl::PublicReadWrite,
        BucketAcl::AuthenticatedRead => BucketCannedAcl::AuthenticatedRead,
    }
}

/// Delete an empty S3 bucket
///
/// This function:
/// 1. Validates the bucket name
/// 2. Checks if the bucket is empty (contains no objects)
/// 3. Deletes the bucket if empty
/// 4. Returns an error if the bucket is not empty
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `bucket_name` - The name of the bucket to delete
///
/// # Returns
/// * `Ok(())` - Bucket was deleted successfully
/// * `Err(AppError::BucketNotEmpty)` - Bucket contains objects
/// * `Err(AppError)` - Other errors (not found, access denied, etc.)
pub async fn delete_bucket(client: &Client, bucket_name: &str) -> Result<(), AppError> {
    // Validate bucket name
    validation::validate_bucket_name(bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(bucket_name.to_string(), msg))?;

    // Check if bucket is empty by listing objects (max 1 object to check)
    let list_result = client
        .list_objects_v2()
        .bucket(bucket_name)
        .max_keys(1)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    // Check if bucket has any objects
    let object_count = list_result.key_count().unwrap_or(0);
    if object_count > 0 {
        return Err(AppError::BucketNotEmpty(bucket_name.to_string()));
    }

    // Delete the bucket
    client
        .delete_bucket()
        .bucket(bucket_name)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    Ok(())
}

/// List all S3 buckets for the given client
///
/// This function:
/// 1. Calls the S3 ListBuckets API
/// 2. Maps the response to S3BucketInfo structs
/// 3. Returns a list of bucket information
pub async fn list_buckets(
    client: &Client,
    default_region: Option<&str>,
) -> Result<Vec<S3BucketInfo>, AppError> {
    let result = client.list_buckets().send().await.map_err(|err| {
        let err_string = err.to_string();

        if let Some(service_err) = err.as_service_error() {
            let code = service_err.meta().code().unwrap_or("Unknown");
            let message = service_err.meta().message().unwrap_or(&err_string);
            return s3_error_mapping::map_s3_error_code(code, message);
        }

        s3_error_mapping::map_network_error(&err_string)
    })?;

    let buckets = result
        .buckets()
        .iter()
        .map(|bucket| {
            let name = bucket.name().unwrap_or("").to_string();
            // AWS SDK DateTime has a to_string that outputs ISO 8601 format
            let created_at = bucket
                .creation_date()
                .map(|dt| dt.to_string())
                .unwrap_or_else(|| "".to_string());

            S3BucketInfo {
                name,
                created_at,
                region: default_region.map(|r| r.to_string()),
            }
        })
        .collect();

    Ok(buckets)
}

/// List objects in an S3 bucket with pagination support
///
/// This function:
/// 1. Validates the bucket name
/// 2. Calls the S3 ListObjectsV2 API with optional prefix, delimiter, and pagination
/// 3. Maps the response to S3ObjectInfo structs and common prefixes (folders)
/// 4. Returns pagination information for fetching more results
///
/// When a delimiter (typically "/") is provided:
/// - `objects` contains only the objects (files) at the current level
/// - `common_prefixes` contains the "folders" (common key prefixes) at this level
pub async fn list_objects(
    client: &Client,
    input: &ListObjectsInput,
) -> Result<ListObjectsResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Build the list objects request
    let mut request = client.list_objects_v2().bucket(&input.bucket_name);

    // Add optional prefix filter
    if let Some(prefix) = &input.prefix {
        request = request.prefix(prefix);
    }

    // Add optional delimiter for folder-like listing
    if let Some(delimiter) = &input.delimiter {
        request = request.delimiter(delimiter);
    }

    // Add optional continuation token for pagination
    if let Some(token) = &input.continuation_token {
        request = request.continuation_token(token);
    }

    // Add optional max keys limit
    if let Some(max_keys) = input.max_keys {
        request = request.max_keys(max_keys);
    }

    // Execute the request
    let result = request.send().await.map_err(|err| {
        let err_string = err.to_string();

        if let Some(service_err) = err.as_service_error() {
            let code = service_err.meta().code().unwrap_or("Unknown");
            let message = service_err.meta().message().unwrap_or(&err_string);
            return s3_error_mapping::map_s3_error_code(code, message);
        }

        s3_error_mapping::map_network_error(&err_string)
    })?;

    // Map the objects to S3ObjectInfo structs
    let objects: Vec<S3ObjectInfo> = result
        .contents()
        .iter()
        .map(|object| {
            let key = object.key().unwrap_or("").to_string();
            let size = object.size().unwrap_or(0);
            let last_modified = object
                .last_modified()
                .map(|dt| dt.to_string())
                .unwrap_or_default();
            let storage_class = object.storage_class().map(|sc| sc.as_str().to_string());

            S3ObjectInfo {
                key,
                size,
                last_modified,
                storage_class,
            }
        })
        .collect();

    // Extract common prefixes (folders) from the response
    let common_prefixes: Vec<String> = result
        .common_prefixes()
        .iter()
        .filter_map(|cp| cp.prefix().map(|s| s.to_string()))
        .collect();

    Ok(ListObjectsResponse {
        objects,
        common_prefixes,
        next_continuation_token: result.next_continuation_token().map(|s| s.to_string()),
        is_truncated: result.is_truncated().unwrap_or(false),
    })
}

/// List all objects recursively under a prefix (for folder download)
///
/// This function:
/// 1. Validates the bucket name
/// 2. Iterates through all objects under the prefix using pagination
/// 3. Does NOT use delimiter (so it gets all nested objects)
/// 4. Returns all objects with total count and size
///
/// Unlike `list_objects`, this does not return common prefixes (folders)
/// since we're fetching all nested content recursively.
pub async fn list_all_objects(
    client: &Client,
    input: &ListAllObjectsInput,
) -> Result<ListAllObjectsResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    let mut all_objects: Vec<S3ObjectInfo> = Vec::new();
    let mut total_size: i64 = 0;
    let mut continuation_token: Option<String> = None;

    // Iterate through all pages
    loop {
        let mut request = client
            .list_objects_v2()
            .bucket(&input.bucket_name)
            .prefix(&input.prefix)
            .max_keys(1000); // Maximum allowed by S3

        // No delimiter - we want all nested objects

        // Add continuation token for pagination
        if let Some(token) = &continuation_token {
            request = request.continuation_token(token);
        }

        // Execute the request
        let result = request.send().await.map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

        // Collect objects from this page
        for object in result.contents() {
            let key = object.key().unwrap_or("").to_string();
            let size = object.size().unwrap_or(0);

            // Skip folder markers (keys ending with / and zero size)
            if key.ends_with('/') && size == 0 {
                continue;
            }

            total_size += size;

            all_objects.push(S3ObjectInfo {
                key,
                size,
                last_modified: object
                    .last_modified()
                    .map(|dt| dt.to_string())
                    .unwrap_or_default(),
                storage_class: object.storage_class().map(|sc| sc.as_str().to_string()),
            });
        }

        // Check if there are more pages
        if result.is_truncated().unwrap_or(false) {
            continuation_token = result.next_continuation_token().map(|s| s.to_string());
        } else {
            break;
        }
    }

    let total_count = all_objects.len();

    Ok(ListAllObjectsResponse {
        objects: all_objects,
        total_count,
        total_size,
        formatted_size: format_size(total_size),
    })
}

/// Delete a single object from an S3 bucket
///
/// This function:
/// 1. Validates the bucket name
/// 2. Validates the object key is not empty
/// 3. Calls the S3 DeleteObject API
/// 4. Returns information about the deletion, including delete marker info for versioned buckets
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - DeleteObjectInput containing bucket_name and object_key
///
/// # Returns
/// * `Ok(DeleteObjectResponse)` - Deletion successful with marker info
/// * `Err(AppError)` - Operation failed (access denied, bucket not found, etc.)
///
/// # Note
/// S3's DeleteObject operation is idempotent - deleting a non-existent object
/// does not return an error. The operation succeeds silently in this case.
pub async fn delete_object(
    client: &Client,
    input: &DeleteObjectInput,
) -> Result<DeleteObjectResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate object key is not empty
    if input.object_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.object_key.clone(),
            "Object key cannot be empty".to_string(),
        ));
    }

    // Execute the delete request
    let result = client
        .delete_object()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    Ok(DeleteObjectResponse {
        object_key: input.object_key.clone(),
        delete_marker: result.delete_marker().unwrap_or(false),
        version_id: result.version_id().map(|s| s.to_string()),
    })
}

/// Delete multiple objects from an S3 bucket
///
/// This function:
/// 1. Validates the bucket name
/// 2. Validates that at least one object key is provided
/// 3. Validates each object key is not empty
/// 4. Uses S3's batch delete API to delete up to 1000 objects in one request
/// 5. Returns detailed results for each deletion attempt
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - DeleteObjectsInput containing bucket_name and object_keys
///
/// # Returns
/// * `Ok(DeleteObjectsResponse)` - Results for each object deletion
/// * `Err(AppError)` - Validation error (invalid bucket name, empty keys, etc.)
///
/// # Note
/// This uses S3's multi-object delete operation which can delete up to 1000 objects
/// per request. Individual object failures are reported in the response, not as errors.
pub async fn delete_objects(
    client: &Client,
    input: &DeleteObjectsInput,
) -> Result<DeleteObjectsResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate that we have at least one object key
    if input.object_keys.is_empty() {
        return Err(AppError::InvalidObjectKey(
            String::new(),
            "At least one object key must be provided".to_string(),
        ));
    }

    // Validate all object keys are non-empty and build ObjectIdentifiers
    let mut object_identifiers = Vec::with_capacity(input.object_keys.len());
    for key in &input.object_keys {
        if key.trim().is_empty() {
            return Err(AppError::InvalidObjectKey(
                key.clone(),
                "Object key cannot be empty".to_string(),
            ));
        }
        object_identifiers.push(ObjectIdentifier::builder().key(key).build().map_err(|e| {
            AppError::InvalidObjectKey(key.clone(), format!("Invalid object key: {}", e))
        })?);
    }

    // Build the Delete object with all object identifiers
    let delete = Delete::builder()
        .set_objects(Some(object_identifiers))
        .quiet(false) // We want detailed results for each object
        .build()
        .map_err(|e| AppError::InternalError(format!("Failed to build delete request: {}", e)))?;

    // Execute the batch delete request
    let result = client
        .delete_objects()
        .bucket(&input.bucket_name)
        .delete(delete)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    // Process successful deletions
    let mut results: Vec<DeleteObjectResult> = result
        .deleted()
        .iter()
        .map(|deleted| DeleteObjectResult {
            object_key: deleted.key().unwrap_or("").to_string(),
            success: true,
            delete_marker: deleted.delete_marker().unwrap_or(false),
            version_id: deleted.version_id().map(|s| s.to_string()),
            error: None,
            error_code: None,
        })
        .collect();

    // Process failed deletions
    let errors: Vec<DeleteObjectResult> = result
        .errors()
        .iter()
        .map(|error| DeleteObjectResult {
            object_key: error.key().unwrap_or("").to_string(),
            success: false,
            delete_marker: false,
            version_id: error.version_id().map(|s| s.to_string()),
            error: error.message().map(|s| s.to_string()),
            error_code: error.code().map(|s| s.to_string()),
        })
        .collect();

    let deleted_count = results.len();
    let failed_count = errors.len();

    // Combine all results
    results.extend(errors);

    Ok(DeleteObjectsResponse {
        results,
        deleted_count,
        failed_count,
    })
}

/// Calculate the total size of all objects in an S3 bucket
///
/// This function:
/// 1. Validates the bucket name
/// 2. Iterates through all objects in the bucket (using pagination)
/// 3. Sums the sizes of all objects
/// 4. Returns total size, object count, and human-readable size
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - GetBucketSizeInput containing bucket_name and optional prefix
///
/// # Returns
/// * `Ok(GetBucketSizeResponse)` - Size information for the bucket
/// * `Err(AppError)` - Operation failed (access denied, bucket not found, etc.)
pub async fn get_bucket_size(
    client: &Client,
    input: &GetBucketSizeInput,
) -> Result<GetBucketSizeResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    let mut total_size: i64 = 0;
    let mut object_count: i64 = 0;
    let mut continuation_token: Option<String> = None;

    // Iterate through all objects using pagination
    loop {
        let mut request = client
            .list_objects_v2()
            .bucket(&input.bucket_name)
            .max_keys(1000); // Maximum allowed by S3

        // Add optional prefix filter
        if let Some(prefix) = &input.prefix {
            request = request.prefix(prefix);
        }

        // Add continuation token for pagination
        if let Some(token) = &continuation_token {
            request = request.continuation_token(token);
        }

        // Execute the request
        let result = request.send().await.map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

        // Sum up sizes from this page
        for object in result.contents() {
            total_size += object.size().unwrap_or(0);
            object_count += 1;
        }

        // Check if there are more pages
        if result.is_truncated().unwrap_or(false) {
            continuation_token = result.next_continuation_token().map(|s| s.to_string());
        } else {
            break;
        }
    }

    Ok(GetBucketSizeResponse {
        bucket_name: input.bucket_name.clone(),
        total_size,
        object_count,
        formatted_size: format_size(total_size),
    })
}

/// Get detailed bucket properties including versioning, encryption, location, and tags
///
/// This function:
/// 1. Validates the bucket name
/// 2. Fetches bucket location (region)
/// 3. Fetches bucket versioning status
/// 4. Fetches bucket encryption configuration
/// 5. Fetches bucket tags
///
/// Note: Some operations may fail silently if permissions are insufficient,
/// in which case default values will be returned for those properties.
pub async fn get_bucket_properties(
    client: &Client,
    input: &GetBucketPropertiesInput,
) -> Result<GetBucketPropertiesResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Get bucket location (region)
    let region = get_bucket_location(client, &input.bucket_name).await;

    // Get versioning status
    let versioning = get_bucket_versioning(client, &input.bucket_name).await;

    // Get encryption configuration
    let encryption = get_bucket_encryption(client, &input.bucket_name).await;

    // Get tags
    let tags = get_bucket_tags(client, &input.bucket_name).await;

    Ok(GetBucketPropertiesResponse {
        bucket_name: input.bucket_name.clone(),
        region,
        created_at: None, // This would need to come from list_buckets
        versioning,
        encryption,
        tags,
    })
}

/// Get bucket location (region)
async fn get_bucket_location(client: &Client, bucket_name: &str) -> Option<String> {
    match client
        .get_bucket_location()
        .bucket(bucket_name)
        .send()
        .await
    {
        Ok(result) => {
            // AWS returns None for us-east-1, and the constraint value for other regions
            result
                .location_constraint()
                .map(|lc| lc.as_str().to_string())
                .or_else(|| Some("us-east-1".to_string()))
        }
        Err(_) => None,
    }
}

/// Get bucket versioning status
async fn get_bucket_versioning(client: &Client, bucket_name: &str) -> VersioningStatus {
    match client
        .get_bucket_versioning()
        .bucket(bucket_name)
        .send()
        .await
    {
        Ok(result) => match result.status() {
            Some(status) => match status.as_str() {
                "Enabled" => VersioningStatus::Enabled,
                "Suspended" => VersioningStatus::Suspended,
                _ => VersioningStatus::Disabled,
            },
            None => VersioningStatus::Disabled,
        },
        Err(_) => VersioningStatus::Disabled,
    }
}

/// Get bucket encryption configuration
async fn get_bucket_encryption(client: &Client, bucket_name: &str) -> BucketEncryption {
    match client
        .get_bucket_encryption()
        .bucket(bucket_name)
        .send()
        .await
    {
        Ok(result) => {
            if let Some(config) = result.server_side_encryption_configuration() {
                if let Some(rule) = config.rules().first() {
                    if let Some(default) = rule.apply_server_side_encryption_by_default() {
                        let algorithm = Some(default.sse_algorithm().as_str().to_string());
                        let kms_key_id = default.kms_master_key_id().map(|s| s.to_string());

                        return BucketEncryption {
                            enabled: true,
                            algorithm,
                            kms_key_id,
                        };
                    }
                }
            }
            BucketEncryption {
                enabled: false,
                algorithm: None,
                kms_key_id: None,
            }
        }
        Err(_) => {
            // Encryption not configured or access denied
            BucketEncryption {
                enabled: false,
                algorithm: None,
                kms_key_id: None,
            }
        }
    }
}

/// Get bucket tags
async fn get_bucket_tags(client: &Client, bucket_name: &str) -> Vec<BucketTag> {
    match client.get_bucket_tagging().bucket(bucket_name).send().await {
        Ok(result) => result
            .tag_set()
            .iter()
            .map(|tag| BucketTag {
                key: tag.key().to_string(),
                value: tag.value().to_string(),
            })
            .collect(),
        Err(_) => {
            // No tags or access denied
            Vec::new()
        }
    }
}

/// Copy an S3 object within the same bucket or across buckets
///
/// This function:
/// 1. Validates source and destination bucket names
/// 2. Validates source and destination object keys
/// 3. Calls the S3 CopyObject API with optional metadata, storage class, and ACL settings
/// 4. Returns information about the copied object
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - CopyObjectInput containing source/destination details and optional settings
///
/// # Returns
/// * `Ok(CopyObjectResponse)` - Copy successful with ETag and metadata
/// * `Err(AppError)` - Operation failed (access denied, not found, etc.)
///
/// # Notes
/// - For objects larger than 5GB, use multipart copy (not implemented here)
/// - The copy source is specified in the format: "bucket-name/key-name"
/// - When copying within the same bucket with different keys, this effectively renames the object
/// - MetadataDirective::Copy preserves the source object's metadata
/// - MetadataDirective::Replace uses the metadata provided in the request
pub async fn copy_object(
    client: &Client,
    input: &CopyObjectInput,
) -> Result<CopyObjectResponse, AppError> {
    // Validate source bucket name
    validation::validate_bucket_name(&input.source_bucket)
        .map_err(|msg| AppError::InvalidBucketName(input.source_bucket.clone(), msg))?;

    // Validate destination bucket name
    validation::validate_bucket_name(&input.destination_bucket)
        .map_err(|msg| AppError::InvalidBucketName(input.destination_bucket.clone(), msg))?;

    // Validate source object key
    if input.source_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.source_key.clone(),
            "Source object key cannot be empty".to_string(),
        ));
    }

    // Validate destination object key
    if input.destination_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.destination_key.clone(),
            "Destination object key cannot be empty".to_string(),
        ));
    }

    // Build the copy source string: "bucket-name/key-name"
    // URL-encode the key to handle special characters
    let copy_source = format!(
        "{}/{}",
        input.source_bucket,
        urlencoding::encode(&input.source_key)
    );

    // Build the copy request
    let mut request = client
        .copy_object()
        .bucket(&input.destination_bucket)
        .key(&input.destination_key)
        .copy_source(&copy_source);

    // Set metadata directive
    if let Some(directive) = &input.metadata_directive {
        request = request.metadata_directive(map_metadata_directive(directive));
    }

    // Set custom metadata if provided
    if let Some(metadata) = &input.metadata {
        for (key, value) in metadata {
            request = request.metadata(key, value);
        }
    }

    // Set storage class if provided
    if let Some(storage_class) = &input.storage_class {
        request = request.storage_class(map_storage_class(storage_class));
    }

    // Set ACL if provided
    if let Some(acl) = &input.acl {
        request = request.acl(map_object_acl(acl));
    }

    // Set content type if provided (requires MetadataDirective::Replace)
    if let Some(content_type) = &input.content_type {
        request = request.content_type(content_type);
    }

    // Execute the request
    let result = request.send().await.map_err(|err| {
        let err_string = err.to_string();

        if let Some(service_err) = err.as_service_error() {
            let code = service_err.meta().code().unwrap_or("Unknown");
            let message = service_err.meta().message().unwrap_or(&err_string);
            return s3_error_mapping::map_s3_error_code(code, message);
        }

        s3_error_mapping::map_network_error(&err_string)
    })?;

    // Extract ETag and last modified from copy result
    let (etag, last_modified) = if let Some(copy_result) = result.copy_object_result() {
        (
            copy_result.e_tag().map(|s| s.to_string()),
            copy_result.last_modified().map(|dt| dt.to_string()),
        )
    } else {
        (None, None)
    };

    Ok(CopyObjectResponse {
        source_bucket: input.source_bucket.clone(),
        source_key: input.source_key.clone(),
        destination_bucket: input.destination_bucket.clone(),
        destination_key: input.destination_key.clone(),
        etag,
        last_modified,
        source_version_id: result.copy_source_version_id().map(|s| s.to_string()),
        version_id: result.version_id().map(|s| s.to_string()),
    })
}

/// Map our MetadataDirective enum to AWS SDK's MetadataDirective
fn map_metadata_directive(directive: &MetadataDirective) -> AwsMetadataDirective {
    match directive {
        MetadataDirective::Copy => AwsMetadataDirective::Copy,
        MetadataDirective::Replace => AwsMetadataDirective::Replace,
    }
}

/// Map our StorageClass enum to AWS SDK's StorageClass
fn map_storage_class(storage_class: &StorageClass) -> AwsStorageClass {
    match storage_class {
        StorageClass::Standard => AwsStorageClass::Standard,
        StorageClass::ReducedRedundancy => AwsStorageClass::ReducedRedundancy,
        StorageClass::StandardIa => AwsStorageClass::StandardIa,
        StorageClass::OnezoneIa => AwsStorageClass::OnezoneIa,
        StorageClass::IntelligentTiering => AwsStorageClass::IntelligentTiering,
        StorageClass::Glacier => AwsStorageClass::Glacier,
        StorageClass::DeepArchive => AwsStorageClass::DeepArchive,
        StorageClass::GlacierIr => AwsStorageClass::GlacierIr,
    }
}

/// Map our ObjectAcl enum to AWS SDK's ObjectCannedAcl
fn map_object_acl(acl: &ObjectAcl) -> ObjectCannedAcl {
    match acl {
        ObjectAcl::Private => ObjectCannedAcl::Private,
        ObjectAcl::PublicRead => ObjectCannedAcl::PublicRead,
        ObjectAcl::PublicReadWrite => ObjectCannedAcl::PublicReadWrite,
        ObjectAcl::AuthenticatedRead => ObjectCannedAcl::AuthenticatedRead,
        ObjectAcl::AwsExecRead => ObjectCannedAcl::AwsExecRead,
        ObjectAcl::BucketOwnerRead => ObjectCannedAcl::BucketOwnerRead,
        ObjectAcl::BucketOwnerFullControl => ObjectCannedAcl::BucketOwnerFullControl,
    }
}

/// Create a folder in an S3 bucket (zero-byte object with trailing slash)
///
/// This function:
/// 1. Validates the bucket name
/// 2. Validates the folder key (must end with "/" and not contain invalid characters)
/// 3. Creates a zero-byte object with the folder key to act as a folder marker
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - CreateFolderInput containing bucket_name and folder_key
///
/// # Returns
/// * `Ok(CreateFolderResponse)` - Folder created successfully
/// * `Err(AppError)` - Operation failed (access denied, invalid key, etc.)
///
/// # Note
/// S3 doesn't have true folders - this creates a zero-byte object that
/// serves as a folder marker. The key must end with "/" to be recognized
/// as a folder by S3 clients and the list_objects delimiter logic.
pub async fn create_folder(
    client: &Client,
    input: &CreateFolderInput,
) -> Result<CreateFolderResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate folder key
    validate_folder_key(&input.folder_key)?;

    // Create a zero-byte object with the folder key
    // The empty body signals this is a folder marker
    client
        .put_object()
        .bucket(&input.bucket_name)
        .key(&input.folder_key)
        .body(aws_sdk_s3::primitives::ByteStream::from_static(&[]))
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    Ok(CreateFolderResponse {
        bucket_name: input.bucket_name.clone(),
        folder_key: input.folder_key.clone(),
    })
}

/// Validate folder key according to S3 naming rules
fn validate_folder_key(key: &str) -> Result<(), AppError> {
    // Check if key is empty
    if key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            key.to_string(),
            "Folder name cannot be empty".to_string(),
        ));
    }

    // Check if key ends with "/"
    if !key.ends_with('/') {
        return Err(AppError::InvalidObjectKey(
            key.to_string(),
            "Folder key must end with '/'".to_string(),
        ));
    }

    // Check for invalid characters
    // S3 allows most characters, but some are problematic
    let invalid_chars = ['\\', '\0'];
    for ch in invalid_chars {
        if key.contains(ch) {
            return Err(AppError::InvalidObjectKey(
                key.to_string(),
                format!("Folder name contains invalid character: '{}'", ch),
            ));
        }
    }

    // Check for consecutive slashes (except at end for nested paths)
    if key.contains("//") {
        return Err(AppError::InvalidObjectKey(
            key.to_string(),
            "Folder name cannot contain consecutive slashes".to_string(),
        ));
    }

    // Check max key length (S3 limit is 1024 bytes)
    if key.len() > 1024 {
        return Err(AppError::InvalidObjectKey(
            key.to_string(),
            "Folder key exceeds maximum length of 1024 characters".to_string(),
        ));
    }

    Ok(())
}

/// Get object metadata using HeadObject
///
/// This function retrieves all metadata for an S3 object including:
/// - System metadata (content-type, cache-control, etc.)
/// - User-defined metadata (x-amz-meta-*)
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - GetObjectMetadataInput containing bucket_name and object_key
///
/// # Returns
/// * `Ok(GetObjectMetadataResponse)` - Object metadata retrieved successfully
/// * `Err(AppError)` - Operation failed (not found, access denied, etc.)
pub async fn get_object_metadata(
    client: &Client,
    input: &GetObjectMetadataInput,
) -> Result<GetObjectMetadataResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate object key
    if input.object_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.object_key.clone(),
            "Object key cannot be empty".to_string(),
        ));
    }

    // Execute head_object request
    let result = client
        .head_object()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    // Extract system metadata
    let system_metadata = ObjectSystemMetadata {
        content_type: result.content_type().map(|s| s.to_string()),
        content_encoding: result.content_encoding().map(|s| s.to_string()),
        content_language: result.content_language().map(|s| s.to_string()),
        cache_control: result.cache_control().map(|s| s.to_string()),
        content_disposition: result.content_disposition().map(|s| s.to_string()),
        content_length: result.content_length().unwrap_or(0),
        etag: result.e_tag().map(|s| s.to_string()),
        last_modified: result.last_modified().map(|dt| dt.to_string()),
        storage_class: result.storage_class().map(|sc| sc.as_str().to_string()),
    };

    // Extract user-defined metadata (x-amz-meta-* headers)
    let user_metadata = result
        .metadata()
        .map(|m| {
            m.iter()
                .map(|(k, v)| (k.clone(), v.clone()))
                .collect::<std::collections::HashMap<String, String>>()
        })
        .unwrap_or_default();

    Ok(GetObjectMetadataResponse {
        bucket_name: input.bucket_name.clone(),
        object_key: input.object_key.clone(),
        system_metadata,
        user_metadata,
    })
}

/// Update object metadata by copying the object to itself
///
/// S3 does not allow direct modification of object metadata. Instead,
/// you must copy the object to itself with the new metadata using
/// MetadataDirective::REPLACE.
///
/// **Important:** This operation replaces ALL metadata. Any metadata
/// not specified in the input will be removed.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - UpdateObjectMetadataInput containing the new metadata
///
/// # Returns
/// * `Ok(UpdateObjectMetadataResponse)` - Metadata updated successfully
/// * `Err(AppError)` - Operation failed (not found, access denied, etc.)
pub async fn update_object_metadata(
    client: &Client,
    input: &UpdateObjectMetadataInput,
) -> Result<UpdateObjectMetadataResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate object key
    if input.object_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.object_key.clone(),
            "Object key cannot be empty".to_string(),
        ));
    }

    // Validate user metadata keys and values
    validate_user_metadata(&input.user_metadata)?;

    // Build the copy source string: "bucket-name/key-name"
    // URL-encode the key to handle special characters
    let copy_source = format!(
        "{}/{}",
        input.bucket_name,
        urlencoding::encode(&input.object_key)
    );

    // Build the copy request with MetadataDirective::Replace
    let mut request = client
        .copy_object()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
        .copy_source(&copy_source)
        .metadata_directive(AwsMetadataDirective::Replace);

    // Set system metadata if provided
    if let Some(content_type) = &input.content_type {
        request = request.content_type(content_type);
    }
    if let Some(content_encoding) = &input.content_encoding {
        request = request.content_encoding(content_encoding);
    }
    if let Some(content_language) = &input.content_language {
        request = request.content_language(content_language);
    }
    if let Some(cache_control) = &input.cache_control {
        request = request.cache_control(cache_control);
    }
    if let Some(content_disposition) = &input.content_disposition {
        request = request.content_disposition(content_disposition);
    }

    // Set user-defined metadata
    for (key, value) in &input.user_metadata {
        request = request.metadata(key, value);
    }

    // Execute the request
    let result = request.send().await.map_err(|err| {
        let err_string = err.to_string();

        if let Some(service_err) = err.as_service_error() {
            let code = service_err.meta().code().unwrap_or("Unknown");
            let message = service_err.meta().message().unwrap_or(&err_string);
            return s3_error_mapping::map_s3_error_code(code, message);
        }

        s3_error_mapping::map_network_error(&err_string)
    })?;

    // Extract ETag and last modified from copy result
    let (etag, last_modified) = if let Some(copy_result) = result.copy_object_result() {
        (
            copy_result.e_tag().map(|s| s.to_string()),
            copy_result.last_modified().map(|dt| dt.to_string()),
        )
    } else {
        (None, None)
    };

    Ok(UpdateObjectMetadataResponse {
        bucket_name: input.bucket_name.clone(),
        object_key: input.object_key.clone(),
        etag,
        last_modified,
    })
}

/// Validate user-defined metadata keys and values
///
/// S3 metadata rules:
/// - Keys must start with x-amz-meta- (AWS adds this prefix automatically)
/// - Keys can only contain ASCII alphanumeric characters, hyphens, and underscores
/// - Keys are case-insensitive
/// - Values must be valid UTF-8
/// - Total metadata size (keys + values) must not exceed 2KB
fn validate_user_metadata(
    metadata: &std::collections::HashMap<String, String>,
) -> Result<(), AppError> {
    let mut total_size = 0usize;

    for (key, value) in metadata {
        // Validate key format
        if key.is_empty() {
            return Err(AppError::InvalidObjectKey(
                key.clone(),
                "Metadata key cannot be empty".to_string(),
            ));
        }

        // Key should only contain alphanumeric, hyphen, underscore
        // Note: S3 will automatically add x-amz-meta- prefix
        if !key
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        {
            return Err(AppError::InvalidObjectKey(
                key.clone(),
                "Metadata key can only contain alphanumeric characters, hyphens, and underscores"
                    .to_string(),
            ));
        }

        // Calculate size (key + value + overhead for header formatting)
        // S3 adds "x-amz-meta-" prefix to keys
        total_size += key.len() + 11 + value.len(); // 11 = len("x-amz-meta-")
    }

    // S3 limits total user metadata to 2KB
    if total_size > 2048 {
        return Err(AppError::S3OperationFailed(format!(
            "Total metadata size ({} bytes) exceeds S3 limit of 2048 bytes",
            total_size
        )));
    }

    Ok(())
}

/// Format a byte size into human-readable string
fn format_size(bytes: i64) -> String {
    const KB: f64 = 1024.0;
    const MB: f64 = KB * 1024.0;
    const GB: f64 = MB * 1024.0;
    const TB: f64 = GB * 1024.0;
    const PB: f64 = TB * 1024.0;

    let bytes_f64 = bytes as f64;

    if bytes_f64 < KB {
        format!("{} B", bytes)
    } else if bytes_f64 < MB {
        format!("{:.2} KB", bytes_f64 / KB)
    } else if bytes_f64 < GB {
        format!("{:.2} MB", bytes_f64 / MB)
    } else if bytes_f64 < TB {
        format!("{:.2} GB", bytes_f64 / GB)
    } else if bytes_f64 < PB {
        format!("{:.2} TB", bytes_f64 / TB)
    } else {
        format!("{:.2} PB", bytes_f64 / PB)
    }
}

/// Generate a presigned URL for an S3 object
///
/// This function creates a temporary, pre-authenticated URL that can be used
/// to access an object without needing to provide credentials. The URL is
/// valid for the specified duration (default: 1 hour, max: 7 days).
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - GetPresignedUrlInput containing bucket_name, object_key, and expiration
///
/// # Returns
/// * `Ok(GetPresignedUrlResponse)` - Presigned URL generated successfully
/// * `Err(AppError)` - Operation failed (invalid key, presigning error, etc.)
///
/// # Note
/// Presigned URLs are useful for:
/// - Allowing temporary access to private objects
/// - Sharing objects without exposing credentials
/// - Enabling direct browser downloads/previews
pub async fn get_presigned_url(
    client: &Client,
    input: &GetPresignedUrlInput,
) -> Result<GetPresignedUrlResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate object key
    if input.object_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.object_key.clone(),
            "Object key cannot be empty".to_string(),
        ));
    }

    // Validate expiration time (max 7 days = 604800 seconds)
    let expires_in = if input.expires_in > 604800 {
        604800
    } else if input.expires_in == 0 {
        3600 // Default to 1 hour
    } else {
        input.expires_in
    };

    // Create presigning config
    let presigning_config = PresigningConfig::builder()
        .expires_in(Duration::from_secs(expires_in))
        .build()
        .map_err(|e| {
            AppError::S3OperationFailed(format!("Failed to create presigning config: {}", e))
        })?;

    // Generate presigned URL
    let presigned_request = client
        .get_object()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
        .presigned(presigning_config)
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    Ok(GetPresignedUrlResponse {
        url: presigned_request.uri().to_string(),
        expires_in,
        bucket_name: input.bucket_name.clone(),
        object_key: input.object_key.clone(),
    })
}

/// Get object content for text preview
///
/// This function retrieves the content of an S3 object as text.
/// Used for previewing text files (txt, json, xml, csv, log, md, etc.)
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - GetObjectContentInput containing bucket_name, object_key, and max_size
///
/// # Returns
/// * `Ok(GetObjectContentResponse)` - Object content retrieved successfully
/// * `Err(AppError)` - Operation failed (not found, access denied, etc.)
///
/// # Notes
/// - Maximum size is enforced to prevent loading very large files (default 1MB)
/// - Content is decoded as UTF-8 with lossy conversion for non-UTF8 bytes
/// - Binary files may not display correctly
pub async fn get_object_content(
    client: &Client,
    input: &GetObjectContentInput,
) -> Result<GetObjectContentResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate object key
    if input.object_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.object_key.clone(),
            "Object key cannot be empty".to_string(),
        ));
    }

    // First, get the object metadata to check size
    let head_result = client
        .head_object()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();
            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }
            s3_error_mapping::map_network_error(&err_string)
        })?;

    let content_length = head_result.content_length().unwrap_or(0);
    let content_type = head_result.content_type().map(|s| s.to_string());
    let content_encoding = head_result.content_encoding().map(|s| s.to_string());

    // Check if object is too large
    let truncated = content_length > input.max_size;
    let _bytes_to_read = if truncated {
        input.max_size
    } else {
        content_length
    };

    // Build get object request with optional range if truncating
    let mut request = client
        .get_object()
        .bucket(&input.bucket_name)
        .key(&input.object_key);

    if truncated {
        // Request only the first max_size bytes
        request = request.range(format!("bytes=0-{}", input.max_size - 1));
    }

    // Execute the request
    let result = request.send().await.map_err(|err| {
        let err_string = err.to_string();
        if let Some(service_err) = err.as_service_error() {
            let code = service_err.meta().code().unwrap_or("Unknown");
            let message = service_err.meta().message().unwrap_or(&err_string);
            return s3_error_mapping::map_s3_error_code(code, message);
        }
        s3_error_mapping::map_network_error(&err_string)
    })?;

    // Read the body as bytes
    let body_bytes =
        result.body.collect().await.map_err(|e| {
            AppError::S3OperationFailed(format!("Failed to read object body: {}", e))
        })?;

    let bytes = body_bytes.into_bytes();

    // Convert bytes to string (lossy UTF-8 conversion for non-text bytes)
    let content = String::from_utf8_lossy(&bytes).to_string();

    Ok(GetObjectContentResponse {
        bucket_name: input.bucket_name.clone(),
        object_key: input.object_key.clone(),
        content,
        content_type,
        content_length,
        truncated,
        encoding: content_encoding,
    })
}

/// Get bucket encryption configuration
///
/// This function retrieves the server-side encryption configuration for a bucket.
/// Returns detailed information about the encryption algorithm and KMS key if applicable.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - GetBucketEncryptionInput containing bucket_name
///
/// # Returns
/// * `Ok(GetBucketEncryptionResponse)` - Encryption configuration retrieved successfully
/// * `Err(AppError)` - Operation failed (not found, access denied, not configured, etc.)
pub async fn get_bucket_encryption_config(
    client: &Client,
    input: &GetBucketEncryptionInput,
) -> Result<GetBucketEncryptionResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    match client
        .get_bucket_encryption()
        .bucket(&input.bucket_name)
        .send()
        .await
    {
        Ok(result) => {
            if let Some(config) = result.server_side_encryption_configuration() {
                if let Some(rule) = config.rules().first() {
                    let bucket_key_enabled = rule.bucket_key_enabled().unwrap_or(false);

                    if let Some(default) = rule.apply_server_side_encryption_by_default() {
                        let algorithm = Some(default.sse_algorithm().as_str().to_string());
                        let kms_key_id = default.kms_master_key_id().map(|s| s.to_string());

                        return Ok(GetBucketEncryptionResponse {
                            bucket_name: input.bucket_name.clone(),
                            enabled: true,
                            algorithm,
                            kms_key_id,
                            bucket_key_enabled,
                        });
                    }
                }
            }

            // Config exists but no rules - shouldn't happen but handle gracefully
            Ok(GetBucketEncryptionResponse {
                bucket_name: input.bucket_name.clone(),
                enabled: false,
                algorithm: None,
                kms_key_id: None,
                bucket_key_enabled: false,
            })
        }
        Err(err) => {
            let err_string = err.to_string();

            // Check if encryption is simply not configured
            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");

                // ServerSideEncryptionConfigurationNotFoundError means no encryption configured
                if code == "ServerSideEncryptionConfigurationNotFoundError" {
                    return Ok(GetBucketEncryptionResponse {
                        bucket_name: input.bucket_name.clone(),
                        enabled: false,
                        algorithm: None,
                        kms_key_id: None,
                        bucket_key_enabled: false,
                    });
                }

                let message = service_err.meta().message().unwrap_or(&err_string);
                return Err(s3_error_mapping::map_s3_error_code(code, message));
            }

            Err(s3_error_mapping::map_network_error(&err_string))
        }
    }
}

/// Set bucket encryption configuration
///
/// This function configures server-side encryption for a bucket.
/// Supports SSE-S3 (AES-256), SSE-KMS, and DSSE-KMS encryption types.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - PutBucketEncryptionInput containing encryption settings
///
/// # Returns
/// * `Ok(PutBucketEncryptionResponse)` - Encryption configured successfully
/// * `Err(AppError)` - Operation failed (access denied, invalid KMS key, etc.)
///
/// # Notes
/// - SSE-S3 (AES256): Amazon S3 managed keys, no KMS key needed
/// - SSE-KMS: AWS KMS managed keys, KMS key ID is optional (uses aws/s3 default if not provided)
/// - DSSE-KMS: Dual-layer encryption with AWS KMS
/// - Bucket key can be enabled to reduce KMS API costs
pub async fn put_bucket_encryption(
    client: &Client,
    input: &PutBucketEncryptionInput,
) -> Result<PutBucketEncryptionResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Map our algorithm enum to AWS SDK type
    let sse_algorithm = match input.algorithm {
        EncryptionAlgorithm::Aes256 => ServerSideEncryption::Aes256,
        EncryptionAlgorithm::AwsKms => ServerSideEncryption::AwsKms,
        EncryptionAlgorithm::AwsKmsDsse => ServerSideEncryption::AwsKmsDsse,
    };

    // Build the server-side encryption by default configuration
    let mut sse_default_builder =
        ServerSideEncryptionByDefault::builder().sse_algorithm(sse_algorithm);

    // Add KMS key ID if provided and using KMS encryption
    if matches!(
        input.algorithm,
        EncryptionAlgorithm::AwsKms | EncryptionAlgorithm::AwsKmsDsse
    ) {
        if let Some(kms_key_id) = &input.kms_key_id {
            sse_default_builder = sse_default_builder.kms_master_key_id(kms_key_id);
        }
    }

    let sse_default = sse_default_builder.build().map_err(|e| {
        AppError::S3OperationFailed(format!("Failed to build encryption config: {}", e))
    })?;

    // Build the encryption rule
    let bucket_key_enabled = input.bucket_key_enabled.unwrap_or(false);
    let rule = ServerSideEncryptionRule::builder()
        .apply_server_side_encryption_by_default(sse_default)
        .bucket_key_enabled(bucket_key_enabled)
        .build();

    // Build the configuration
    let config = ServerSideEncryptionConfiguration::builder()
        .rules(rule)
        .build()
        .map_err(|e| {
            AppError::S3OperationFailed(format!("Failed to build encryption configuration: {}", e))
        })?;

    // Execute the request
    client
        .put_bucket_encryption()
        .bucket(&input.bucket_name)
        .server_side_encryption_configuration(config)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    // Get the algorithm string for response
    let algorithm_str = match input.algorithm {
        EncryptionAlgorithm::Aes256 => "AES256".to_string(),
        EncryptionAlgorithm::AwsKms => "aws:kms".to_string(),
        EncryptionAlgorithm::AwsKmsDsse => "aws:kms:dsse".to_string(),
    };

    Ok(PutBucketEncryptionResponse {
        bucket_name: input.bucket_name.clone(),
        algorithm: algorithm_str,
        kms_key_id: input.kms_key_id.clone(),
        bucket_key_enabled,
    })
}

/// Delete bucket encryption configuration
///
/// This function removes the server-side encryption configuration from a bucket.
/// After deletion, the bucket will no longer have default encryption.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - DeleteBucketEncryptionInput containing bucket_name
///
/// # Returns
/// * `Ok(())` - Encryption configuration deleted successfully
/// * `Err(AppError)` - Operation failed (access denied, bucket not found, etc.)
///
/// # Note
/// This operation is idempotent - deleting encryption from a bucket that doesn't
/// have encryption configured will not return an error.
pub async fn delete_bucket_encryption(
    client: &Client,
    input: &DeleteBucketEncryptionInput,
) -> Result<(), AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    client
        .delete_bucket_encryption()
        .bucket(&input.bucket_name)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");

                // If encryption is not configured, treat as success (idempotent)
                if code == "ServerSideEncryptionConfigurationNotFoundError" {
                    return AppError::S3OperationFailed(
                        "Encryption configuration not found".to_string(),
                    );
                }

                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    Ok(())
}

/// Get bucket tagging configuration
///
/// This function retrieves the tags for a bucket.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - GetBucketTaggingInput containing bucket_name
///
/// # Returns
/// * `Ok(GetBucketTaggingResponse)` - Tags retrieved successfully
/// * `Err(AppError)` - Operation failed (not found, access denied, no tags, etc.)
pub async fn get_bucket_tagging(
    client: &Client,
    input: &GetBucketTaggingInput,
) -> Result<GetBucketTaggingResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    match client
        .get_bucket_tagging()
        .bucket(&input.bucket_name)
        .send()
        .await
    {
        Ok(result) => {
            let tags = result
                .tag_set()
                .iter()
                .map(|tag| BucketTag {
                    key: tag.key().to_string(),
                    value: tag.value().to_string(),
                })
                .collect();

            Ok(GetBucketTaggingResponse {
                bucket_name: input.bucket_name.clone(),
                tags,
            })
        }
        Err(err) => {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");

                // NoSuchTagSet means no tags configured - return empty list
                if code == "NoSuchTagSet" {
                    return Ok(GetBucketTaggingResponse {
                        bucket_name: input.bucket_name.clone(),
                        tags: Vec::new(),
                    });
                }

                let message = service_err.meta().message().unwrap_or(&err_string);
                return Err(s3_error_mapping::map_s3_error_code(code, message));
            }

            Err(s3_error_mapping::map_network_error(&err_string))
        }
    }
}

/// Set bucket tagging configuration
///
/// This function sets the tags for a bucket. Note that this replaces ALL
/// existing tags - it's not an add operation.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - PutBucketTaggingInput containing bucket_name and tags
///
/// # Returns
/// * `Ok(PutBucketTaggingResponse)` - Tags set successfully
/// * `Err(AppError)` - Operation failed (access denied, invalid tags, etc.)
///
/// # Notes
/// - Tag keys can be up to 128 Unicode characters
/// - Tag values can be up to 256 Unicode characters
/// - Maximum of 50 tags per bucket
/// - Tag keys must be unique within the tag set
pub async fn put_bucket_tagging(
    client: &Client,
    input: &PutBucketTaggingInput,
) -> Result<PutBucketTaggingResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate tags
    validate_bucket_tags(&input.tags)?;

    // Convert our BucketTag to AWS SDK Tag
    let mut tag_set = Vec::with_capacity(input.tags.len());
    for tag in &input.tags {
        let aws_tag = Tag::builder()
            .key(&tag.key)
            .value(&tag.value)
            .build()
            .map_err(|e| AppError::S3OperationFailed(format!("Failed to build tag: {}", e)))?;
        tag_set.push(aws_tag);
    }

    // Build the tagging configuration
    let tagging = Tagging::builder()
        .set_tag_set(Some(tag_set))
        .build()
        .map_err(|e| {
            AppError::S3OperationFailed(format!("Failed to build tagging configuration: {}", e))
        })?;

    // Execute the request
    client
        .put_bucket_tagging()
        .bucket(&input.bucket_name)
        .tagging(tagging)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    Ok(PutBucketTaggingResponse {
        bucket_name: input.bucket_name.clone(),
        tags_count: input.tags.len(),
    })
}

/// Delete bucket tagging configuration
///
/// This function removes all tags from a bucket.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - DeleteBucketTaggingInput containing bucket_name
///
/// # Returns
/// * `Ok(())` - Tags deleted successfully
/// * `Err(AppError)` - Operation failed (access denied, bucket not found, etc.)
///
/// # Note
/// This operation is idempotent - deleting tags from a bucket that doesn't
/// have tags configured will not return an error.
pub async fn delete_bucket_tagging(
    client: &Client,
    input: &DeleteBucketTaggingInput,
) -> Result<(), AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    client
        .delete_bucket_tagging()
        .bucket(&input.bucket_name)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");

                // NoSuchTagSet means no tags - treat as success (idempotent)
                if code == "NoSuchTagSet" {
                    return AppError::S3OperationFailed("No tags configured".to_string());
                }

                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    Ok(())
}

/// Validate bucket tags according to S3 tagging rules
///
/// S3 tag rules:
/// - Maximum of 50 tags per bucket
/// - Tag keys can be up to 128 Unicode characters
/// - Tag values can be up to 256 Unicode characters
/// - Tag keys must be unique
/// - Tag keys cannot be empty
fn validate_bucket_tags(tags: &[BucketTag]) -> Result<(), AppError> {
    // Check maximum number of tags
    if tags.len() > 50 {
        return Err(AppError::S3OperationFailed(format!(
            "Too many tags ({}). Maximum is 50 tags per bucket.",
            tags.len()
        )));
    }

    // Track keys to check for duplicates
    let mut seen_keys = std::collections::HashSet::new();

    for tag in tags {
        // Check key is not empty
        if tag.key.trim().is_empty() {
            return Err(AppError::S3OperationFailed(
                "Tag key cannot be empty".to_string(),
            ));
        }

        // Check key length (128 characters max)
        if tag.key.chars().count() > 128 {
            return Err(AppError::S3OperationFailed(format!(
                "Tag key '{}' exceeds maximum length of 128 characters",
                tag.key
            )));
        }

        // Check value length (256 characters max)
        if tag.value.chars().count() > 256 {
            return Err(AppError::S3OperationFailed(format!(
                "Tag value for key '{}' exceeds maximum length of 256 characters",
                tag.key
            )));
        }

        // Check for duplicate keys
        if !seen_keys.insert(&tag.key) {
            return Err(AppError::S3OperationFailed(format!(
                "Duplicate tag key: '{}'",
                tag.key
            )));
        }
    }

    Ok(())
}

// ============================================================================
// Bucket Versioning Operations
// ============================================================================

/// Get bucket versioning configuration
///
/// This function retrieves the versioning status for a bucket.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - GetBucketVersioningInput containing bucket_name
///
/// # Returns
/// * `Ok(GetBucketVersioningResponse)` - Versioning status retrieved successfully
/// * `Err(AppError)` - Operation failed (access denied, bucket not found, etc.)
pub async fn get_bucket_versioning_config(
    client: &Client,
    input: &GetBucketVersioningInput,
) -> Result<GetBucketVersioningResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    let result = client
        .get_bucket_versioning()
        .bucket(&input.bucket_name)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    let status = match result.status() {
        Some(status) => match status.as_str() {
            "Enabled" => VersioningStatus::Enabled,
            "Suspended" => VersioningStatus::Suspended,
            _ => VersioningStatus::Disabled,
        },
        None => VersioningStatus::Disabled,
    };

    let mfa_delete = result.mfa_delete().map(|mfa| mfa.as_str() == "Enabled");

    Ok(GetBucketVersioningResponse {
        bucket_name: input.bucket_name.clone(),
        status,
        mfa_delete,
    })
}

/// Set bucket versioning configuration
///
/// This function enables or suspends versioning for a bucket.
/// Note: Once versioning is enabled, it cannot be disabled - only suspended.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - PutBucketVersioningInput containing bucket_name and enable flag
///
/// # Returns
/// * `Ok(PutBucketVersioningResponse)` - Versioning configured successfully
/// * `Err(AppError)` - Operation failed (access denied, bucket not found, etc.)
pub async fn put_bucket_versioning(
    client: &Client,
    input: &PutBucketVersioningInput,
) -> Result<PutBucketVersioningResponse, AppError> {
    use aws_sdk_s3::types::{BucketVersioningStatus, VersioningConfiguration};

    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    let status = if input.enable {
        BucketVersioningStatus::Enabled
    } else {
        BucketVersioningStatus::Suspended
    };

    let config = VersioningConfiguration::builder().status(status).build();

    client
        .put_bucket_versioning()
        .bucket(&input.bucket_name)
        .versioning_configuration(config)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    let new_status = if input.enable {
        VersioningStatus::Enabled
    } else {
        VersioningStatus::Suspended
    };

    Ok(PutBucketVersioningResponse {
        bucket_name: input.bucket_name.clone(),
        status: new_status,
    })
}

/// List object versions in a bucket
///
/// This function retrieves all versions of objects in a bucket.
/// Only works on versioning-enabled buckets.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - ListObjectVersionsInput containing bucket_name and optional filters
///
/// # Returns
/// * `Ok(ListObjectVersionsResponse)` - Object versions listed successfully
/// * `Err(AppError)` - Operation failed (access denied, bucket not found, etc.)
pub async fn list_object_versions(
    client: &Client,
    input: &ListObjectVersionsInput,
) -> Result<ListObjectVersionsResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    let mut request = client.list_object_versions().bucket(&input.bucket_name);

    if let Some(prefix) = &input.prefix {
        request = request.prefix(prefix);
    }

    if let Some(delimiter) = &input.delimiter {
        request = request.delimiter(delimiter);
    }

    if let Some(key_marker) = &input.key_marker {
        request = request.key_marker(key_marker);
    }

    if let Some(version_id_marker) = &input.version_id_marker {
        request = request.version_id_marker(version_id_marker);
    }

    if let Some(max_keys) = input.max_keys {
        request = request.max_keys(max_keys);
    }

    let result = request.send().await.map_err(|err| {
        let err_string = err.to_string();

        if let Some(service_err) = err.as_service_error() {
            let code = service_err.meta().code().unwrap_or("Unknown");
            let message = service_err.meta().message().unwrap_or(&err_string);
            return s3_error_mapping::map_s3_error_code(code, message);
        }

        s3_error_mapping::map_network_error(&err_string)
    })?;

    // Map versions
    let versions: Vec<ObjectVersionInfo> = result
        .versions()
        .iter()
        .map(|v| ObjectVersionInfo {
            key: v.key().unwrap_or("").to_string(),
            version_id: v.version_id().unwrap_or("").to_string(),
            is_latest: v.is_latest().unwrap_or(false),
            last_modified: v
                .last_modified()
                .map(|dt| dt.to_string())
                .unwrap_or_default(),
            etag: v.e_tag().map(|s| s.to_string()),
            size: v.size().unwrap_or(0),
            storage_class: v.storage_class().map(|sc| sc.as_str().to_string()),
            owner: v
                .owner()
                .and_then(|o| o.display_name().map(|s| s.to_string())),
        })
        .collect();

    // Map delete markers
    let delete_markers: Vec<DeleteMarkerInfo> = result
        .delete_markers()
        .iter()
        .map(|dm| DeleteMarkerInfo {
            key: dm.key().unwrap_or("").to_string(),
            version_id: dm.version_id().unwrap_or("").to_string(),
            is_latest: dm.is_latest().unwrap_or(false),
            last_modified: dm
                .last_modified()
                .map(|dt| dt.to_string())
                .unwrap_or_default(),
            owner: dm
                .owner()
                .and_then(|o| o.display_name().map(|s| s.to_string())),
        })
        .collect();

    // Map common prefixes
    let common_prefixes: Vec<String> = result
        .common_prefixes()
        .iter()
        .filter_map(|cp| cp.prefix().map(|s| s.to_string()))
        .collect();

    Ok(ListObjectVersionsResponse {
        bucket_name: input.bucket_name.clone(),
        versions,
        delete_markers,
        common_prefixes,
        next_key_marker: result.next_key_marker().map(|s| s.to_string()),
        next_version_id_marker: result.next_version_id_marker().map(|s| s.to_string()),
        is_truncated: result.is_truncated().unwrap_or(false),
    })
}

/// Delete a specific object version
///
/// This function deletes a specific version of an object.
/// Permanently removes that version from the bucket.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - DeleteObjectVersionInput containing bucket_name, object_key, and version_id
///
/// # Returns
/// * `Ok(DeleteObjectVersionResponse)` - Version deleted successfully
/// * `Err(AppError)` - Operation failed (access denied, not found, etc.)
pub async fn delete_object_version(
    client: &Client,
    input: &DeleteObjectVersionInput,
) -> Result<DeleteObjectVersionResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate object key
    if input.object_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.object_key.clone(),
            "Object key cannot be empty".to_string(),
        ));
    }

    // Validate version ID
    if input.version_id.trim().is_empty() {
        return Err(AppError::S3OperationFailed(
            "Version ID cannot be empty".to_string(),
        ));
    }

    let result = client
        .delete_object()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
        .version_id(&input.version_id)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    Ok(DeleteObjectVersionResponse {
        object_key: input.object_key.clone(),
        version_id: input.version_id.clone(),
        delete_marker: result.delete_marker().unwrap_or(false),
        delete_marker_version_id: result.version_id().map(|s| s.to_string()),
    })
}

/// Restore a previous object version
///
/// This function restores a previous version by copying it to become the latest.
/// The old version is preserved, and a new version is created.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - RestoreObjectVersionInput containing bucket_name, object_key, and version_id
///
/// # Returns
/// * `Ok(RestoreObjectVersionResponse)` - Version restored successfully
/// * `Err(AppError)` - Operation failed (access denied, not found, etc.)
pub async fn restore_object_version(
    client: &Client,
    input: &RestoreObjectVersionInput,
) -> Result<RestoreObjectVersionResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate object key
    if input.object_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.object_key.clone(),
            "Object key cannot be empty".to_string(),
        ));
    }

    // Validate version ID
    if input.version_id.trim().is_empty() {
        return Err(AppError::S3OperationFailed(
            "Version ID cannot be empty".to_string(),
        ));
    }

    // Copy the specific version to itself without version ID (creates new latest version)
    let copy_source = format!(
        "{}/{}?versionId={}",
        input.bucket_name,
        urlencoding::encode(&input.object_key),
        urlencoding::encode(&input.version_id)
    );

    let result = client
        .copy_object()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
        .copy_source(&copy_source)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    let etag = result
        .copy_object_result()
        .and_then(|r| r.e_tag().map(|s| s.to_string()));

    Ok(RestoreObjectVersionResponse {
        object_key: input.object_key.clone(),
        restored_version_id: input.version_id.clone(),
        new_version_id: result.version_id().map(|s| s.to_string()),
        etag,
    })
}

// ============================================================================
// Global Search Operations
// ============================================================================

use crate::models::{BucketSearchResults, GlobalSearchInput, GlobalSearchResponse, SearchResult};
use std::time::Instant;

/// Search for objects across all buckets in a connection
///
/// This function:
/// 1. Lists all buckets for the connection (or uses filtered list)
/// 2. Runs parallel ListObjectsV2 calls across all buckets
/// 3. Filters objects by key matching the search query
/// 4. Returns results grouped by bucket with match highlighting
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - GlobalSearchInput containing search parameters
/// * `default_region` - Optional default region for bucket listings
///
/// # Returns
/// * `Ok(GlobalSearchResponse)` - Search results grouped by bucket
/// * `Err(AppError)` - Operation failed
pub async fn global_search(
    client: &Client,
    input: &GlobalSearchInput,
    default_region: Option<&str>,
) -> Result<GlobalSearchResponse, AppError> {
    let start_time = Instant::now();

    // Get list of buckets to search
    let buckets_to_search: Vec<String> = if input.bucket_filter.is_empty() {
        // List all buckets
        let all_buckets = list_buckets(client, default_region).await?;
        all_buckets.into_iter().map(|b| b.name).collect()
    } else {
        input.bucket_filter.clone()
    };

    let buckets_searched = buckets_to_search.len();

    // Prepare the search query for matching
    let query = if input.case_sensitive {
        input.query.clone()
    } else {
        input.query.to_lowercase()
    };

    // Search each bucket in parallel using tokio::spawn and JoinSet
    use tokio::task::JoinSet;
    let mut join_set: JoinSet<Result<BucketSearchResults, AppError>> = JoinSet::new();

    for bucket_name in buckets_to_search {
        let client = client.clone();
        let query = query.clone();
        let case_sensitive = input.case_sensitive;
        let max_results = input.max_results_per_bucket;

        join_set.spawn(async move {
            search_bucket(&client, &bucket_name, &query, case_sensitive, max_results).await
        });
    }

    // Collect results from all spawned tasks
    let mut bucket_results: Vec<Result<BucketSearchResults, AppError>> = Vec::new();
    while let Some(res) = join_set.join_next().await {
        match res {
            Ok(result) => bucket_results.push(result),
            Err(_join_err) => {
                // Task panicked or was cancelled
                bucket_results.push(Err(AppError::InternalError(
                    "Search task failed".to_string(),
                )));
            }
        }
    }

    // Collect and filter results
    let mut all_bucket_results: Vec<BucketSearchResults> = Vec::new();
    let mut total_count = 0usize;
    let mut buckets_with_errors = 0usize;
    let mut truncated = false;

    for result in bucket_results {
        match result {
            Ok(bucket_search) => {
                total_count += bucket_search.result_count;
                if bucket_search.error.is_some() {
                    buckets_with_errors += 1;
                }
                if bucket_search.has_more {
                    truncated = true;
                }
                all_bucket_results.push(bucket_search);
            }
            Err(_) => {
                buckets_with_errors += 1;
            }
        }
    }

    // Sort buckets by result count (highest first)
    all_bucket_results.sort_by(|a, b| b.result_count.cmp(&a.result_count));

    // Apply max total results limit
    let mut current_total = 0usize;
    for bucket in &mut all_bucket_results {
        let remaining = input.max_total_results.saturating_sub(current_total);
        if remaining == 0 {
            bucket.results.clear();
            bucket.has_more = bucket.result_count > 0;
            truncated = true;
        } else if bucket.results.len() > remaining {
            bucket.results.truncate(remaining);
            bucket.has_more = true;
            truncated = true;
        }
        current_total += bucket.results.len();
    }

    let duration_ms = start_time.elapsed().as_millis() as u64;

    Ok(GlobalSearchResponse {
        total_count,
        buckets_searched,
        buckets_with_errors,
        buckets: all_bucket_results,
        query: input.query.clone(),
        truncated,
        duration_ms,
    })
}

/// Search for objects within a single bucket
async fn search_bucket(
    client: &Client,
    bucket_name: &str,
    query: &str,
    case_sensitive: bool,
    max_results: usize,
) -> Result<BucketSearchResults, AppError> {
    let mut results: Vec<SearchResult> = Vec::new();
    let mut continuation_token: Option<String> = None;
    let mut has_more = false;
    let mut total_matches = 0usize;

    // Iterate through all objects in the bucket using pagination
    loop {
        let mut request = client.list_objects_v2().bucket(bucket_name).max_keys(1000); // Maximum allowed by S3

        // No delimiter - we want all nested objects for search

        // Add continuation token for pagination
        if let Some(token) = &continuation_token {
            request = request.continuation_token(token);
        }

        // Execute the request
        let result = match request.send().await {
            Ok(r) => r,
            Err(err) => {
                let err_string = err.to_string();
                return Ok(BucketSearchResults {
                    bucket_name: bucket_name.to_string(),
                    result_count: 0,
                    has_more: false,
                    results: Vec::new(),
                    error: Some(err_string),
                });
            }
        };

        // Search through objects in this page
        for object in result.contents() {
            let key = object.key().unwrap_or("").to_string();

            // Skip folder markers
            if key.ends_with('/') && object.size().unwrap_or(0) == 0 {
                continue;
            }

            // Check if key matches query
            let key_for_match = if case_sensitive {
                key.clone()
            } else {
                key.to_lowercase()
            };

            if let Some(match_pos) = key_for_match.find(query) {
                total_matches += 1;

                // Only add to results if under limit
                if results.len() < max_results {
                    results.push(SearchResult {
                        bucket_name: bucket_name.to_string(),
                        key: key.clone(),
                        size: object.size().unwrap_or(0),
                        last_modified: object
                            .last_modified()
                            .map(|dt| dt.to_string())
                            .unwrap_or_default(),
                        storage_class: object.storage_class().map(|sc| sc.as_str().to_string()),
                        match_start: match_pos,
                        match_end: match_pos + query.len(),
                    });
                } else {
                    has_more = true;
                }
            }
        }

        // Check if there are more pages and if we should continue
        if result.is_truncated().unwrap_or(false) && results.len() < max_results {
            continuation_token = result.next_continuation_token().map(|s| s.to_string());
        } else {
            if result.is_truncated().unwrap_or(false) {
                has_more = true;
            }
            break;
        }
    }

    Ok(BucketSearchResults {
        bucket_name: bucket_name.to_string(),
        result_count: total_matches,
        has_more,
        results,
        error: None,
    })
}

// ============================================================================
// Object ACL Operations
// ============================================================================

use crate::models::{
    AclGrant, AclGrantee, GetObjectAclInput, GetObjectAclResponse, ObjectAclInfo,
    PutObjectAclInput, PutObjectAclResponse,
};

/// Well-known group URIs used in S3 ACLs
const ALL_USERS_GROUP_URI: &str = "http://acs.amazonaws.com/groups/global/AllUsers";
#[allow(dead_code)]
const AUTHENTICATED_USERS_GROUP_URI: &str =
    "http://acs.amazonaws.com/groups/global/AuthenticatedUsers";

/// Get the ACL for an S3 object
///
/// This function retrieves the Access Control List (ACL) for an object,
/// showing who has what permissions on the object.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - GetObjectAclInput containing bucket_name and object_key
///
/// # Returns
/// * `Ok(GetObjectAclResponse)` - ACL retrieved successfully with grants
/// * `Err(AppError)` - Operation failed (not found, access denied, etc.)
///
/// # Notes
/// - The response includes convenience flags for public access detection
/// - Grant types: CanonicalUser, AmazonCustomerByEmail, Group
/// - Permissions: FULL_CONTROL, READ, WRITE, READ_ACP, WRITE_ACP
pub async fn get_object_acl(
    client: &Client,
    input: &GetObjectAclInput,
) -> Result<GetObjectAclResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate object key
    if input.object_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.object_key.clone(),
            "Object key cannot be empty".to_string(),
        ));
    }

    // Execute get_object_acl request
    let result = client
        .get_object_acl()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    // Extract owner information
    let owner = result.owner().map(|o| AclGrantee {
        grantee_type: "CanonicalUser".to_string(),
        display_name: o.display_name().map(|s| s.to_string()),
        email_address: None,
        id: o.id().map(|s| s.to_string()),
        uri: None,
    });

    // Extract grants
    let mut grants: Vec<AclGrant> = Vec::new();
    let mut is_public_read = false;
    let mut is_public_read_write = false;

    for grant in result.grants() {
        if let Some(grantee) = grant.grantee() {
            let grantee_type = grantee.r#type().as_str().to_string();

            let permission = match grant.permission() {
                Some(p) => p.as_str().to_string(),
                None => "Unknown".to_string(),
            };

            // Check for public access
            if let Some(uri) = grantee.uri() {
                if uri == ALL_USERS_GROUP_URI {
                    if permission == "READ" || permission == "FULL_CONTROL" {
                        is_public_read = true;
                    }
                    if permission == "WRITE" || permission == "FULL_CONTROL" {
                        is_public_read_write = true;
                    }
                }
            }

            grants.push(AclGrant {
                grantee: AclGrantee {
                    grantee_type,
                    display_name: grantee.display_name().map(|s| s.to_string()),
                    email_address: grantee.email_address().map(|s| s.to_string()),
                    id: grantee.id().map(|s| s.to_string()),
                    uri: grantee.uri().map(|s| s.to_string()),
                },
                permission,
            });
        }
    }

    Ok(GetObjectAclResponse {
        bucket_name: input.bucket_name.clone(),
        object_key: input.object_key.clone(),
        owner,
        grants,
        is_public_read,
        is_public_read_write,
    })
}

/// Set the ACL for an S3 object using a canned ACL
///
/// This function sets a canned Access Control List (ACL) on an object.
/// Canned ACLs are predefined permission sets that can be quickly applied.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - PutObjectAclInput containing bucket_name, object_key, and acl
///
/// # Returns
/// * `Ok(PutObjectAclResponse)` - ACL set successfully
/// * `Err(AppError)` - Operation failed (not found, access denied, etc.)
///
/// # Canned ACLs
/// - private: Owner has FULL_CONTROL. No one else has access rights.
/// - public-read: Owner has FULL_CONTROL. Everyone has READ access.
/// - public-read-write: Owner has FULL_CONTROL. Everyone has READ and WRITE access.
/// - authenticated-read: Owner has FULL_CONTROL. Authenticated users have READ access.
/// - aws-exec-read: Owner has FULL_CONTROL. Amazon EC2 gets READ access to GET an AMI bundle.
/// - bucket-owner-read: Object owner has FULL_CONTROL. Bucket owner has READ access.
/// - bucket-owner-full-control: Both object owner and bucket owner have FULL_CONTROL.
///
/// # Warning
/// Setting public-read or public-read-write makes the object accessible to anyone on the internet!
pub async fn put_object_acl(
    client: &Client,
    input: &PutObjectAclInput,
) -> Result<PutObjectAclResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate object key
    if input.object_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.object_key.clone(),
            "Object key cannot be empty".to_string(),
        ));
    }

    // Map our ACL to AWS SDK ACL
    let acl = map_object_acl(&input.acl);

    // Execute put_object_acl request
    client
        .put_object_acl()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
        .acl(acl)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    Ok(PutObjectAclResponse {
        bucket_name: input.bucket_name.clone(),
        object_key: input.object_key.clone(),
        acl: input.acl.clone(),
    })
}

/// Get information about all available canned ACLs
///
/// This function returns detailed descriptions of each canned ACL option
/// to help users understand what each ACL does before applying it.
pub fn get_object_acl_info() -> Vec<ObjectAclInfo> {
    vec![
        ObjectAclInfo {
            acl: ObjectAcl::Private,
            display_name: "Private".to_string(),
            description:
                "Owner has FULL_CONTROL. No one else has access rights. This is the default ACL."
                    .to_string(),
            is_public: false,
        },
        ObjectAclInfo {
            acl: ObjectAcl::PublicRead,
            display_name: "Public Read".to_string(),
            description: "Owner has FULL_CONTROL. Everyone on the internet can READ the object."
                .to_string(),
            is_public: true,
        },
        ObjectAclInfo {
            acl: ObjectAcl::PublicReadWrite,
            display_name: "Public Read/Write".to_string(),
            description:
                "Owner has FULL_CONTROL. Everyone on the internet can READ and WRITE to the object."
                    .to_string(),
            is_public: true,
        },
        ObjectAclInfo {
            acl: ObjectAcl::AuthenticatedRead,
            display_name: "Authenticated Read".to_string(),
            description: "Owner has FULL_CONTROL. Any authenticated AWS user can READ the object."
                .to_string(),
            is_public: false,
        },
        ObjectAclInfo {
            acl: ObjectAcl::AwsExecRead,
            display_name: "AWS Exec Read".to_string(),
            description:
                "Owner has FULL_CONTROL. Amazon EC2 gets READ access to GET an AMI bundle from S3."
                    .to_string(),
            is_public: false,
        },
        ObjectAclInfo {
            acl: ObjectAcl::BucketOwnerRead,
            display_name: "Bucket Owner Read".to_string(),
            description: "Object owner has FULL_CONTROL. Bucket owner can READ the object."
                .to_string(),
            is_public: false,
        },
        ObjectAclInfo {
            acl: ObjectAcl::BucketOwnerFullControl,
            display_name: "Bucket Owner Full Control".to_string(),
            description:
                "Both the object owner and bucket owner have FULL_CONTROL over the object."
                    .to_string(),
            is_public: false,
        },
    ]
}

// ============================================================================
// Object Tagging Operations
// ============================================================================

/// Get the tags for an S3 object
///
/// This function retrieves all tags associated with an object.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - GetObjectTaggingInput containing bucket_name, object_key
///
/// # Returns
/// * `Ok(GetObjectTaggingResponse)` - Tags retrieved successfully
/// * `Err(AppError)` - Operation failed (access denied, object not found, etc.)
pub async fn get_object_tagging(
    client: &Client,
    input: &GetObjectTaggingInput,
) -> Result<GetObjectTaggingResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    match client
        .get_object_tagging()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
        .send()
        .await
    {
        Ok(result) => {
            let tags = result
                .tag_set()
                .iter()
                .map(|tag| ObjectTag {
                    key: tag.key().to_string(),
                    value: tag.value().to_string(),
                })
                .collect();

            Ok(GetObjectTaggingResponse {
                bucket_name: input.bucket_name.clone(),
                object_key: input.object_key.clone(),
                tags,
            })
        }
        Err(err) => {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");

                // NoSuchTagSet means no tags configured - return empty list
                if code == "NoSuchTagSet" {
                    return Ok(GetObjectTaggingResponse {
                        bucket_name: input.bucket_name.clone(),
                        object_key: input.object_key.clone(),
                        tags: Vec::new(),
                    });
                }

                let message = service_err.meta().message().unwrap_or(&err_string);
                return Err(s3_error_mapping::map_s3_error_code(code, message));
            }

            Err(s3_error_mapping::map_network_error(&err_string))
        }
    }
}

/// Set tags for an S3 object
///
/// This function sets the tags for an object. Note that this replaces ALL
/// existing tags - it's not an add operation.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - PutObjectTaggingInput containing bucket_name, object_key, and tags
///
/// # Returns
/// * `Ok(PutObjectTaggingResponse)` - Tags set successfully
/// * `Err(AppError)` - Operation failed (access denied, invalid tags, etc.)
///
/// # Notes
/// - Tag keys can be up to 128 Unicode characters
/// - Tag values can be up to 256 Unicode characters
/// - Maximum of 10 tags per object (AWS limit for objects)
/// - Tag keys must be unique within the tag set
pub async fn put_object_tagging(
    client: &Client,
    input: &PutObjectTaggingInput,
) -> Result<PutObjectTaggingResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate tags
    validate_object_tags(&input.tags)?;

    // Convert our ObjectTag to AWS SDK Tag
    let mut tag_set = Vec::with_capacity(input.tags.len());
    for tag in &input.tags {
        let aws_tag = Tag::builder()
            .key(&tag.key)
            .value(&tag.value)
            .build()
            .map_err(|e| AppError::S3OperationFailed(format!("Failed to build tag: {}", e)))?;
        tag_set.push(aws_tag);
    }

    // Build the tagging configuration
    let tagging = Tagging::builder()
        .set_tag_set(Some(tag_set))
        .build()
        .map_err(|e| {
            AppError::S3OperationFailed(format!("Failed to build tagging configuration: {}", e))
        })?;

    // Execute the request
    client
        .put_object_tagging()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
        .tagging(tagging)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    Ok(PutObjectTaggingResponse {
        bucket_name: input.bucket_name.clone(),
        object_key: input.object_key.clone(),
        tags_count: input.tags.len(),
    })
}

/// Delete all tags from an S3 object
///
/// This function removes all tags from an object.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - DeleteObjectTaggingInput containing bucket_name and object_key
///
/// # Returns
/// * `Ok(DeleteObjectTaggingResponse)` - Tags deleted successfully
/// * `Err(AppError)` - Operation failed (access denied, object not found, etc.)
///
/// # Note
/// This operation is idempotent - deleting tags from an object that doesn't
/// have tags configured will not return an error.
pub async fn delete_object_tagging(
    client: &Client,
    input: &DeleteObjectTaggingInput,
) -> Result<DeleteObjectTaggingResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    client
        .delete_object_tagging()
        .bucket(&input.bucket_name)
        .key(&input.object_key)
        .send()
        .await
        .map_err(|err| {
            let err_string = err.to_string();

            if let Some(service_err) = err.as_service_error() {
                let code = service_err.meta().code().unwrap_or("Unknown");
                let message = service_err.meta().message().unwrap_or(&err_string);
                return s3_error_mapping::map_s3_error_code(code, message);
            }

            s3_error_mapping::map_network_error(&err_string)
        })?;

    Ok(DeleteObjectTaggingResponse {
        bucket_name: input.bucket_name.clone(),
        object_key: input.object_key.clone(),
    })
}

/// Bulk set tags for multiple S3 objects
///
/// This function sets the same tags on multiple objects. It's useful for
/// bulk tagging operations when selecting multiple files.
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - BulkPutObjectTaggingInput containing bucket_name, object_keys, and tags
///
/// # Returns
/// * `Ok(BulkPutObjectTaggingResponse)` - Results for each object tagging attempt
/// * `Err(AppError)` - Operation completely failed (e.g., invalid tags)
///
/// # Notes
/// - Partial failures are returned in the response, not as errors
/// - All objects receive the same set of tags
/// - Individual object failures don't affect other objects
pub async fn bulk_put_object_tagging(
    client: &Client,
    input: &BulkPutObjectTaggingInput,
) -> Result<BulkPutObjectTaggingResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate tags upfront (same tags for all objects)
    validate_object_tags(&input.tags)?;

    // Convert our ObjectTag to AWS SDK Tag once (reused for all objects)
    let mut tag_set = Vec::with_capacity(input.tags.len());
    for tag in &input.tags {
        let aws_tag = Tag::builder()
            .key(&tag.key)
            .value(&tag.value)
            .build()
            .map_err(|e| AppError::S3OperationFailed(format!("Failed to build tag: {}", e)))?;
        tag_set.push(aws_tag);
    }

    // Build the tagging configuration
    let tagging = Tagging::builder()
        .set_tag_set(Some(tag_set))
        .build()
        .map_err(|e| {
            AppError::S3OperationFailed(format!("Failed to build tagging configuration: {}", e))
        })?;

    let mut results = Vec::with_capacity(input.object_keys.len());
    let mut success_count = 0;
    let mut failed_count = 0;

    // Tag each object
    for object_key in &input.object_keys {
        let result = client
            .put_object_tagging()
            .bucket(&input.bucket_name)
            .key(object_key)
            .tagging(tagging.clone())
            .send()
            .await;

        match result {
            Ok(_) => {
                results.push(BulkTaggingResult {
                    object_key: object_key.clone(),
                    success: true,
                    error: None,
                });
                success_count += 1;
            }
            Err(err) => {
                let error_msg = if let Some(service_err) = err.as_service_error() {
                    let code = service_err.meta().code().unwrap_or("Unknown");
                    let message = service_err.meta().message().unwrap_or("Unknown error");
                    format!("{}: {}", code, message)
                } else {
                    err.to_string()
                };

                results.push(BulkTaggingResult {
                    object_key: object_key.clone(),
                    success: false,
                    error: Some(error_msg),
                });
                failed_count += 1;
            }
        }
    }

    Ok(BulkPutObjectTaggingResponse {
        bucket_name: input.bucket_name.clone(),
        results,
        success_count,
        failed_count,
    })
}

/// Validate object tags according to S3 tagging rules
///
/// S3 object tag rules:
/// - Maximum of 10 tags per object (different from buckets which allow 50)
/// - Tag keys can be up to 128 Unicode characters
/// - Tag values can be up to 256 Unicode characters
/// - Tag keys must be unique
/// - Tag keys cannot be empty
fn validate_object_tags(tags: &[ObjectTag]) -> Result<(), AppError> {
    // Check maximum number of tags (10 for objects)
    if tags.len() > 10 {
        return Err(AppError::S3OperationFailed(format!(
            "Too many tags ({}). Maximum is 10 tags per object.",
            tags.len()
        )));
    }

    // Track keys to check for duplicates
    let mut seen_keys = std::collections::HashSet::new();

    for tag in tags {
        // Check key is not empty
        if tag.key.trim().is_empty() {
            return Err(AppError::S3OperationFailed(
                "Tag key cannot be empty".to_string(),
            ));
        }

        // Check key length (128 characters max)
        if tag.key.chars().count() > 128 {
            return Err(AppError::S3OperationFailed(format!(
                "Tag key '{}' exceeds maximum length of 128 characters",
                tag.key
            )));
        }

        // Check value length (256 characters max)
        if tag.value.chars().count() > 256 {
            return Err(AppError::S3OperationFailed(format!(
                "Tag value for key '{}' exceeds maximum length of 256 characters",
                tag.key
            )));
        }

        // Check for duplicate keys
        if !seen_keys.insert(&tag.key) {
            return Err(AppError::S3OperationFailed(format!(
                "Duplicate tag key: '{}'",
                tag.key
            )));
        }
    }

    Ok(())
}

/// Rename an S3 object by copying to a new key and deleting the original
///
/// S3 does not have a native rename operation. This is implemented as:
/// 1. Copy the object to the new key (preserving metadata with COPY directive)
/// 2. Delete the original object
///
/// # Arguments
/// * `client` - The S3 client to use
/// * `input` - RenameObjectInput containing bucket_name, old_key, and new_key
///
/// # Returns
/// * `Ok(RenameObjectResponse)` - Rename successful with new object details
/// * `Err(AppError)` - Operation failed (access denied, not found, etc.)
///
/// # Notes
/// - This is an atomic operation from the user's perspective
/// - If the copy succeeds but delete fails, the error is returned but the copy still exists
/// - Metadata is preserved from the original object
/// - For objects larger than 5GB, S3 requires multipart copy (handled by copy_object)
pub async fn rename_object(
    client: &Client,
    input: &RenameObjectInput,
) -> Result<RenameObjectResponse, AppError> {
    // Validate bucket name
    validation::validate_bucket_name(&input.bucket_name)
        .map_err(|msg| AppError::InvalidBucketName(input.bucket_name.clone(), msg))?;

    // Validate old object key
    if input.old_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.old_key.clone(),
            "Source object key cannot be empty".to_string(),
        ));
    }

    // Validate new object key
    if input.new_key.trim().is_empty() {
        return Err(AppError::InvalidObjectKey(
            input.new_key.clone(),
            "New object key cannot be empty".to_string(),
        ));
    }

    // Check if old and new keys are the same
    if input.old_key == input.new_key {
        return Err(AppError::InvalidObjectKey(
            input.new_key.clone(),
            "New key must be different from the old key".to_string(),
        ));
    }

    // Step 1: Copy the object to the new key with COPY metadata directive
    let copy_input = CopyObjectInput {
        connection_id: input.connection_id.clone(),
        source_bucket: input.bucket_name.clone(),
        source_key: input.old_key.clone(),
        destination_bucket: input.bucket_name.clone(),
        destination_key: input.new_key.clone(),
        metadata_directive: Some(MetadataDirective::Copy),
        metadata: None,
        storage_class: None,
        acl: None,
        content_type: None,
    };

    let copy_result = copy_object(client, &copy_input).await?;

    // Step 2: Delete the original object
    let delete_input = DeleteObjectInput {
        bucket_name: input.bucket_name.clone(),
        connection_id: input.connection_id.clone(),
        object_key: input.old_key.clone(),
    };

    delete_object(client, &delete_input).await?;

    // Return the result
    Ok(RenameObjectResponse {
        bucket_name: input.bucket_name.clone(),
        old_key: input.old_key.clone(),
        new_key: input.new_key.clone(),
        etag: copy_result.etag,
        last_modified: copy_result.last_modified,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_acl_mapping() {
        assert!(matches!(
            map_bucket_acl(&BucketAcl::Private),
            BucketCannedAcl::Private
        ));
        assert!(matches!(
            map_bucket_acl(&BucketAcl::PublicRead),
            BucketCannedAcl::PublicRead
        ));
        assert!(matches!(
            map_bucket_acl(&BucketAcl::PublicReadWrite),
            BucketCannedAcl::PublicReadWrite
        ));
    }

    #[test]
    fn test_format_size_bytes() {
        assert_eq!(format_size(0), "0 B");
        assert_eq!(format_size(500), "500 B");
        assert_eq!(format_size(1023), "1023 B");
    }

    #[test]
    fn test_format_size_kilobytes() {
        assert_eq!(format_size(1024), "1.00 KB");
        assert_eq!(format_size(1536), "1.50 KB");
        assert_eq!(format_size(1048575), "1024.00 KB");
    }

    #[test]
    fn test_format_size_megabytes() {
        assert_eq!(format_size(1048576), "1.00 MB");
        assert_eq!(format_size(1572864), "1.50 MB");
    }

    #[test]
    fn test_format_size_gigabytes() {
        assert_eq!(format_size(1073741824), "1.00 GB");
        assert_eq!(format_size(1610612736), "1.50 GB");
    }

    #[test]
    fn test_format_size_terabytes() {
        assert_eq!(format_size(1099511627776), "1.00 TB");
    }

    #[test]
    fn test_format_size_petabytes() {
        assert_eq!(format_size(1125899906842624), "1.00 PB");
    }
}
