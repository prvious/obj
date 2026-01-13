//! Unified error handling system for the Obj application.
//!
//! This module provides:
//! - Structured error types with error codes
//! - User-friendly error messages
//! - Mappings for S3 SDK errors (future-ready)
//! - JSON-serializable error responses for the frontend

use serde::{Deserialize, Serialize};
use thiserror::Error;

/// Error codes for categorizing errors.
/// Format: E{category}{number}
/// Categories:
/// - 1xx: Validation errors
/// - 2xx: Serialization/deserialization errors
/// - 3xx: S3 connection errors
/// - 4xx: S3 operation errors
/// - 5xx: Authentication/authorization errors
/// - 9xx: Internal/unexpected errors
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ErrorCode {
    // Validation errors (1xx)
    /// E100: Generic validation error
    #[serde(rename = "E100")]
    ValidationError,
    /// E101: Connection name is required
    #[serde(rename = "E101")]
    ValidationNameRequired,
    /// E102: Endpoint URL is required
    #[serde(rename = "E102")]
    ValidationEndpointRequired,
    /// E103: Region is required
    #[serde(rename = "E103")]
    ValidationRegionRequired,
    /// E104: Access key is required
    #[serde(rename = "E104")]
    ValidationAccessKeyRequired,
    /// E105: Secret key is required
    #[serde(rename = "E105")]
    ValidationSecretKeyRequired,
    /// E106: Invalid endpoint URL format
    #[serde(rename = "E106")]
    ValidationInvalidEndpoint,
    /// E107: Invalid region format
    #[serde(rename = "E107")]
    ValidationInvalidRegion,

    // Serialization errors (2xx)
    /// E200: Failed to serialize data
    #[serde(rename = "E200")]
    SerializationFailed,
    /// E201: Failed to deserialize data
    #[serde(rename = "E201")]
    DeserializationFailed,
    /// E202: Invalid JSON format
    #[serde(rename = "E202")]
    InvalidJsonFormat,

    // S3 Connection errors (3xx)
    /// E300: Generic connection error
    #[serde(rename = "E300")]
    ConnectionFailed,
    /// E301: Connection timeout
    #[serde(rename = "E301")]
    ConnectionTimeout,
    /// E302: Cannot resolve endpoint
    #[serde(rename = "E302")]
    EndpointUnreachable,
    /// E303: SSL/TLS error
    #[serde(rename = "E303")]
    SslError,
    /// E304: Network error
    #[serde(rename = "E304")]
    NetworkError,

    // S3 Operation errors (4xx)
    /// E400: Generic S3 operation error
    #[serde(rename = "E400")]
    S3OperationFailed,
    /// E401: Bucket not found
    #[serde(rename = "E401")]
    BucketNotFound,
    /// E402: Object not found
    #[serde(rename = "E402")]
    ObjectNotFound,
    /// E403: Bucket already exists
    #[serde(rename = "E403")]
    BucketAlreadyExists,
    /// E404: Object already exists
    #[serde(rename = "E404")]
    ObjectAlreadyExists,
    /// E405: Invalid bucket name
    #[serde(rename = "E405")]
    InvalidBucketName,
    /// E406: Invalid object key
    #[serde(rename = "E406")]
    InvalidObjectKey,
    /// E407: Upload failed
    #[serde(rename = "E407")]
    UploadFailed,
    /// E408: Download failed
    #[serde(rename = "E408")]
    DownloadFailed,
    /// E409: Delete failed
    #[serde(rename = "E409")]
    DeleteFailed,
    /// E410: List operation failed
    #[serde(rename = "E410")]
    ListFailed,
    /// E411: Bucket not empty
    #[serde(rename = "E411")]
    BucketNotEmpty,

    // Authentication/Authorization errors (5xx)
    /// E500: Generic authentication error
    #[serde(rename = "E500")]
    AuthenticationFailed,
    /// E501: Invalid credentials
    #[serde(rename = "E501")]
    InvalidCredentials,
    /// E502: Access denied
    #[serde(rename = "E502")]
    AccessDenied,
    /// E503: Credentials expired
    #[serde(rename = "E503")]
    CredentialsExpired,
    /// E504: Missing permissions
    #[serde(rename = "E504")]
    InsufficientPermissions,

    // Internal errors (9xx)
    /// E900: Internal error
    #[serde(rename = "E900")]
    InternalError,
    /// E901: Unexpected error
    #[serde(rename = "E901")]
    UnexpectedError,
}

