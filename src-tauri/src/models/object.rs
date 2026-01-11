//! S3 Object models and types
//!
//! This module provides types for S3 object operations including
//! listing objects with pagination support.

use serde::{Deserialize, Serialize};

/// S3 Object information returned from list_objects
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct S3ObjectInfo {
    /// The object key (path/name)
    pub key: String,
    /// Size of the object in bytes
    pub size: i64,
    /// Last modified date (ISO 8601 string)
    pub last_modified: String,
    /// Storage class of the object (e.g., STANDARD, GLACIER)
    pub storage_class: Option<String>,
}

/// Input for listing objects in an S3 bucket
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListObjectsInput {
    /// The bucket name to list objects from
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// Optional prefix to filter objects (e.g., "folder/")
    #[serde(default)]
    pub prefix: Option<String>,
    /// Optional continuation token for pagination
    #[serde(default)]
    pub continuation_token: Option<String>,
    /// Maximum number of keys to return (default: 1000)
    #[serde(default)]
    pub max_keys: Option<i32>,
}

/// Response from listing objects in an S3 bucket
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListObjectsResponse {
    /// List of objects in the bucket
    pub objects: Vec<S3ObjectInfo>,
    /// Continuation token for fetching the next page (if any)
    pub next_continuation_token: Option<String>,
    /// Whether there are more objects to fetch
    pub is_truncated: bool,
}

/// Input for deleting a single object from an S3 bucket
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteObjectInput {
    /// The bucket name containing the object
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The key (path/name) of the object to delete
    pub object_key: String,
}

/// Response from deleting an object from an S3 bucket
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteObjectResponse {
    /// The key of the deleted object
    pub object_key: String,
    /// Whether a delete marker was created (for versioned buckets)
    pub delete_marker: bool,
    /// Version ID of the delete marker (for versioned buckets)
    pub version_id: Option<String>,
}

/// Input for deleting multiple objects from an S3 bucket
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteObjectsInput {
    /// The bucket name containing the objects
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The keys (paths/names) of the objects to delete
    pub object_keys: Vec<String>,
}

/// Result of a single object deletion attempt within a batch operation
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteObjectResult {
    /// The key of the object
    pub object_key: String,
    /// Whether the deletion was successful
    pub success: bool,
    /// Whether a delete marker was created (for versioned buckets)
    pub delete_marker: bool,
    /// Version ID of the delete marker (for versioned buckets)
    pub version_id: Option<String>,
    /// Error message if the deletion failed
    pub error: Option<String>,
    /// Error code if the deletion failed (e.g., "AccessDenied", "NoSuchKey")
    pub error_code: Option<String>,
}

/// Response from deleting multiple objects from an S3 bucket
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteObjectsResponse {
    /// Results for each object deletion attempt
    pub results: Vec<DeleteObjectResult>,
    /// Total number of objects that were successfully deleted
    pub deleted_count: usize,
    /// Total number of objects that failed to delete
    pub failed_count: usize,
}

/// Input for calculating bucket size
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetBucketSizeInput {
    /// The bucket name to calculate size for
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// Optional prefix to filter objects (e.g., "folder/")
    #[serde(default)]
    pub prefix: Option<String>,
}

