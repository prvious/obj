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
    /// Optional delimiter for grouping objects (typically "/" for folder-like listing)
    #[serde(default)]
    pub delimiter: Option<String>,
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
    /// List of objects in the bucket (files at this level)
    pub objects: Vec<S3ObjectInfo>,
    /// Common prefixes (folders) at this level when using delimiter
    pub common_prefixes: Vec<String>,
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

/// Metadata directive for copy operations
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum MetadataDirective {
    /// Copy metadata from the source object
    #[default]
    Copy,
    /// Replace metadata with new values provided in the request
    Replace,
}

/// Storage class for S3 objects
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum StorageClass {
    Standard,
    ReducedRedundancy,
    StandardIa,
    OnezoneIa,
    IntelligentTiering,
    Glacier,
    DeepArchive,
    GlacierIr,
}

/// ACL for objects
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ObjectAcl {
    Private,
    PublicRead,
    PublicReadWrite,
    AuthenticatedRead,
    AwsExecRead,
    BucketOwnerRead,
    BucketOwnerFullControl,
}

/// Input for copying an S3 object within the same bucket or across buckets
///
/// Supports:
/// - Copying within the same bucket (rename/move)
/// - Copying across buckets
/// - Preserving or replacing metadata
/// - Setting storage class and ACL
///
/// Note: For objects larger than 5GB, S3 requires multipart copy.
/// This implementation handles the standard copy API (up to 5GB).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CopyObjectInput {
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// Source bucket name
    pub source_bucket: String,
    /// Source object key (path/name)
    pub source_key: String,
    /// Destination bucket name (can be same as source for rename)
    pub destination_bucket: String,
    /// Destination object key (path/name)
    pub destination_key: String,
    /// Whether to copy or replace metadata (default: Copy)
    #[serde(default)]
    pub metadata_directive: Option<MetadataDirective>,
    /// Custom metadata to set when metadata_directive is Replace
    #[serde(default)]
    pub metadata: Option<std::collections::HashMap<String, String>>,
    /// Storage class for the destination object
    #[serde(default)]
    pub storage_class: Option<StorageClass>,
    /// ACL for the destination object
    #[serde(default)]
    pub acl: Option<ObjectAcl>,
    /// Content type override (requires metadata_directive: Replace)
    #[serde(default)]
    pub content_type: Option<String>,
}

/// Response from copying an S3 object
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CopyObjectResponse {
    /// Source bucket name
    pub source_bucket: String,
    /// Source object key
    pub source_key: String,
    /// Destination bucket name
    pub destination_bucket: String,
    /// Destination object key
    pub destination_key: String,
    /// ETag of the copied object
    pub etag: Option<String>,
    /// Last modified timestamp of the copied object (ISO 8601)
    pub last_modified: Option<String>,
    /// Version ID of the source object (if versioning enabled)
    pub source_version_id: Option<String>,
    /// Version ID of the destination object (if versioning enabled)
    pub version_id: Option<String>,
}

/// Input for creating a folder (empty object with trailing slash)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateFolderInput {
    /// The bucket name to create the folder in
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The folder key (must end with "/", e.g., "documents/" or "2024/reports/")
    pub folder_key: String,
}

/// Response from creating a folder
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateFolderResponse {
    /// The bucket name
    pub bucket_name: String,
    /// The created folder key
    pub folder_key: String,
}

/// Input for listing all objects recursively under a prefix
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListAllObjectsInput {
    /// The bucket name to list objects from
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// Prefix to list objects under (e.g., "folder/" for a folder)
    pub prefix: String,
}

/// Response from listing all objects recursively
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListAllObjectsResponse {
    /// All objects found under the prefix (recursive)
    pub objects: Vec<S3ObjectInfo>,
    /// Total count of objects
    pub total_count: usize,
    /// Total size of all objects in bytes
    pub total_size: i64,
    /// Human-readable total size string
    pub formatted_size: String,
}

/// Download mode for folder downloads
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum FolderDownloadMode {
    /// Preserve the folder structure from S3 (hierarchical)
    Hierarchical,
    /// Download all files to a single folder (flat)
    Flat,
}

impl Default for FolderDownloadMode {
    fn default() -> Self {
        FolderDownloadMode::Hierarchical
    }
}

/// Input for getting object metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetObjectMetadataInput {
    /// The bucket name containing the object
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The key (path/name) of the object
    pub object_key: String,
}