impl ErrorCode {
    /// Get the numeric code as a string (e.g., "E100")
    pub fn as_str(&self) -> &'static str {
        match self {
            // Validation errors
            ErrorCode::ValidationError => "E100",
            ErrorCode::ValidationNameRequired => "E101",
            ErrorCode::ValidationEndpointRequired => "E102",
            ErrorCode::ValidationRegionRequired => "E103",
            ErrorCode::ValidationAccessKeyRequired => "E104",
            ErrorCode::ValidationSecretKeyRequired => "E105",
            ErrorCode::ValidationInvalidEndpoint => "E106",
            ErrorCode::ValidationInvalidRegion => "E107",

            // Serialization errors
            ErrorCode::SerializationFailed => "E200",
            ErrorCode::DeserializationFailed => "E201",
            ErrorCode::InvalidJsonFormat => "E202",

            // Connection errors
            ErrorCode::ConnectionFailed => "E300",
            ErrorCode::ConnectionTimeout => "E301",
            ErrorCode::EndpointUnreachable => "E302",
            ErrorCode::SslError => "E303",
            ErrorCode::NetworkError => "E304",

            // S3 Operation errors
            ErrorCode::S3OperationFailed => "E400",
            ErrorCode::BucketNotFound => "E401",
            ErrorCode::ObjectNotFound => "E402",
            ErrorCode::BucketAlreadyExists => "E403",
            ErrorCode::ObjectAlreadyExists => "E404",
            ErrorCode::InvalidBucketName => "E405",
            ErrorCode::InvalidObjectKey => "E406",
            ErrorCode::UploadFailed => "E407",
            ErrorCode::DownloadFailed => "E408",
            ErrorCode::DeleteFailed => "E409",
            ErrorCode::ListFailed => "E410",
            ErrorCode::BucketNotEmpty => "E411",

            // Authentication errors
            ErrorCode::AuthenticationFailed => "E500",
            ErrorCode::InvalidCredentials => "E501",
            ErrorCode::AccessDenied => "E502",
            ErrorCode::CredentialsExpired => "E503",
            ErrorCode::InsufficientPermissions => "E504",

            // Internal errors
            ErrorCode::InternalError => "E900",
            ErrorCode::UnexpectedError => "E901",
        }
    }
}

impl std::fmt::Display for ErrorCode {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.as_str())
    }
}

/// Application error type with structured error information.
#[derive(Debug, Error)]
pub enum AppError {
    // Validation errors
    #[error("{0}")]
    ValidationError(String),

    #[error("Connection name is required")]
    ValidationNameRequired,

    #[error("Endpoint URL is required")]
    ValidationEndpointRequired,

    #[error("Region is required")]
    ValidationRegionRequired,

    #[error("Access key is required")]
    ValidationAccessKeyRequired,

    #[error("Secret key is required")]
    ValidationSecretKeyRequired,

    #[error("Invalid endpoint URL: {0}")]
    ValidationInvalidEndpoint(String),

    #[error("Invalid region: {0}")]
    ValidationInvalidRegion(String),

    // Serialization errors
    #[error("Failed to serialize data: {0}")]
    SerializationFailed(String),

    #[error("Failed to deserialize data: {0}")]
    DeserializationFailed(String),

    #[error("Invalid JSON format: {0}")]
    InvalidJsonFormat(String),

    // S3 Connection errors
    #[error("Failed to connect to S3: {0}")]
    ConnectionFailed(String),

    #[error("Connection timed out. Please check your network and endpoint settings.")]
    ConnectionTimeout,

    #[error("Cannot reach endpoint '{0}'. Please verify the URL is correct.")]
    EndpointUnreachable(String),

