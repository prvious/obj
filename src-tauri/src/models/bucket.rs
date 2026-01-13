//! S3 Bucket models and types
//!
//! This module provides types for S3 bucket operations including
//! bucket creation with region and access control settings.

use serde::{Deserialize, Serialize};

/// S3 Bucket Access Control List (ACL) options
/// These map to AWS S3 canned ACLs for bucket creation
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum BucketAcl {
    /// Owner gets FULL_CONTROL. No one else has access rights (default).
    #[default]
    Private,
    /// Owner gets FULL_CONTROL. The AllUsers group gets READ access.
    PublicRead,
    /// Owner gets FULL_CONTROL. The AllUsers group gets READ and WRITE access.
    PublicReadWrite,
    /// Owner gets FULL_CONTROL. The AuthenticatedUsers group gets READ access.
    AuthenticatedRead,
}

impl BucketAcl {
    /// Convert to AWS S3 SDK BucketCannedAcl string representation
    pub fn to_s3_acl_str(&self) -> &'static str {
        match self {
            BucketAcl::Private => "private",
            BucketAcl::PublicRead => "public-read",
            BucketAcl::PublicReadWrite => "public-read-write",
            BucketAcl::AuthenticatedRead => "authenticated-read",
        }
    }
}

/// Input for creating a new S3 bucket
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateBucketInput {
    /// The bucket name (must follow S3 naming rules)
    pub bucket_name: String,
    /// The AWS region where the bucket should be created
    pub region: String,
    /// Access control setting for the bucket
    #[serde(default)]
    pub acl: BucketAcl,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
}

/// Response from bucket creation
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateBucketResponse {
    /// The name of the created bucket
    pub bucket_name: String,
    /// The region where the bucket was created
    pub region: String,
    /// The ACL applied to the bucket
    pub acl: BucketAcl,
    /// The location path returned by S3 (usually the bucket path)
    pub location: Option<String>,
}

/// S3 Bucket information returned from list_buckets
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct S3BucketInfo {
    /// The bucket name
    pub name: String,
    /// Creation date (ISO 8601 string)
    pub created_at: String,
    /// AWS region where the bucket is located (optional, may not be available)
    pub region: Option<String>,
}

/// Input for getting bucket properties
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetBucketPropertiesInput {
    /// The bucket name
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
}

/// Bucket versioning status
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum VersioningStatus {
    /// Versioning is enabled
    Enabled,
    /// Versioning is suspended
    Suspended,
    /// Versioning has never been enabled (not set)
    Disabled,
}

/// Bucket encryption configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BucketEncryption {
    /// Whether encryption is enabled
    pub enabled: bool,
    /// Encryption algorithm (e.g., "AES256", "aws:kms")
    pub algorithm: Option<String>,
    /// KMS key ID if using KMS encryption
    pub kms_key_id: Option<String>,
}

/// A single bucket tag
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BucketTag {
    /// Tag key
    pub key: String,
    /// Tag value
    pub value: String,
}

/// Response from getting bucket properties
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetBucketPropertiesResponse {
    /// The bucket name
    pub bucket_name: String,
    /// Bucket region/location
    pub region: Option<String>,
    /// Creation date (if available from the bucket list)
    pub created_at: Option<String>,
    /// Versioning status
    pub versioning: VersioningStatus,
    /// Encryption configuration
    pub encryption: BucketEncryption,
    /// Bucket tags
    pub tags: Vec<BucketTag>,
}

/// Server-Side Encryption algorithm type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum EncryptionAlgorithm {
    /// AES-256 encryption (SSE-S3)
    #[serde(rename = "AES256")]
    Aes256,
    /// AWS KMS encryption (SSE-KMS)
    #[serde(rename = "aws:kms")]
    AwsKms,
    /// AWS KMS encryption with dual-layer (DSSE-KMS)
    #[serde(rename = "aws:kms:dsse")]
    AwsKmsDsse,
}

impl EncryptionAlgorithm {
    /// Convert to display string
    pub fn as_display_str(&self) -> &'static str {
        match self {
            EncryptionAlgorithm::Aes256 => "AES-256 (SSE-S3)",
            EncryptionAlgorithm::AwsKms => "AWS KMS (SSE-KMS)",
            EncryptionAlgorithm::AwsKmsDsse => "AWS KMS DSSE (DSSE-KMS)",
        }
    }
}

