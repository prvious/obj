//! S3 Client initialization and configuration
//!
//! This module handles creating S3 clients for different providers
//! with proper configuration for endpoints, credentials, and path styles.
//!
//! ## Supported Providers
//!
//! - **AWS S3** - Amazon's S3 service with virtual-hosted style URLs
//! - **MinIO** - Self-hosted S3-compatible storage (requires path-style URLs)
//! - **Wasabi** - Hot cloud storage with S3 API
//! - **DigitalOcean Spaces** - Object storage with CDN
//! - **Backblaze B2** - Cloud storage with S3-compatible API
//! - **Custom** - Any S3-compatible endpoint (path-style URLs recommended)

use aws_config::BehaviorVersion;
use aws_credential_types::Credentials;
use aws_sdk_s3::{config::Region, Client};

use crate::errors::{s3_error_mapping, AppError};
use crate::models::{S3ConnectionConfig, S3Provider};

/// Default endpoint URLs for supported providers
pub mod provider_defaults {
    use super::S3Provider;

    /// Get the default endpoint URL for a provider
    pub fn default_endpoint(provider: &S3Provider) -> &'static str {
        match provider {
            S3Provider::AwsS3 => "https://s3.amazonaws.com",
            S3Provider::MinIO => "", // User must provide endpoint
            S3Provider::Wasabi => "https://s3.wasabisys.com",
            S3Provider::DigitalOceanSpaces => "", // Requires region-specific endpoint
            S3Provider::Backblaze => "",          // Requires account-specific endpoint
            S3Provider::CloudflareR2 => "",       // Requires account-specific endpoint
            S3Provider::Custom => "",             // User must provide endpoint
        }
    }

    /// Get the default region for a provider
    pub fn default_region(provider: &S3Provider) -> &'static str {
        match provider {
            S3Provider::AwsS3 => "us-east-1",
            S3Provider::MinIO => "us-east-1",
            S3Provider::Wasabi => "us-east-1",
            S3Provider::DigitalOceanSpaces => "nyc3",
            S3Provider::Backblaze => "us-west-000",
            S3Provider::CloudflareR2 => "auto",
            S3Provider::Custom => "us-east-1",
        }
    }

    /// Check if provider requires endpoint URL from user
    pub fn requires_endpoint(provider: &S3Provider) -> bool {
        matches!(
            provider,
            S3Provider::MinIO
                | S3Provider::DigitalOceanSpaces
                | S3Provider::Backblaze
                | S3Provider::CloudflareR2
                | S3Provider::Custom
        )
    }

    /// Get a user-friendly description of the provider
    pub fn provider_description(provider: &S3Provider) -> &'static str {
        match provider {
            S3Provider::AwsS3 => "Amazon S3",
            S3Provider::MinIO => "MinIO (self-hosted)",
            S3Provider::Wasabi => "Wasabi Hot Cloud Storage",
            S3Provider::DigitalOceanSpaces => "DigitalOcean Spaces",
            S3Provider::Backblaze => "Backblaze B2",
            S3Provider::CloudflareR2 => "Cloudflare R2",
            S3Provider::Custom => "Custom S3-compatible",
        }
    }
}

/// Create an S3 client from a connection configuration
pub async fn create_s3_client(config: &S3ConnectionConfig) -> Client {
    let credentials = Credentials::new(
        &config.credentials.access_key,
        &config.credentials.secret_key,
        None, // session token
        None, // expiry
        "obj-app",
    );

    let region = Region::new(config.region.clone());

    let mut s3_config_builder = aws_sdk_s3::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .region(region)
        .credentials_provider(credentials)
        .force_path_style(config.path_style);

    // Set custom endpoint for non-AWS providers or custom endpoints
    if !config.endpoint.is_empty() {
        s3_config_builder = s3_config_builder.endpoint_url(&config.endpoint);
    }

    let s3_config = s3_config_builder.build();
    Client::from_conf(s3_config)
}

/// Create an S3 client from individual parameters
/// This is useful when you don't have a full S3ConnectionConfig
pub async fn create_s3_client_from_params(
    endpoint: &str,
    region: &str,
    access_key: &str,
    secret_key: &str,
    path_style: bool,
) -> Client {
    let credentials = Credentials::new(
        access_key, secret_key, None, // session token
        None, // expiry
        "obj-app",
    );

    let region = Region::new(region.to_string());

    let mut s3_config_builder = aws_sdk_s3::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .region(region)
        .credentials_provider(credentials)
        .force_path_style(path_style);

    if !endpoint.is_empty() {
        s3_config_builder = s3_config_builder.endpoint_url(endpoint);
    }

    let s3_config = s3_config_builder.build();
    Client::from_conf(s3_config)
}