    #[error("SSL/TLS error: {0}. Check if the endpoint requires HTTPS.")]
    SslError(String),

    #[error("Network error: {0}")]
    NetworkError(String),

    // S3 Operation errors
    #[error("S3 operation failed: {0}")]
    S3OperationFailed(String),

    #[error("Bucket '{0}' not found. Please check the bucket name.")]
    BucketNotFound(String),

    #[error("Object '{0}' not found in bucket.")]
    ObjectNotFound(String),

    #[error("Bucket '{0}' already exists.")]
    BucketAlreadyExists(String),

    #[error("Object '{0}' already exists.")]
    ObjectAlreadyExists(String),

    #[error("Invalid bucket name '{0}': {1}")]
    InvalidBucketName(String, String),

    #[error("Invalid object key '{0}': {1}")]
    InvalidObjectKey(String, String),

    #[error("Failed to upload '{0}': {1}")]
    UploadFailed(String, String),

    #[error("Failed to download '{0}': {1}")]
    DownloadFailed(String, String),

    #[error("Failed to delete '{0}': {1}")]
    DeleteFailed(String, String),

    #[error("Failed to list objects: {0}")]
    ListFailed(String),

    #[error("Bucket '{0}' is not empty. Delete all objects before deleting the bucket.")]
    BucketNotEmpty(String),

    // Authentication errors
    #[error("Authentication failed. Please check your credentials.")]
    AuthenticationFailed,

    #[error("Invalid credentials. The access key or secret key is incorrect.")]
    InvalidCredentials,

    #[error("Access denied. You don't have permission to perform this action.")]
    AccessDenied,

    #[error("Credentials have expired. Please update your access keys.")]
    CredentialsExpired,

    #[error("Insufficient permissions for '{0}'. Required permission: {1}")]
    InsufficientPermissions(String, String),

    // Resource not found errors
    #[error("{0}")]
    NotFound(String),

    // Internal errors
    #[error("Internal error: {0}")]
    InternalError(String),

    #[error("An unexpected error occurred: {0}")]
    UnexpectedError(String),
}

impl AppError {
    /// Get the error code for this error.
    pub fn code(&self) -> ErrorCode {
        match self {
            AppError::ValidationError(_) => ErrorCode::ValidationError,
            AppError::ValidationNameRequired => ErrorCode::ValidationNameRequired,
            AppError::ValidationEndpointRequired => ErrorCode::ValidationEndpointRequired,
            AppError::ValidationRegionRequired => ErrorCode::ValidationRegionRequired,
            AppError::ValidationAccessKeyRequired => ErrorCode::ValidationAccessKeyRequired,
            AppError::ValidationSecretKeyRequired => ErrorCode::ValidationSecretKeyRequired,
            AppError::ValidationInvalidEndpoint(_) => ErrorCode::ValidationInvalidEndpoint,
            AppError::ValidationInvalidRegion(_) => ErrorCode::ValidationInvalidRegion,

            AppError::SerializationFailed(_) => ErrorCode::SerializationFailed,
            AppError::DeserializationFailed(_) => ErrorCode::DeserializationFailed,
            AppError::InvalidJsonFormat(_) => ErrorCode::InvalidJsonFormat,

            AppError::ConnectionFailed(_) => ErrorCode::ConnectionFailed,
            AppError::ConnectionTimeout => ErrorCode::ConnectionTimeout,
            AppError::EndpointUnreachable(_) => ErrorCode::EndpointUnreachable,
            AppError::SslError(_) => ErrorCode::SslError,
            AppError::NetworkError(_) => ErrorCode::NetworkError,

            AppError::S3OperationFailed(_) => ErrorCode::S3OperationFailed,
            AppError::BucketNotFound(_) => ErrorCode::BucketNotFound,
            AppError::ObjectNotFound(_) => ErrorCode::ObjectNotFound,
            AppError::BucketAlreadyExists(_) => ErrorCode::BucketAlreadyExists,
            AppError::ObjectAlreadyExists(_) => ErrorCode::ObjectAlreadyExists,
            AppError::InvalidBucketName(_, _) => ErrorCode::InvalidBucketName,
            AppError::InvalidObjectKey(_, _) => ErrorCode::InvalidObjectKey,
            AppError::UploadFailed(_, _) => ErrorCode::UploadFailed,
            AppError::DownloadFailed(_, _) => ErrorCode::DownloadFailed,
            AppError::DeleteFailed(_, _) => ErrorCode::DeleteFailed,
            AppError::ListFailed(_) => ErrorCode::ListFailed,
            AppError::BucketNotEmpty(_) => ErrorCode::BucketNotEmpty,

            AppError::AuthenticationFailed => ErrorCode::AuthenticationFailed,
            AppError::InvalidCredentials => ErrorCode::InvalidCredentials,
            AppError::AccessDenied => ErrorCode::AccessDenied,
            AppError::CredentialsExpired => ErrorCode::CredentialsExpired,
            AppError::InsufficientPermissions(_, _) => ErrorCode::InsufficientPermissions,

            AppError::NotFound(_) => ErrorCode::ObjectNotFound,

            AppError::InternalError(_) => ErrorCode::InternalError,
            AppError::UnexpectedError(_) => ErrorCode::UnexpectedError,
        }
    }