/// System metadata for an S3 object
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ObjectSystemMetadata {
    /// Content type (MIME type) of the object
    pub content_type: Option<String>,
    /// Content encoding (e.g., gzip)
    pub content_encoding: Option<String>,
    /// Content language
    pub content_language: Option<String>,
    /// Cache-Control directive
    pub cache_control: Option<String>,
    /// Content-Disposition (e.g., attachment; filename="file.txt")
    pub content_disposition: Option<String>,
    /// Size of the object in bytes
    pub content_length: i64,
    /// ETag of the object
    pub etag: Option<String>,
    /// Last modified date (ISO 8601 string)
    pub last_modified: Option<String>,
    /// Storage class of the object
    pub storage_class: Option<String>,
}

/// Response from getting object metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetObjectMetadataResponse {
    /// The bucket name
    pub bucket_name: String,
    /// The object key
    pub object_key: String,
    /// System metadata (content-type, cache-control, etc.)
    pub system_metadata: ObjectSystemMetadata,
    /// User-defined custom metadata (x-amz-meta-*)
    pub user_metadata: std::collections::HashMap<String, String>,
}

/// Input for updating object metadata
///
/// S3 requires copying the object to itself to update metadata.
/// When updating metadata, the entire metadata set is replaced.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateObjectMetadataInput {
    /// The bucket name containing the object
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The key (path/name) of the object
    pub object_key: String,
    /// New content type (MIME type)
    #[serde(default)]
    pub content_type: Option<String>,
    /// New content encoding
    #[serde(default)]
    pub content_encoding: Option<String>,
    /// New content language
    #[serde(default)]
    pub content_language: Option<String>,
    /// New cache-control directive
    #[serde(default)]
    pub cache_control: Option<String>,
    /// New content-disposition
    #[serde(default)]
    pub content_disposition: Option<String>,
    /// User-defined custom metadata (x-amz-meta-*)
    #[serde(default)]
    pub user_metadata: std::collections::HashMap<String, String>,
}

/// Response from updating object metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateObjectMetadataResponse {
    /// The bucket name
    pub bucket_name: String,
    /// The object key
    pub object_key: String,
    /// ETag of the updated object
    pub etag: Option<String>,
    /// Last modified timestamp (ISO 8601)
    pub last_modified: Option<String>,
}

/// Metadata validation error
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MetadataValidationError {
    /// The field that failed validation
    pub field: String,
    /// The validation error message
    pub message: String,
}

/// Input for generating a presigned URL for an S3 object
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetPresignedUrlInput {
    /// The bucket name containing the object
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The key (path/name) of the object
    pub object_key: String,
    /// URL expiration time in seconds (default: 3600 = 1 hour, max: 604800 = 7 days)
    #[serde(default = "default_expiration")]
    pub expires_in: u64,
}

/// Default expiration time for presigned URLs (1 hour)
fn default_expiration() -> u64 {
    3600
}

/// Response from generating a presigned URL
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetPresignedUrlResponse {
    /// The presigned URL for accessing the object
    pub url: String,
    /// URL expiration time in seconds
    pub expires_in: u64,
    /// The bucket name
    pub bucket_name: String,
    /// The object key
    pub object_key: String,
}

/// Input for getting object content (for text preview)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetObjectContentInput {
    /// The bucket name containing the object
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The key (path/name) of the object
    pub object_key: String,
    /// Maximum size in bytes to retrieve (default: 1MB = 1048576)
    #[serde(default = "default_max_size")]
    pub max_size: i64,
}

/// Default max size for object content (1MB)
fn default_max_size() -> i64 {
    1_048_576
}

// ============================================================================
// Global Search Types
// ============================================================================

/// Input for global search across all buckets in a connection
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalSearchInput {
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// Search query (matched against object keys)
    pub query: String,
    /// Maximum number of results to return per bucket (default: 100)
    #[serde(default = "default_max_results_per_bucket")]
    pub max_results_per_bucket: usize,
    /// Maximum total results to return across all buckets (default: 500)
    #[serde(default = "default_max_total_results")]
    pub max_total_results: usize,
    /// Optional list of bucket names to search (if empty, searches all buckets)
    #[serde(default)]
    pub bucket_filter: Vec<String>,
    /// Case-sensitive search (default: false)
    #[serde(default)]
    pub case_sensitive: bool,
}

fn default_max_results_per_bucket() -> usize {
    100
}

fn default_max_total_results() -> usize {
    500
}

