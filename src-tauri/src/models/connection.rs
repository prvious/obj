use serde::{Deserialize, Serialize};

/// Connection profile for organizing connections
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
pub enum ConnectionProfile {
    #[serde(rename = "PRODUCTION")]
    Production,
    #[serde(rename = "STAGING")]
    Staging,
    #[serde(rename = "DEVELOPMENT")]
    Development,
    #[serde(rename = "PERSONAL")]
    Personal,
    #[serde(rename = "TESTING")]
    Testing,
    #[default]
    #[serde(rename = "NONE")]
    None,
}

/// Supported S3-compatible storage providers
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum S3Provider {
    #[serde(rename = "AWS_S3")]
    AwsS3,
    #[serde(rename = "MINIO")]
    MinIO,
    #[serde(rename = "WASABI")]
    Wasabi,
    #[serde(rename = "DIGITALOCEAN_SPACES")]
    DigitalOceanSpaces,
    #[serde(rename = "BACKBLAZE")]
    Backblaze,
    #[serde(rename = "CLOUDFLARE_R2")]
    CloudflareR2,
    #[serde(rename = "CUSTOM")]
    Custom,
}

impl Default for S3Provider {
    fn default() -> Self {
        S3Provider::AwsS3
    }
}

/// S3 connection credentials
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct S3Credentials {
    pub access_key: String,
    pub secret_key: String,
}

impl S3Credentials {
    pub fn new(access_key: impl Into<String>, secret_key: impl Into<String>) -> Self {
        Self {
            access_key: access_key.into(),
            secret_key: secret_key.into(),
        }
    }
}

/// Configuration for an S3 connection
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct S3ConnectionConfig {
    /// Unique identifier for the connection
    pub id: String,
    /// User-friendly name for the connection
    pub name: String,
    /// S3 endpoint URL (e.g., "https://s3.amazonaws.com" or custom endpoint)
    pub endpoint: String,
    /// AWS region (e.g., "us-east-1")
    pub region: String,
    /// Connection credentials
    pub credentials: S3Credentials,
    /// Storage provider type
    pub provider: S3Provider,
    /// Whether to use path-style URLs (required for some providers like MinIO)
    #[serde(default)]
    pub path_style: bool,
    /// Profile for organizing connections (Production, Staging, etc.)
    #[serde(default)]
    pub profile: ConnectionProfile,
}

impl S3ConnectionConfig {
    pub fn new(
        id: impl Into<String>,
        name: impl Into<String>,
        endpoint: impl Into<String>,
        region: impl Into<String>,
        credentials: S3Credentials,
        provider: S3Provider,
    ) -> Self {
        let path_style = matches!(provider, S3Provider::MinIO | S3Provider::Custom);
        Self {
            id: id.into(),
            name: name.into(),
            endpoint: endpoint.into(),
            region: region.into(),
            credentials,
            provider,
            path_style,
            profile: ConnectionProfile::default(),
        }
    }

    /// Create a new connection with a generated UUID
    pub fn with_generated_id(
        name: impl Into<String>,
        endpoint: impl Into<String>,
        region: impl Into<String>,
        credentials: S3Credentials,
        provider: S3Provider,
    ) -> Self {
        Self::new(
            generate_uuid(),
            name,
            endpoint,
            region,
            credentials,
            provider,
        )
    }

    /// Convert to a sanitized version (without secret key) for display purposes
    pub fn to_sanitized(&self) -> S3ConnectionSanitized {
        S3ConnectionSanitized {
            id: self.id.clone(),
            name: self.name.clone(),
            endpoint: self.endpoint.clone(),
            region: self.region.clone(),
            access_key: self.credentials.access_key.clone(),
            provider: self.provider.clone(),
            path_style: self.path_style,
            profile: self.profile.clone(),
        }
    }

    /// Serialize to JSON string for storage
    pub fn to_json(&self) -> Result<String, serde_json::Error> {
        serde_json::to_string(self)
    }

    /// Serialize to pretty JSON string
    pub fn to_json_pretty(&self) -> Result<String, serde_json::Error> {
        serde_json::to_string_pretty(self)
    }

    /// Deserialize from JSON string
    pub fn from_json(json: &str) -> Result<Self, serde_json::Error> {
        serde_json::from_str(json)
    }
}

/// Sanitized version of S3ConnectionConfig (without secret key)
/// Used for displaying connection info to users
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct S3ConnectionSanitized {
    pub id: String,
    pub name: String,
    pub endpoint: String,
    pub region: String,
    pub access_key: String,
    pub provider: S3Provider,
    pub path_style: bool,
    #[serde(default)]
    pub profile: ConnectionProfile,
}

/// Input for creating a new S3 connection
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateConnectionInput {
    pub name: String,
    pub endpoint: String,
    pub region: String,
    pub access_key: String,
    pub secret_key: String,
    pub provider: S3Provider,
    #[serde(default)]
    pub path_style: Option<bool>,
    #[serde(default)]
    pub profile: Option<ConnectionProfile>,
}