    /// Get a user-friendly message for this error.
    pub fn user_message(&self) -> String {
        self.to_string()
    }

    /// Get actionable suggestions for resolving this error.
    pub fn suggestions(&self) -> Vec<String> {
        match self {
            AppError::ValidationNameRequired => {
                vec!["Enter a name for your connection.".to_string()]
            }
            AppError::ValidationEndpointRequired => {
                vec![
                    "Enter the S3 endpoint URL.".to_string(),
                    "For AWS S3, use: https://s3.amazonaws.com".to_string(),
                    "For MinIO, use your server URL (e.g., https://play.min.io)".to_string(),
                ]
            }
            AppError::ValidationRegionRequired => {
                vec![
                    "Enter the AWS region (e.g., us-east-1).".to_string(),
                    "For non-AWS providers, you may use any valid region string.".to_string(),
                ]
            }
            AppError::ValidationAccessKeyRequired => {
                vec![
                    "Enter your access key ID.".to_string(),
                    "You can find this in your provider's console.".to_string(),
                ]
            }
            AppError::ValidationSecretKeyRequired => {
                vec![
                    "Enter your secret access key.".to_string(),
                    "Keep this key secure and never share it.".to_string(),
                ]
            }
            AppError::ValidationInvalidEndpoint(_) => {
                vec![
                    "Check that the URL is valid and includes the protocol (https://).".to_string(),
                    "Example: https://s3.amazonaws.com".to_string(),
                ]
            }
            AppError::ValidationInvalidRegion(_) => {
                vec![
                    "Check that the region code is valid.".to_string(),
                    "Common regions: us-east-1, us-west-2, eu-west-1".to_string(),
                ]
            }
            AppError::ConnectionTimeout => {
                vec![
                    "Check your internet connection.".to_string(),
                    "Verify the endpoint URL is correct.".to_string(),
                    "The server may be temporarily unavailable.".to_string(),
                ]
            }
            AppError::EndpointUnreachable(_) => {
                vec![
                    "Verify the endpoint URL is correct.".to_string(),
                    "Check if the server is running.".to_string(),
                    "Ensure your firewall allows the connection.".to_string(),
                ]
            }
            AppError::InvalidCredentials => {
                vec![
                    "Double-check your access key and secret key.".to_string(),
                    "Ensure there are no extra spaces in your credentials.".to_string(),
                    "Verify the credentials are for the correct provider.".to_string(),
                ]
            }
            AppError::AccessDenied => {
                vec![
                    "Check that your credentials have the required permissions.".to_string(),
                    "Verify the bucket policy allows this action.".to_string(),
                    "Contact your administrator if you need access.".to_string(),
                ]
            }
            AppError::BucketNotFound(_) => {
                vec![
                    "Check the bucket name for typos.".to_string(),
                    "Ensure the bucket exists in this region.".to_string(),
                    "Verify you have permission to access this bucket.".to_string(),
                ]
            }
            AppError::BucketNotEmpty(_) => {
                vec![
                    "Delete all objects in the bucket first.".to_string(),
                    "You can use the object browser to view and delete objects.".to_string(),
                ]
            }
            AppError::CredentialsExpired => {
                vec![
                    "Generate new access keys in your provider's console.".to_string(),
                    "Update the connection with the new credentials.".to_string(),
                ]
            }
            _ => vec![],
        }
    }

