//! Stronghold-based secure storage module for credential configurations.
//!
//! This module provides:
//! - Hardware-backed encrypted storage using IOTA Stronghold
//! - Secure vault operations for sensitive credential data
//! - Integration with Tauri's Stronghold plugin

use crate::errors::AppError;
use crate::models::{S3ConnectionConfig, S3ConnectionSanitized};
use directories::ProjectDirs;
use std::path::PathBuf;

/// File name for the Stronghold vault
const STRONGHOLD_VAULT_FILE: &str = "credentials.stronghold";

/// Default vault name for connection credentials
pub const CREDENTIALS_VAULT: &str = "credentials";

/// Client name for the Stronghold store
pub const STRONGHOLD_CLIENT: &str = "obj-client";

/// Stronghold service for secure credential storage
pub struct StrongholdService {
    /// Path to the Stronghold vault file
    vault_path: PathBuf,
}

impl StrongholdService {
    /// Create a new StrongholdService instance
    ///
    /// This initializes the storage directory for the Stronghold vault.
    pub fn new() -> Result<Self, AppError> {
        let data_dir = Self::get_data_directory()?;

        // Ensure the data directory exists
        std::fs::create_dir_all(&data_dir).map_err(|e| {
            AppError::InternalError(format!("Failed to create data directory: {}", e))
        })?;

        let vault_path = data_dir.join(STRONGHOLD_VAULT_FILE);

        Ok(Self { vault_path })
    }

    /// Get the application data directory
    fn get_data_directory() -> Result<PathBuf, AppError> {
        ProjectDirs::from("com", "obj", "Obj")
            .map(|dirs| dirs.data_dir().to_path_buf())
            .ok_or_else(|| {
                AppError::InternalError(
                    "Could not determine application data directory".to_string(),
                )
            })
    }

    /// Get the path to the Stronghold vault file
    pub fn get_vault_path(&self) -> &PathBuf {
        &self.vault_path
    }

    /// Get the vault path as a string for the frontend
    pub fn get_vault_path_string(&self) -> String {
        self.vault_path.to_string_lossy().to_string()
    }

    /// Generate a record path for a connection ID
    ///
    /// This creates a unique path within the Stronghold vault for storing
    /// connection credentials.
    pub fn connection_record_path(connection_id: &str) -> String {
        format!("connection:{}", connection_id)
    }

    /// Generate a record path for storing connection metadata (non-sensitive)
    pub fn connection_metadata_path(connection_id: &str) -> String {
        format!("metadata:{}", connection_id)
    }

    /// Serialize a connection config to bytes for storage
    pub fn serialize_connection(config: &S3ConnectionConfig) -> Result<Vec<u8>, AppError> {
        serde_json::to_vec(config).map_err(|e| {
            AppError::SerializationFailed(format!("Failed to serialize connection: {}", e))
        })
    }

    /// Deserialize a connection config from bytes
    pub fn deserialize_connection(data: &[u8]) -> Result<S3ConnectionConfig, AppError> {
        serde_json::from_slice(data).map_err(|e| {
            AppError::DeserializationFailed(format!("Failed to deserialize connection: {}", e))
        })
    }

    /// Convert a full connection config to a sanitized version (without secret key)
    pub fn sanitize_connection(config: &S3ConnectionConfig) -> S3ConnectionSanitized {
        config.to_sanitized()
    }
}

/// Response containing Stronghold configuration info
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StrongholdInfo {
    /// Path to the Stronghold vault file
    pub vault_path: String,
    /// Whether the vault file exists
    pub vault_exists: bool,
}

/// Vault initialization status
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultInitStatus {
    /// Whether this is the first time the app is launched (no vault exists)
    pub is_first_launch: bool,
    /// Whether the vault file exists on disk
    pub vault_exists: bool,
    /// Path to the vault file
    pub vault_path: String,
    /// Whether a password has been generated and stored
    pub password_stored: bool,
}

impl StrongholdService {
    /// Get information about the Stronghold vault
    pub fn get_info(&self) -> StrongholdInfo {
        StrongholdInfo {
            vault_path: self.get_vault_path_string(),
            vault_exists: self.vault_path.exists(),
        }
    }

    /// Get the vault initialization status
    ///
    /// This checks whether the vault exists and provides status information
    /// useful for determining if this is a first-time launch or a returning user.
    pub fn get_vault_init_status(&self, password_stored: bool) -> VaultInitStatus {
        let vault_exists = self.vault_path.exists();
        VaultInitStatus {
            is_first_launch: !vault_exists,
            vault_exists,
            vault_path: self.get_vault_path_string(),
            password_stored,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{S3Credentials, S3Provider};

    fn create_test_connection(id: &str, name: &str) -> S3ConnectionConfig {
        S3ConnectionConfig {
            id: id.to_string(),
            name: name.to_string(),
            endpoint: "https://s3.amazonaws.com".to_string(),
            region: "us-east-1".to_string(),
            credentials: S3Credentials::new("AKIAIOSFODNN7EXAMPLE", "wJalrXUtnFEMI/secret"),
            provider: S3Provider::AwsS3,
            path_style: false,
            profile: crate::models::ConnectionProfile::default(),
        }
    }

    #[test]
    fn test_connection_record_path() {
        let path = StrongholdService::connection_record_path("test-id");
        assert_eq!(path, "connection:test-id");
    }

    #[test]
    fn test_serialize_deserialize_connection() {
        let config = create_test_connection("test-id", "Test Connection");

        // Serialize
        let data = StrongholdService::serialize_connection(&config).unwrap();

        // Deserialize
        let loaded = StrongholdService::deserialize_connection(&data).unwrap();

        assert_eq!(loaded.id, config.id);
        assert_eq!(loaded.name, config.name);
        assert_eq!(loaded.credentials.access_key, config.credentials.access_key);
        assert_eq!(loaded.credentials.secret_key, config.credentials.secret_key);
    }

    #[test]
    fn test_sanitize_connection() {
        let config = create_test_connection("test-id", "Test Connection");
        let sanitized = StrongholdService::sanitize_connection(&config);

        assert_eq!(sanitized.id, config.id);
        assert_eq!(sanitized.name, config.name);
        assert_eq!(sanitized.access_key, config.credentials.access_key);
        // secret_key should not be present in sanitized version
    }
}