/// Input for getting bucket encryption configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetBucketEncryptionInput {
    /// The bucket name
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
}

/// Detailed bucket encryption configuration response
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetBucketEncryptionResponse {
    /// The bucket name
    pub bucket_name: String,
    /// Whether encryption is enabled
    pub enabled: bool,
    /// Encryption algorithm
    pub algorithm: Option<String>,
    /// KMS key ID if using KMS encryption
    pub kms_key_id: Option<String>,
    /// Whether bucket key is enabled (reduces KMS costs)
    pub bucket_key_enabled: bool,
}

/// Input for setting bucket encryption configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutBucketEncryptionInput {
    /// The bucket name
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// Encryption algorithm to use
    pub algorithm: EncryptionAlgorithm,
    /// KMS key ID (required for SSE-KMS, optional for DSSE-KMS)
    pub kms_key_id: Option<String>,
    /// Enable bucket key to reduce KMS costs
    pub bucket_key_enabled: Option<bool>,
}

/// Response from setting bucket encryption
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutBucketEncryptionResponse {
    /// The bucket name
    pub bucket_name: String,
    /// The encryption algorithm that was set
    pub algorithm: String,
    /// KMS key ID if using KMS encryption
    pub kms_key_id: Option<String>,
    /// Whether bucket key is enabled
    pub bucket_key_enabled: bool,
}

/// Input for deleting bucket encryption configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteBucketEncryptionInput {
    /// The bucket name
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
}

/// Input for getting bucket tagging
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetBucketTaggingInput {
    /// The bucket name
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
}

/// Response from getting bucket tagging
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetBucketTaggingResponse {
    /// The bucket name
    pub bucket_name: String,
    /// Bucket tags
    pub tags: Vec<BucketTag>,
}

/// Input for setting bucket tagging
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutBucketTaggingInput {
    /// The bucket name
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// Tags to set on the bucket
    pub tags: Vec<BucketTag>,
}

/// Response from setting bucket tagging
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutBucketTaggingResponse {
    /// The bucket name
    pub bucket_name: String,
    /// Number of tags that were set
    pub tags_count: usize,
}

/// Input for deleting bucket tagging
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteBucketTaggingInput {
    /// The bucket name
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
}

/// Input for getting bucket versioning status
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetBucketVersioningInput {
    /// The bucket name
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
}

/// Response from getting bucket versioning
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GetBucketVersioningResponse {
    /// The bucket name
    pub bucket_name: String,
    /// Versioning status
    pub status: VersioningStatus,
    /// MFA Delete status (if enabled)
    pub mfa_delete: Option<bool>,
}

/// Input for setting bucket versioning status
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutBucketVersioningInput {
    /// The bucket name
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// Whether to enable or suspend versioning
    pub enable: bool,
}

/// Response from setting bucket versioning
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutBucketVersioningResponse {
    /// The bucket name
    pub bucket_name: String,
    /// The new versioning status
    pub status: VersioningStatus,
}

/// Information about a specific object version
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ObjectVersionInfo {
    /// Object key
    pub key: String,
    /// Version ID
    pub version_id: String,
    /// Whether this is the latest version
    pub is_latest: bool,
    /// Last modified date (ISO 8601 string)
    pub last_modified: String,
    /// ETag of this version
    pub etag: Option<String>,
    /// Size of this version in bytes
    pub size: i64,
    /// Storage class
    pub storage_class: Option<String>,
    /// Owner information
    pub owner: Option<String>,
}

/// Information about a delete marker
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteMarkerInfo {
    /// Object key
    pub key: String,
    /// Version ID
    pub version_id: String,
    /// Whether this is the latest version
    pub is_latest: bool,
    /// Last modified date (ISO 8601 string)
    pub last_modified: String,
    /// Owner information
    pub owner: Option<String>,
}

/// Input for listing object versions
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListObjectVersionsInput {
    /// The bucket name
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// Optional prefix to filter objects
    pub prefix: Option<String>,
    /// Optional delimiter for grouping
    pub delimiter: Option<String>,
    /// Optional key marker for pagination
    pub key_marker: Option<String>,
    /// Optional version ID marker for pagination
    pub version_id_marker: Option<String>,
    /// Maximum number of versions to return (default: 1000)
    pub max_keys: Option<i32>,
}