/// A single search result with bucket context
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    /// The bucket name where the object was found
    pub bucket_name: String,
    /// The object key (path/name)
    pub key: String,
    /// Size of the object in bytes
    pub size: i64,
    /// Last modified date (ISO 8601 string)
    pub last_modified: String,
    /// Storage class of the object
    pub storage_class: Option<String>,
    /// The matched portion of the key (for highlighting)
    pub match_start: usize,
    /// The end index of the matched portion
    pub match_end: usize,
}

/// Results for a single bucket in the global search
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BucketSearchResults {
    /// The bucket name
    pub bucket_name: String,
    /// Number of results found in this bucket
    pub result_count: usize,
    /// Whether there are more results in this bucket that weren't returned
    pub has_more: bool,
    /// The search results for this bucket
    pub results: Vec<SearchResult>,
    /// Error message if search failed for this bucket
    pub error: Option<String>,
}

/// Response from global search across all buckets
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalSearchResponse {
    /// Total number of results across all buckets
    pub total_count: usize,
    /// Number of buckets searched
    pub buckets_searched: usize,
    /// Number of buckets with errors
    pub buckets_with_errors: usize,
    /// Results grouped by bucket
    pub buckets: Vec<BucketSearchResults>,
    /// The query that was searched
    pub query: String,
    /// Whether the search was truncated due to max results limit
    pub truncated: bool,
    /// Search duration in milliseconds
    pub duration_ms: u64,
}

/// Search history entry for suggestions
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchHistoryEntry {
    /// The search query
    pub query: String,
    /// Timestamp when the search was performed (ISO 8601)
    pub timestamp: String,
    /// Number of results found
    pub result_count: usize,
    /// Connection ID where the search was performed
    pub connection_id: String,
}

/// Response from getting object content
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetObjectContentResponse {
    /// The bucket name
    pub bucket_name: String,
    /// The object key
    pub object_key: String,
    /// The text content of the object (UTF-8 decoded)
    pub content: String,
    /// Content type (MIME type) of the object
    pub content_type: Option<String>,
    /// Size of the object in bytes
    pub content_length: i64,
    /// Whether the content was truncated due to size limit
    pub truncated: bool,
    /// Detected encoding (if available)
    pub encoding: Option<String>,
}

// ============================================================================
// Object ACL Types
// ============================================================================

/// Input for getting an object's ACL
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetObjectAclInput {
    /// The bucket name containing the object
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The key (path/name) of the object
    pub object_key: String,
}

/// Represents an ACL grantee (who gets permissions)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AclGrantee {
    /// Type of grantee: "CanonicalUser", "AmazonCustomerByEmail", or "Group"
    pub grantee_type: String,
    /// Display name of the grantee (for canonical users)
    pub display_name: Option<String>,
    /// Email address (for email grantees)
    pub email_address: Option<String>,
    /// Canonical user ID (for canonical users)
    pub id: Option<String>,
    /// URI for group grantees (e.g., "http://acs.amazonaws.com/groups/global/AllUsers")
    pub uri: Option<String>,
}

/// Represents a single ACL grant (grantee + permission)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AclGrant {
    /// The grantee receiving the permission
    pub grantee: AclGrantee,
    /// Permission being granted: "FULL_CONTROL", "WRITE", "WRITE_ACP", "READ", "READ_ACP"
    pub permission: String,
}

/// Response from getting an object's ACL
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetObjectAclResponse {
    /// The bucket name
    pub bucket_name: String,
    /// The object key
    pub object_key: String,
    /// Owner of the object
    pub owner: Option<AclGrantee>,
    /// List of ACL grants
    pub grants: Vec<AclGrant>,
    /// Whether the object is publicly readable (convenience flag)
    pub is_public_read: bool,
    /// Whether the object is publicly writable (convenience flag)
    pub is_public_read_write: bool,
}

/// Input for setting an object's ACL using a canned ACL
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutObjectAclInput {
    /// The bucket name containing the object
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The key (path/name) of the object
    pub object_key: String,
    /// The canned ACL to apply
    pub acl: ObjectAcl,
}

/// Response from setting an object's ACL
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutObjectAclResponse {
    /// The bucket name
    pub bucket_name: String,
    /// The object key
    pub object_key: String,
    /// The ACL that was applied
    pub acl: ObjectAcl,
}

/// Description of what each canned ACL does
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ObjectAclInfo {
    /// The ACL value
    pub acl: ObjectAcl,
    /// Human-readable name
    pub display_name: String,
    /// Description of what this ACL does
    pub description: String,
    /// Whether this ACL grants public access (for warning)
    pub is_public: bool,
}