    /// Convert to an ErrorResponse for sending to the frontend.
    pub fn to_response(&self) -> ErrorResponse {
        ErrorResponse {
            code: self.code(),
            message: self.user_message(),
            suggestions: self.suggestions(),
            details: None,
        }
    }

    /// Convert to an ErrorResponse with additional technical details.
    pub fn to_response_with_details(&self, details: impl Into<String>) -> ErrorResponse {
        ErrorResponse {
            code: self.code(),
            message: self.user_message(),
            suggestions: self.suggestions(),
            details: Some(details.into()),
        }
    }
}

/// Error response structure for sending to the frontend.
/// This is serialized to JSON and sent as the error payload.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorResponse {
    /// Error code for programmatic handling
    pub code: ErrorCode,
    /// User-friendly error message
    pub message: String,
    /// Actionable suggestions for resolving the error
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub suggestions: Vec<String>,
    /// Technical details (optional, for debugging)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<String>,
}

impl ErrorResponse {
    /// Create a new error response.
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            suggestions: Vec::new(),
            details: None,
        }
    }

    /// Add suggestions to the error response.
    pub fn with_suggestions(mut self, suggestions: Vec<String>) -> Self {
        self.suggestions = suggestions;
        self
    }

    /// Add technical details to the error response.
    pub fn with_details(mut self, details: impl Into<String>) -> Self {
        self.details = Some(details.into());
        self
    }
}

impl std::fmt::Display for ErrorResponse {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "[{}] {}", self.code, self.message)
    }
}

impl From<AppError> for ErrorResponse {
    fn from(err: AppError) -> Self {
        err.to_response()
    }
}

// Implement From<serde_json::Error> for AppError
impl From<serde_json::Error> for AppError {
    fn from(err: serde_json::Error) -> Self {
        if err.is_syntax() || err.is_eof() {
            AppError::InvalidJsonFormat(err.to_string())
        } else if err.is_data() {
            AppError::DeserializationFailed(err.to_string())
        } else {
            AppError::SerializationFailed(err.to_string())
        }
    }
}

/// Module for mapping S3 SDK errors to AppError.
/// This is ready for when the AWS SDK is added.
pub mod s3_error_mapping {
    use super::*;

    /// Map an S3 error code string to an AppError.
    /// This function handles common S3 error codes from the AWS SDK.
    pub fn map_s3_error_code(error_code: &str, message: &str) -> AppError {
        match error_code {
            // Authentication errors
            "InvalidAccessKeyId" | "SignatureDoesNotMatch" => AppError::InvalidCredentials,
            "AccessDenied" => AppError::AccessDenied,
            "ExpiredToken" | "ExpiredTokenException" => AppError::CredentialsExpired,

            // Bucket errors
            "NoSuchBucket" => {
                AppError::BucketNotFound(extract_bucket_name(message).unwrap_or_default())
            }
            "BucketAlreadyExists" | "BucketAlreadyOwnedByYou" => {
                AppError::BucketAlreadyExists(extract_bucket_name(message).unwrap_or_default())
            }
            "BucketNotEmpty" => {
                AppError::BucketNotEmpty(extract_bucket_name(message).unwrap_or_default())
            }
            "InvalidBucketName" => AppError::InvalidBucketName(
                extract_bucket_name(message).unwrap_or_default(),
                message.to_string(),
            ),

            // Object errors
            "NoSuchKey" => {
                AppError::ObjectNotFound(extract_object_key(message).unwrap_or_default())
            }

            // Network/Connection errors
            "RequestTimeout" | "RequestTimeoutException" => AppError::ConnectionTimeout,
            "ServiceUnavailable" => {
                AppError::EndpointUnreachable("Service temporarily unavailable".to_string())
            }

            // Operation errors
            "SlowDown" => AppError::S3OperationFailed(
                "Rate limit exceeded. Please try again later.".to_string(),
            ),

            // Fallback
            _ => AppError::S3OperationFailed(format!("{}: {}", error_code, message)),
        }
    }