/// Response from listing object versions
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListObjectVersionsResponse {
    /// The bucket name
    pub bucket_name: String,
    /// Object versions
    pub versions: Vec<ObjectVersionInfo>,
    /// Delete markers
    pub delete_markers: Vec<DeleteMarkerInfo>,
    /// Common prefixes (folders)
    pub common_prefixes: Vec<String>,
    /// Key marker for the next page
    pub next_key_marker: Option<String>,
    /// Version ID marker for the next page
    pub next_version_id_marker: Option<String>,
    /// Whether there are more results
    pub is_truncated: bool,
}

/// Input for deleting a specific object version
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteObjectVersionInput {
    /// The bucket name
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The object key
    pub object_key: String,
    /// The version ID to delete
    pub version_id: String,
}

/// Response from deleting an object version
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteObjectVersionResponse {
    /// The object key
    pub object_key: String,
    /// The version ID that was deleted
    pub version_id: String,
    /// Whether a delete marker was created
    pub delete_marker: bool,
    /// Version ID of the delete marker (if created)
    pub delete_marker_version_id: Option<String>,
}

/// Input for restoring a previous version (by copying it to become the latest)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreObjectVersionInput {
    /// The bucket name
    pub bucket_name: String,
    /// Connection ID to use for the S3 operation
    pub connection_id: String,
    /// The object key
    pub object_key: String,
    /// The version ID to restore
    pub version_id: String,
}

/// Response from restoring an object version
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreObjectVersionResponse {
    /// The object key
    pub object_key: String,
    /// The version ID that was restored
    pub restored_version_id: String,
    /// The new version ID (after copy)
    pub new_version_id: Option<String>,
    /// ETag of the restored object
    pub etag: Option<String>,
}

/// Bucket naming validation rules based on AWS S3 requirements
pub mod validation {
    use regex::Regex;
    use std::sync::LazyLock;

    /// Regex for valid bucket name characters
    static BUCKET_NAME_REGEX: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^[a-z0-9][a-z0-9.-]*[a-z0-9]$|^[a-z0-9]$").unwrap());

    /// Regex for IP address pattern (not allowed in bucket names)
    static IP_ADDRESS_REGEX: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$").unwrap());

    /// Validate an S3 bucket name according to AWS naming rules.
    ///
    /// Rules:
    /// - Must be between 3 and 63 characters long
    /// - Can only contain lowercase letters, numbers, hyphens, and periods
    /// - Must start and end with a letter or number
    /// - Cannot contain consecutive periods
    /// - Cannot be formatted as an IP address (e.g., 192.168.5.4)
    /// - Cannot start with 'xn--' (reserved prefix)
    /// - Cannot end with '-s3alias' (reserved suffix)
    /// - Cannot end with '--ol-s3' (reserved suffix for Object Lambda Access Points)
    ///
    /// Returns Ok(()) if valid, or Err with a descriptive error message if invalid.
    pub fn validate_bucket_name(name: &str) -> Result<(), String> {
        // Check length
        if name.len() < 3 {
            return Err("Bucket name must be at least 3 characters long".to_string());
        }
        if name.len() > 63 {
            return Err("Bucket name must be no more than 63 characters long".to_string());
        }

        // Check for lowercase only
        if name != name.to_lowercase() {
            return Err("Bucket name must contain only lowercase letters".to_string());
        }

        // Check valid character pattern
        if !BUCKET_NAME_REGEX.is_match(name) {
            return Err(
                "Bucket name can only contain lowercase letters, numbers, hyphens, and periods, \
                 and must start and end with a letter or number"
                    .to_string(),
            );
        }

        // Check for consecutive periods
        if name.contains("..") {
            return Err("Bucket name cannot contain consecutive periods".to_string());
        }

        // Check for adjacent period and hyphen
        if name.contains(".-") || name.contains("-.") {
            return Err("Bucket name cannot contain adjacent periods and hyphens".to_string());
        }

        // Check IP address format
        if IP_ADDRESS_REGEX.is_match(name) {
            return Err("Bucket name cannot be formatted as an IP address".to_string());
        }

        // Check reserved prefixes
        if name.starts_with("xn--") {
            return Err("Bucket name cannot start with 'xn--' (reserved prefix)".to_string());
        }
        if name.starts_with("sthree-") {
            return Err("Bucket name cannot start with 'sthree-' (reserved prefix)".to_string());
        }
        if name.starts_with("sthree-configurator") {
            return Err(
                "Bucket name cannot start with 'sthree-configurator' (reserved prefix)".to_string(),
            );
        }

        // Check reserved suffixes
        if name.ends_with("-s3alias") {
            return Err("Bucket name cannot end with '-s3alias' (reserved suffix)".to_string());
        }
        if name.ends_with("--ol-s3") {
            return Err("Bucket name cannot end with '--ol-s3' (reserved suffix)".to_string());
        }

        Ok(())
    }

