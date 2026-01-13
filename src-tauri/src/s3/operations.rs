//! S3 Operations Module
//!
//! This module provides high-level S3 operations like bucket creation,
//! with proper error handling and response mapping.

use aws_sdk_s3::{
    types::{
        BucketCannedAcl, BucketLocationConstraint, CreateBucketConfiguration, Delete,
        MetadataDirective as AwsMetadataDirective, ObjectCannedAcl, ObjectIdentifier,
        StorageClass as AwsStorageClass,
    },
    Client,
};

use crate::errors::{s3_error_mapping, AppError};
use crate::models::bucket::validation;
use crate::models::{BucketAcl, CreateBucketInput, CreateBucketResponse, S3BucketInfo};
use crate::models::{
    BucketEncryption, BucketTag, CopyObjectInput, CopyObjectResponse, CreateFolderInput,
    CreateFolderResponse, DeleteObjectInput, DeleteObjectResponse, DeleteObjectResult,
    DeleteObjectsInput, DeleteObjectsResponse, GetBucketPropertiesInput,
    GetBucketPropertiesResponse, GetBucketSizeInput, GetBucketSizeResponse, ListAllObjectsInput,
    ListAllObjectsResponse, ListObjectsInput, ListObjectsResponse, MetadataDirective, ObjectAcl,
    S3ObjectInfo, StorageClass, VersioningStatus,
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
