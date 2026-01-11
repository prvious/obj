//! S3 Operations Module
//!
//! This module provides high-level S3 operations like bucket creation,
//! with proper error handling and response mapping.

use aws_sdk_s3::{
    types::{
        BucketCannedAcl, BucketLocationConstraint, CreateBucketConfiguration, Delete,
        ObjectIdentifier,
    },
    Client,
};

use crate::errors::{s3_error_mapping, AppError};
use crate::models::bucket::validation;
use crate::models::{BucketAcl, CreateBucketInput, CreateBucketResponse, S3BucketInfo};
use crate::models::{
    DeleteObjectInput, DeleteObjectResponse, DeleteObjectResult, DeleteObjectsInput,
    DeleteObjectsResponse, GetBucketSizeInput, GetBucketSizeResponse, ListObjectsInput,
    ListObjectsResponse, S3ObjectInfo,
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
/// 2. Calls the S3 ListObjectsV2 API with optional prefix and pagination
/// 3. Maps the response to S3ObjectInfo structs
/// 4. Returns pagination information for fetching more results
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

    Ok(ListObjectsResponse {
        objects,
        next_continuation_token: result.next_continuation_token().map(|s| s.to_string()),
        is_truncated: result.is_truncated().unwrap_or(false),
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