    /// Validate an AWS region code
    pub fn validate_region(region: &str) -> Result<(), String> {
        if region.trim().is_empty() {
            return Err("Region cannot be empty".to_string());
        }

        // Basic format check: region should be lowercase with hyphens and optional numbers
        let valid_chars = region
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');

        if !valid_chars {
            return Err(
                "Region must contain only lowercase letters, numbers, and hyphens".to_string(),
            );
        }

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use validation::*;

    #[test]
    fn test_valid_bucket_names() {
        assert!(validate_bucket_name("my-bucket").is_ok());
        assert!(validate_bucket_name("mybucket123").is_ok());
        assert!(validate_bucket_name("my.bucket.name").is_ok());
        assert!(validate_bucket_name("123bucket").is_ok());
        assert!(validate_bucket_name("abc").is_ok());
    }

    #[test]
    fn test_invalid_bucket_names() {
        // Too short
        assert!(validate_bucket_name("ab").is_err());
        assert!(validate_bucket_name("a").is_err());

        // Too long (64 chars)
        assert!(validate_bucket_name(&"a".repeat(64)).is_err());

        // Uppercase letters
        assert!(validate_bucket_name("MyBucket").is_err());
        assert!(validate_bucket_name("MYBUCKET").is_err());

        // Invalid characters
        assert!(validate_bucket_name("my_bucket").is_err());
        assert!(validate_bucket_name("my bucket").is_err());

        // Consecutive periods
        assert!(validate_bucket_name("my..bucket").is_err());

        // Adjacent period and hyphen
        assert!(validate_bucket_name("my.-bucket").is_err());
        assert!(validate_bucket_name("my-.bucket").is_err());

        // IP address format
        assert!(validate_bucket_name("192.168.1.1").is_err());

        // Reserved prefixes
        assert!(validate_bucket_name("xn--mybucket").is_err());

        // Reserved suffixes
        assert!(validate_bucket_name("mybucket-s3alias").is_err());
        assert!(validate_bucket_name("mybucket--ol-s3").is_err());
    }

    #[test]
    fn test_bucket_acl_serialization() {
        assert_eq!(
            serde_json::to_string(&BucketAcl::Private).unwrap(),
            "\"private\""
        );
        assert_eq!(
            serde_json::to_string(&BucketAcl::PublicRead).unwrap(),
            "\"public-read\""
        );
        assert_eq!(
            serde_json::to_string(&BucketAcl::PublicReadWrite).unwrap(),
            "\"public-read-write\""
        );
    }

    #[test]
    fn test_bucket_acl_deserialization() {
        let acl: BucketAcl = serde_json::from_str("\"private\"").unwrap();
        assert_eq!(acl, BucketAcl::Private);

        let acl: BucketAcl = serde_json::from_str("\"public-read\"").unwrap();
        assert_eq!(acl, BucketAcl::PublicRead);
    }

    #[test]
    fn test_create_bucket_input_serialization() {
        let input = CreateBucketInput {
            bucket_name: "test-bucket".to_string(),
            region: "us-east-1".to_string(),
            acl: BucketAcl::Private,
            connection_id: "conn-123".to_string(),
        };

        let json = serde_json::to_string(&input).unwrap();
        assert!(json.contains("\"bucketName\":\"test-bucket\""));
        assert!(json.contains("\"region\":\"us-east-1\""));
        assert!(json.contains("\"acl\":\"private\""));
    }

    #[test]
    fn test_region_validation() {
        assert!(validate_region("us-east-1").is_ok());
        assert!(validate_region("eu-west-2").is_ok());
        assert!(validate_region("ap-southeast-1").is_ok());

        assert!(validate_region("").is_err());
        assert!(validate_region("   ").is_err());
        assert!(validate_region("US-EAST-1").is_err());
    }
}