// ============================================================================
// Object Tagging Types
// ============================================================================

/// A single tag (key-value pair) for an S3 object
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ObjectTag {
    /// Tag key (up to 128 Unicode characters)
    pub key: String,
    /// Tag value (up to 256 Unicode characters)
    pub value: String,
}

/// Input for getting an object's tags
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetObjectTaggingInput {
    /// The bucket name containing the object
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The key (path/name) of the object
    pub object_key: String,
}

/// Response from getting an object's tags
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetObjectTaggingResponse {
    /// The bucket name
    pub bucket_name: String,
    /// The object key
    pub object_key: String,
    /// List of tags on the object
    pub tags: Vec<ObjectTag>,
}

/// Input for setting an object's tags
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutObjectTaggingInput {
    /// The bucket name containing the object
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The key (path/name) of the object
    pub object_key: String,
    /// Tags to set on the object (replaces existing tags)
    pub tags: Vec<ObjectTag>,
}

/// Response from setting an object's tags
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutObjectTaggingResponse {
    /// The bucket name
    pub bucket_name: String,
    /// The object key
    pub object_key: String,
    /// Number of tags that were set
    pub tags_count: usize,
}

/// Input for deleting all tags from an object
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteObjectTaggingInput {
    /// The bucket name containing the object
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The key (path/name) of the object
    pub object_key: String,
}

/// Response from deleting an object's tags
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteObjectTaggingResponse {
    /// The bucket name
    pub bucket_name: String,
    /// The object key
    pub object_key: String,
}

/// Input for bulk tagging multiple objects with the same tags
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BulkPutObjectTaggingInput {
    /// The bucket name containing the objects
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The keys (paths/names) of the objects to tag
    pub object_keys: Vec<String>,
    /// Tags to set on all objects (replaces existing tags)
    pub tags: Vec<ObjectTag>,
}

/// Result of tagging a single object within a bulk operation
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BulkTaggingResult {
    /// The key of the object
    pub object_key: String,
    /// Whether the tagging was successful
    pub success: bool,
    /// Error message if the tagging failed
    pub error: Option<String>,
}

/// Response from bulk tagging multiple objects
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BulkPutObjectTaggingResponse {
    /// The bucket name
    pub bucket_name: String,
    /// Results for each object tagging attempt
    pub results: Vec<BulkTaggingResult>,
    /// Total number of objects that were successfully tagged
    pub success_count: usize,
    /// Total number of objects that failed to tag
    pub failed_count: usize,
}

// ============================================================================
// Object Rename Types
// ============================================================================

/// Input for renaming an S3 object
///
/// S3 does not have a native rename operation. This is implemented as:
/// 1. Copy the object to the new key
/// 2. Delete the original object
///
/// Note: For objects larger than 5GB, S3 requires multipart copy.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameObjectInput {
    /// The bucket name containing the object
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The current key (path/name) of the object
    pub old_key: String,
    /// The new key (path/name) for the object
    pub new_key: String,
}