    /// Map a network/HTTP error to an AppError.
    pub fn map_network_error(error_message: &str) -> AppError {
        let msg_lower = error_message.to_lowercase();

        if msg_lower.contains("timeout") {
            AppError::ConnectionTimeout
        } else if msg_lower.contains("ssl")
            || msg_lower.contains("tls")
            || msg_lower.contains("certificate")
        {
            AppError::SslError(error_message.to_string())
        } else if msg_lower.contains("dns")
            || msg_lower.contains("resolve")
            || msg_lower.contains("host")
        {
            AppError::EndpointUnreachable(error_message.to_string())
        } else if msg_lower.contains("connection refused") || msg_lower.contains("connect") {
            AppError::ConnectionFailed(error_message.to_string())
        } else {
            AppError::NetworkError(error_message.to_string())
        }
    }

    /// Helper to extract bucket name from error message.
    fn extract_bucket_name(message: &str) -> Option<String> {
        // Common patterns in S3 error messages
        if let Some(start) = message.find("bucket: ") {
            let rest = &message[start + 8..];
            if let Some(end) = rest.find(|c: char| c.is_whitespace() || c == '\'' || c == '"') {
                return Some(rest[..end].to_string());
            }
            return Some(rest.to_string());
        }
        None
    }

    /// Helper to extract object key from error message.
    fn extract_object_key(message: &str) -> Option<String> {
        if let Some(start) = message.find("key: ") {
            let rest = &message[start + 5..];
            if let Some(end) = rest.find(|c: char| c.is_whitespace() || c == '\'' || c == '"') {
                return Some(rest[..end].to_string());
            }
            return Some(rest.to_string());
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_error_code_serialization() {
        let code = ErrorCode::ValidationNameRequired;
        let json = serde_json::to_string(&code).unwrap();
        assert_eq!(json, "\"E101\"");

        let deserialized: ErrorCode = serde_json::from_str(&json).unwrap();
        assert_eq!(deserialized, ErrorCode::ValidationNameRequired);
    }

    #[test]
    fn test_error_response_serialization() {
        let response = ErrorResponse::new(
            ErrorCode::ValidationNameRequired,
            "Connection name is required",
        )
        .with_suggestions(vec!["Enter a name for your connection.".to_string()]);

        let json = serde_json::to_string_pretty(&response).unwrap();
        assert!(json.contains("\"code\": \"E101\""));
        assert!(json.contains("Connection name is required"));
        assert!(json.contains("Enter a name for your connection"));
    }

    #[test]
    fn test_app_error_to_response() {
        let error = AppError::ValidationNameRequired;
        let response = error.to_response();

        assert_eq!(response.code, ErrorCode::ValidationNameRequired);
        assert_eq!(response.message, "Connection name is required");
        assert!(!response.suggestions.is_empty());
    }

    #[test]
    fn test_serde_json_error_conversion() {
        let json = "{ invalid json }";
        let result: Result<serde_json::Value, _> = serde_json::from_str(json);
        let app_error: AppError = result.unwrap_err().into();

        assert_eq!(app_error.code(), ErrorCode::InvalidJsonFormat);
    }

    #[test]
    fn test_s3_error_code_mapping() {
        use s3_error_mapping::map_s3_error_code;

        let error = map_s3_error_code("InvalidAccessKeyId", "The access key is invalid");
        assert_eq!(error.code(), ErrorCode::InvalidCredentials);

        let error = map_s3_error_code("NoSuchBucket", "The bucket: my-bucket does not exist");
        assert_eq!(error.code(), ErrorCode::BucketNotFound);

        let error = map_s3_error_code("AccessDenied", "Access denied");
        assert_eq!(error.code(), ErrorCode::AccessDenied);
    }
}