impl CreateConnectionInput {
    pub fn into_config(self) -> S3ConnectionConfig {
        let path_style = self
            .path_style
            .unwrap_or_else(|| matches!(self.provider, S3Provider::MinIO | S3Provider::Custom));

        S3ConnectionConfig {
            id: generate_uuid(),
            name: self.name,
            endpoint: self.endpoint,
            region: self.region,
            credentials: S3Credentials::new(self.access_key, self.secret_key),
            provider: self.provider,
            path_style,
            profile: self.profile.unwrap_or_default(),
        }
    }
}

/// Generate a simple UUID v4
fn generate_uuid() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};

    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();

    format!(
        "{:x}-{:x}-{:x}-{:x}",
        (timestamp >> 96) as u32,
        (timestamp >> 64) as u32,
        (timestamp >> 32) as u32,
        timestamp as u32
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_connection_serialization() {
        let config = S3ConnectionConfig::new(
            "test-id-123",
            "My AWS Connection",
            "https://s3.amazonaws.com",
            "us-east-1",
            S3Credentials::new(
                "AKIAIOSFODNN7EXAMPLE",
                "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
            ),
            S3Provider::AwsS3,
        );

        let json = config.to_json().unwrap();
        let deserialized = S3ConnectionConfig::from_json(&json).unwrap();

        assert_eq!(config.id, deserialized.id);
        assert_eq!(config.name, deserialized.name);
        assert_eq!(config.endpoint, deserialized.endpoint);
        assert_eq!(config.region, deserialized.region);
        assert_eq!(
            config.credentials.access_key,
            deserialized.credentials.access_key
        );
        assert_eq!(
            config.credentials.secret_key,
            deserialized.credentials.secret_key
        );
        assert_eq!(config.provider, deserialized.provider);
    }

    #[test]
    fn test_provider_serialization() {
        assert_eq!(
            serde_json::to_string(&S3Provider::AwsS3).unwrap(),
            "\"AWS_S3\""
        );
        assert_eq!(
            serde_json::to_string(&S3Provider::MinIO).unwrap(),
            "\"MINIO\""
        );
        assert_eq!(
            serde_json::to_string(&S3Provider::DigitalOceanSpaces).unwrap(),
            "\"DIGITALOCEAN_SPACES\""
        );
    }

    #[test]
    fn test_sanitized_connection() {
        let config = S3ConnectionConfig::new(
            "test-id",
            "Test Connection",
            "https://s3.amazonaws.com",
            "us-east-1",
            S3Credentials::new("access-key", "secret-key"),
            S3Provider::AwsS3,
        );

        let sanitized = config.to_sanitized();

        assert_eq!(sanitized.id, config.id);
        assert_eq!(sanitized.name, config.name);
        assert_eq!(sanitized.access_key, config.credentials.access_key);
        // Secret key should not be in sanitized version
    }

    #[test]
    fn test_create_connection_input() {
        let input = CreateConnectionInput {
            name: "New Connection".to_string(),
            endpoint: "https://play.min.io".to_string(),
            region: "us-east-1".to_string(),
            access_key: "minioadmin".to_string(),
            secret_key: "minioadmin".to_string(),
            provider: S3Provider::MinIO,
            path_style: None,
            profile: None,
        };

        let config = input.into_config();

        assert!(!config.id.is_empty());
        assert_eq!(config.name, "New Connection");
        assert!(config.path_style); // Should default to true for MinIO
        assert_eq!(config.profile, ConnectionProfile::None); // Should default to None
    }

    #[test]
    fn test_connection_profile_serialization() {
        assert_eq!(
            serde_json::to_string(&ConnectionProfile::Production).unwrap(),
            "\"PRODUCTION\""
        );
        assert_eq!(
            serde_json::to_string(&ConnectionProfile::Staging).unwrap(),
            "\"STAGING\""
        );
        assert_eq!(
            serde_json::to_string(&ConnectionProfile::Development).unwrap(),
            "\"DEVELOPMENT\""
        );
        assert_eq!(
            serde_json::to_string(&ConnectionProfile::None).unwrap(),
            "\"NONE\""
        );
    }

    #[test]
    fn test_connection_with_profile() {
        let input = CreateConnectionInput {
            name: "Production Server".to_string(),
            endpoint: "https://s3.amazonaws.com".to_string(),
            region: "us-east-1".to_string(),
            access_key: "access".to_string(),
            secret_key: "secret".to_string(),
            provider: S3Provider::AwsS3,
            path_style: None,
            profile: Some(ConnectionProfile::Production),
        };

        let config = input.into_config();
        assert_eq!(config.profile, ConnectionProfile::Production);

        let sanitized = config.to_sanitized();
        assert_eq!(sanitized.profile, ConnectionProfile::Production);
    }
}