/// Response containing bucket size information
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetBucketSizeResponse {
    /// The bucket name
    pub bucket_name: String,
    /// Total size of all objects in bytes
    pub total_size: i64,
    /// Total number of objects
    pub object_count: i64,
    /// Human-readable size string (e.g., "1.5 GB")
    pub formatted_size: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_s3_object_info_serialization() {
        let obj = S3ObjectInfo {
            key: "test/file.txt".to_string(),
            size: 1024,
            last_modified: "2024-01-15T10:30:00Z".to_string(),
            storage_class: Some("STANDARD".to_string()),
        };

        let json = serde_json::to_string(&obj).unwrap();
        assert!(json.contains("\"key\":\"test/file.txt\""));
        assert!(json.contains("\"size\":1024"));
        assert!(json.contains("\"lastModified\":\"2024-01-15T10:30:00Z\""));
        assert!(json.contains("\"storageClass\":\"STANDARD\""));
    }

    #[test]
    fn test_list_objects_input_deserialization() {
        let json = r#"{
            "bucketName": "my-bucket",
            "connectionId": "conn-123",
            "prefix": "folder/",
            "maxKeys": 100
        }"#;

        let input: ListObjectsInput = serde_json::from_str(json).unwrap();
        assert_eq!(input.bucket_name, "my-bucket");
        assert_eq!(input.connection_id, "conn-123");
        assert_eq!(input.prefix, Some("folder/".to_string()));
        assert_eq!(input.max_keys, Some(100));
        assert_eq!(input.continuation_token, None);
    }

    #[test]
    fn test_list_objects_input_minimal() {
        let json = r#"{
            "bucketName": "my-bucket",
            "connectionId": "conn-123"
        }"#;

        let input: ListObjectsInput = serde_json::from_str(json).unwrap();
        assert_eq!(input.bucket_name, "my-bucket");
        assert_eq!(input.connection_id, "conn-123");
        assert_eq!(input.prefix, None);
        assert_eq!(input.max_keys, None);
        assert_eq!(input.continuation_token, None);
    }

    #[test]
    fn test_list_objects_response_serialization() {
        let response = ListObjectsResponse {
            objects: vec![S3ObjectInfo {
                key: "file1.txt".to_string(),
                size: 100,
                last_modified: "2024-01-15T10:30:00Z".to_string(),
                storage_class: Some("STANDARD".to_string()),
            }],
            next_continuation_token: Some("token123".to_string()),
            is_truncated: true,
        };

        let json = serde_json::to_string(&response).unwrap();
        assert!(json.contains("\"objects\""));
        assert!(json.contains("\"nextContinuationToken\":\"token123\""));
        assert!(json.contains("\"isTruncated\":true"));
    }

    #[test]
    fn test_delete_object_input_deserialization() {
        let json = r#"{
            "bucketName": "my-bucket",
            "connectionId": "conn-123",
            "objectKey": "folder/file.txt"
        }"#;

        let input: DeleteObjectInput = serde_json::from_str(json).unwrap();
        assert_eq!(input.bucket_name, "my-bucket");
        assert_eq!(input.connection_id, "conn-123");
        assert_eq!(input.object_key, "folder/file.txt");
    }

    #[test]
    fn test_delete_object_response_serialization() {
        let response = DeleteObjectResponse {
            object_key: "folder/file.txt".to_string(),
            delete_marker: false,
            version_id: None,
        };

        let json = serde_json::to_string(&response).unwrap();
        assert!(json.contains("\"objectKey\":\"folder/file.txt\""));
        assert!(json.contains("\"deleteMarker\":false"));
    }

    #[test]
    fn test_delete_object_response_with_version() {
        let response = DeleteObjectResponse {
            object_key: "file.txt".to_string(),
            delete_marker: true,
            version_id: Some("v123456".to_string()),
        };

        let json = serde_json::to_string(&response).unwrap();
        assert!(json.contains("\"objectKey\":\"file.txt\""));
        assert!(json.contains("\"deleteMarker\":true"));
        assert!(json.contains("\"versionId\":\"v123456\""));
    }

    #[test]
    fn test_delete_objects_input_deserialization() {
        let json = r#"{
            "bucketName": "my-bucket",
            "connectionId": "conn-123",
            "objectKeys": ["file1.txt", "folder/file2.txt", "file3.txt"]
        }"#;

        let input: DeleteObjectsInput = serde_json::from_str(json).unwrap();
        assert_eq!(input.bucket_name, "my-bucket");
        assert_eq!(input.connection_id, "conn-123");
        assert_eq!(input.object_keys.len(), 3);
        assert_eq!(input.object_keys[0], "file1.txt");
        assert_eq!(input.object_keys[1], "folder/file2.txt");
        assert_eq!(input.object_keys[2], "file3.txt");
    }

    #[test]
    fn test_delete_object_result_success() {
        let result = DeleteObjectResult {
            object_key: "file.txt".to_string(),
            success: true,
            delete_marker: false,
            version_id: None,
            error: None,
            error_code: None,
        };

        let json = serde_json::to_string(&result).unwrap();
        assert!(json.contains("\"objectKey\":\"file.txt\""));
        assert!(json.contains("\"success\":true"));
        assert!(json.contains("\"deleteMarker\":false"));
    }

    #[test]
    fn test_delete_object_result_failure() {
        let result = DeleteObjectResult {
            object_key: "file.txt".to_string(),
            success: false,
            delete_marker: false,
            version_id: None,
            error: Some("Access Denied".to_string()),
            error_code: Some("AccessDenied".to_string()),
        };

        let json = serde_json::to_string(&result).unwrap();
        assert!(json.contains("\"objectKey\":\"file.txt\""));
        assert!(json.contains("\"success\":false"));
        assert!(json.contains("\"error\":\"Access Denied\""));
        assert!(json.contains("\"errorCode\":\"AccessDenied\""));
    }

    #[test]
    fn test_delete_objects_response_serialization() {
        let response = DeleteObjectsResponse {
            results: vec![
                DeleteObjectResult {
                    object_key: "file1.txt".to_string(),
                    success: true,
                    delete_marker: false,
                    version_id: None,
                    error: None,
                    error_code: None,
                },
                DeleteObjectResult {
                    object_key: "file2.txt".to_string(),
                    success: false,
                    delete_marker: false,
                    version_id: None,
                    error: Some("Access Denied".to_string()),
                    error_code: Some("AccessDenied".to_string()),
                },
            ],
            deleted_count: 1,
            failed_count: 1,
        };

        let json = serde_json::to_string(&response).unwrap();
        assert!(json.contains("\"results\""));
        assert!(json.contains("\"deletedCount\":1"));
        assert!(json.contains("\"failedCount\":1"));
    }

    #[test]
    fn test_get_bucket_size_input_deserialization() {
        let json = r#"{
            "bucketName": "my-bucket",
            "connectionId": "conn-123",
            "prefix": "folder/"
        }"#;

        let input: GetBucketSizeInput = serde_json::from_str(json).unwrap();
        assert_eq!(input.bucket_name, "my-bucket");
        assert_eq!(input.connection_id, "conn-123");
        assert_eq!(input.prefix, Some("folder/".to_string()));
    }

    #[test]
    fn test_get_bucket_size_input_minimal() {
        let json = r#"{
            "bucketName": "my-bucket",
            "connectionId": "conn-123"
        }"#;

        let input: GetBucketSizeInput = serde_json::from_str(json).unwrap();
        assert_eq!(input.bucket_name, "my-bucket");
        assert_eq!(input.connection_id, "conn-123");
        assert_eq!(input.prefix, None);
    }

    #[test]
    fn test_get_bucket_size_response_serialization() {
        let response = GetBucketSizeResponse {
            bucket_name: "my-bucket".to_string(),
            total_size: 1073741824, // 1 GB
            object_count: 100,
            formatted_size: "1.00 GB".to_string(),
        };

        let json = serde_json::to_string(&response).unwrap();
        assert!(json.contains("\"bucketName\":\"my-bucket\""));
        assert!(json.contains("\"totalSize\":1073741824"));
        assert!(json.contains("\"objectCount\":100"));
        assert!(json.contains("\"formattedSize\":\"1.00 GB\""));
    }
}