/// Response from renaming an S3 object
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameObjectResponse {
    /// The bucket name
    pub bucket_name: String,
    /// The old key (path/name) of the object
    pub old_key: String,
    /// The new key (path/name) of the object
    pub new_key: String,
    /// ETag of the renamed object
    pub etag: Option<String>,
    /// Last modified timestamp of the renamed object (ISO 8601)
    pub last_modified: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_create_folder_input_deserialization() {
        let json = r#"{
            "bucketName": "my-bucket",
            "connectionId": "conn-123",
            "folderKey": "documents/reports/"
        }"#;

        let input: CreateFolderInput = serde_json::from_str(json).unwrap();
        assert_eq!(input.bucket_name, "my-bucket");
        assert_eq!(input.connection_id, "conn-123");
        assert_eq!(input.folder_key, "documents/reports/");
    }

    #[test]
    fn test_create_folder_response_serialization() {
        let response = CreateFolderResponse {
            bucket_name: "my-bucket".to_string(),
            folder_key: "documents/reports/".to_string(),
        };

        let json = serde_json::to_string(&response).unwrap();
        assert!(json.contains("\"bucketName\":\"my-bucket\""));
        assert!(json.contains("\"folderKey\":\"documents/reports/\""));
    }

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
            "delimiter": "/",
            "maxKeys": 100
        }"#;

        let input: ListObjectsInput = serde_json::from_str(json).unwrap();
        assert_eq!(input.bucket_name, "my-bucket");
        assert_eq!(input.connection_id, "conn-123");
        assert_eq!(input.prefix, Some("folder/".to_string()));
        assert_eq!(input.delimiter, Some("/".to_string()));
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
        assert_eq!(input.delimiter, None);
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
            common_prefixes: vec!["folder1/".to_string(), "folder2/".to_string()],
            next_continuation_token: Some("token123".to_string()),
            is_truncated: true,
        };

        let json = serde_json::to_string(&response).unwrap();
        assert!(json.contains("\"objects\""));
        assert!(json.contains("\"commonPrefixes\""));
        assert!(json.contains("\"folder1/\""));
        assert!(json.contains("\"folder2/\""));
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

    #[test]
    fn test_copy_object_input_deserialization() {
        let json = r#"{
            "connectionId": "conn-123",
            "sourceBucket": "source-bucket",
            "sourceKey": "folder/source-file.txt",
            "destinationBucket": "dest-bucket",
            "destinationKey": "folder/dest-file.txt"
        }"#;

        let input: CopyObjectInput = serde_json::from_str(json).unwrap();
        assert_eq!(input.connection_id, "conn-123");
        assert_eq!(input.source_bucket, "source-bucket");
        assert_eq!(input.source_key, "folder/source-file.txt");
        assert_eq!(input.destination_bucket, "dest-bucket");
        assert_eq!(input.destination_key, "folder/dest-file.txt");
        assert!(input.metadata_directive.is_none());
        assert!(input.storage_class.is_none());
        assert!(input.acl.is_none());
    }

    #[test]
    fn test_copy_object_input_with_options() {
        let json = r#"{
            "connectionId": "conn-123",
            "sourceBucket": "source-bucket",
            "sourceKey": "file.txt",
            "destinationBucket": "dest-bucket",
            "destinationKey": "copied-file.txt",
            "metadataDirective": "REPLACE",
            "storageClass": "STANDARD_IA",
            "acl": "public-read",
            "contentType": "text/plain"
        }"#;

        let input: CopyObjectInput = serde_json::from_str(json).unwrap();
        assert!(matches!(
            input.metadata_directive,
            Some(MetadataDirective::Replace)
        ));
        assert!(matches!(
            input.storage_class,
            Some(StorageClass::StandardIa)
        ));
        assert!(matches!(input.acl, Some(ObjectAcl::PublicRead)));
        assert_eq!(input.content_type, Some("text/plain".to_string()));
    }

    #[test]
    fn test_copy_object_response_serialization() {
        let response = CopyObjectResponse {
            source_bucket: "source-bucket".to_string(),
            source_key: "file.txt".to_string(),
            destination_bucket: "dest-bucket".to_string(),
            destination_key: "copied-file.txt".to_string(),
            etag: Some("\"abc123\"".to_string()),
            last_modified: Some("2024-01-15T10:30:00Z".to_string()),
            source_version_id: None,
            version_id: Some("v123".to_string()),
        };

        let json = serde_json::to_string(&response).unwrap();
        assert!(json.contains("\"sourceBucket\":\"source-bucket\""));
        assert!(json.contains("\"sourceKey\":\"file.txt\""));
        assert!(json.contains("\"destinationBucket\":\"dest-bucket\""));
        assert!(json.contains("\"destinationKey\":\"copied-file.txt\""));
        assert!(json.contains("\"etag\":\"\\\"abc123\\\"\""));
        assert!(json.contains("\"versionId\":\"v123\""));
    }

    #[test]
    fn test_metadata_directive_serialization() {
        let copy = MetadataDirective::Copy;
        let json = serde_json::to_string(&copy).unwrap();
        assert_eq!(json, "\"COPY\"");

        let replace = MetadataDirective::Replace;
        let json = serde_json::to_string(&replace).unwrap();
        assert_eq!(json, "\"REPLACE\"");
    }

    #[test]
    fn test_storage_class_serialization() {
        let standard = StorageClass::Standard;
        let json = serde_json::to_string(&standard).unwrap();
        assert_eq!(json, "\"STANDARD\"");

        let glacier = StorageClass::Glacier;
        let json = serde_json::to_string(&glacier).unwrap();
        assert_eq!(json, "\"GLACIER\"");
    }

    #[test]
    fn test_object_acl_serialization() {
        let private = ObjectAcl::Private;
        let json = serde_json::to_string(&private).unwrap();
        assert_eq!(json, "\"private\"");

        let public_read = ObjectAcl::PublicRead;
        let json = serde_json::to_string(&public_read).unwrap();
        assert_eq!(json, "\"public-read\"");
    }
}