/// Determine if path style should be used based on provider
pub fn should_use_path_style(provider: &S3Provider) -> bool {
    matches!(provider, S3Provider::MinIO | S3Provider::Custom)
}

/// Test an S3 connection by attempting to list buckets
///
/// This function validates that:
/// 1. The endpoint is reachable
/// 2. The credentials are valid
/// 3. The connection can perform basic S3 operations
///
/// # Arguments
/// * `config` - The S3 connection configuration to test
///
/// # Returns
/// * `Ok(())` - Connection is valid and working
/// * `Err(AppError)` - Connection failed with specific error details
pub async fn test_connection(config: &S3ConnectionConfig) -> Result<(), AppError> {
    let client = create_s3_client(config).await;

    // Try to list buckets as a connection test
    // This validates credentials and endpoint connectivity
    client.list_buckets().send().await.map_err(|err| {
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

    Ok(())
}

/// Test an S3 connection using individual parameters
///
/// This is useful for testing connections before they are saved.
///
/// # Arguments
/// * `endpoint` - S3 endpoint URL
/// * `region` - AWS region
/// * `access_key` - Access key ID
/// * `secret_key` - Secret access key
/// * `path_style` - Whether to use path-style URLs
///
/// # Returns
/// * `Ok(())` - Connection is valid and working
/// * `Err(AppError)` - Connection failed with specific error details
pub async fn test_connection_with_params(
    endpoint: &str,
    region: &str,
    access_key: &str,
    secret_key: &str,
    path_style: bool,
) -> Result<(), AppError> {
    let client =
        create_s3_client_from_params(endpoint, region, access_key, secret_key, path_style).await;

    // Try to list buckets as a connection test
    client.list_buckets().send().await.map_err(|err| {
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

#[cfg(test)]
mod tests {
    use super::*;
    use provider_defaults::*;

    #[test]
    fn test_path_style_detection() {
        assert!(should_use_path_style(&S3Provider::MinIO));
        assert!(should_use_path_style(&S3Provider::Custom));
        assert!(!should_use_path_style(&S3Provider::AwsS3));
        assert!(!should_use_path_style(&S3Provider::Wasabi));
        assert!(!should_use_path_style(&S3Provider::DigitalOceanSpaces));
        assert!(!should_use_path_style(&S3Provider::Backblaze));
    }

    #[test]
    fn test_provider_default_endpoints() {
        assert_eq!(
            default_endpoint(&S3Provider::AwsS3),
            "https://s3.amazonaws.com"
        );
        assert_eq!(
            default_endpoint(&S3Provider::Wasabi),
            "https://s3.wasabisys.com"
        );
        assert_eq!(default_endpoint(&S3Provider::MinIO), "");
        assert_eq!(default_endpoint(&S3Provider::Custom), "");
    }

    #[test]
    fn test_provider_default_regions() {
        assert_eq!(default_region(&S3Provider::AwsS3), "us-east-1");
        assert_eq!(default_region(&S3Provider::MinIO), "us-east-1");
        assert_eq!(default_region(&S3Provider::DigitalOceanSpaces), "nyc3");
        assert_eq!(default_region(&S3Provider::Backblaze), "us-west-000");
    }

    #[test]
    fn test_requires_endpoint() {
        assert!(!requires_endpoint(&S3Provider::AwsS3));
        assert!(!requires_endpoint(&S3Provider::Wasabi));
        assert!(requires_endpoint(&S3Provider::MinIO));
        assert!(requires_endpoint(&S3Provider::DigitalOceanSpaces));
        assert!(requires_endpoint(&S3Provider::Backblaze));
        assert!(requires_endpoint(&S3Provider::Custom));
    }

    #[test]
    fn test_provider_descriptions() {
        assert_eq!(provider_description(&S3Provider::AwsS3), "Amazon S3");
        assert_eq!(
            provider_description(&S3Provider::MinIO),
            "MinIO (self-hosted)"
        );
        assert_eq!(
            provider_description(&S3Provider::Wasabi),
            "Wasabi Hot Cloud Storage"
        );
        assert_eq!(
            provider_description(&S3Provider::DigitalOceanSpaces),
            "DigitalOcean Spaces"
        );
        assert_eq!(provider_description(&S3Provider::Backblaze), "Backblaze B2");
        assert_eq!(
            provider_description(&S3Provider::Custom),
            "Custom S3-compatible"
        );
    }
}
