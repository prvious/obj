//! Secure local storage module for connection configurations.
//!
//! This module provides:
//! - Encrypted storage for sensitive credential data (AES-256-GCM)
//! - Stronghold-based secure vault storage for credentials
//! - File-based persistence using the app data directory
//! - CRUD operations for connection configurations
//! - Key derivation from a machine-specific identifier

mod encryption;
pub mod stronghold;

use crate::errors::AppError;
use crate::models::{S3ConnectionConfig, S3ConnectionSanitized};
use directories::ProjectDirs;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

pub use encryption::EncryptionKey;

/// File name for storing encrypted connections
const CONNECTIONS_FILE: &str = "connections.json";

/// File name for storing the encryption key salt
const KEY_SALT_FILE: &str = ".key_salt";

/// Encrypted connection data structure for storage
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EncryptedConnection {
    /// Unique identifier for the connection
    pub id: String,
    /// User-friendly name (not encrypted)
    pub name: String,
    /// Encrypted connection data (base64 encoded)
    pub encrypted_data: String,
    /// Nonce used for encryption (base64 encoded)
    pub nonce: String,
}

/// Storage file structure
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionStorage {
    /// Version for future migrations
    pub version: u32,
    /// Map of connection ID to encrypted connection
    pub connections: HashMap<String, EncryptedConnection>,
}

impl ConnectionStorage {
    pub fn new() -> Self {
        Self {
            version: 1,
            connections: HashMap::new(),
        }
    }
}

/// Local storage service for connection configurations
pub struct LocalStorageService {
    /// Directory for storing data
    data_dir: PathBuf,
    /// Encryption key for sensitive data
    encryption_key: EncryptionKey,
}

impl LocalStorageService {
    /// Create a new LocalStorageService instance
    ///
    /// This initializes the storage directory and encryption key.
    /// The encryption key is derived from a salt stored in the data directory.
    pub fn new() -> Result<Self, AppError> {
        let data_dir = Self::get_data_directory()?;

        // Ensure the data directory exists
        fs::create_dir_all(&data_dir).map_err(|e| {
            AppError::InternalError(format!("Failed to create data directory: {}", e))
        })?;

        // Get or create the encryption key
        let encryption_key = Self::get_or_create_encryption_key(&data_dir)?;

        Ok(Self {
            data_dir,
            encryption_key,
        })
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

    /// Get or create the encryption key
    fn get_or_create_encryption_key(data_dir: &PathBuf) -> Result<EncryptionKey, AppError> {
        let salt_path = data_dir.join(KEY_SALT_FILE);

        let salt = if salt_path.exists() {
            // Read existing salt
            fs::read(&salt_path).map_err(|e| {
                AppError::InternalError(format!("Failed to read encryption salt: {}", e))
            })?
        } else {
            // Generate new salt
            let salt = encryption::generate_salt();
            fs::write(&salt_path, &salt).map_err(|e| {
                AppError::InternalError(format!("Failed to write encryption salt: {}", e))
            })?;
            salt
        };

        // Derive key from salt and a fixed application identifier
        // In a production app, this could use OS-level secure storage for the key
        Ok(EncryptionKey::derive_from_salt(&salt))
    }

    /// Get the path to the connections file
    fn connections_file_path(&self) -> PathBuf {
        self.data_dir.join(CONNECTIONS_FILE)
    }

    /// Load the storage file, creating it if it doesn't exist
    fn load_storage(&self) -> Result<ConnectionStorage, AppError> {
        let path = self.connections_file_path();

        if !path.exists() {
            return Ok(ConnectionStorage::new());
        }

        let content = fs::read_to_string(&path).map_err(|e| {
            AppError::InternalError(format!("Failed to read connections file: {}", e))
        })?;

        serde_json::from_str(&content).map_err(|e| {
            AppError::DeserializationFailed(format!("Failed to parse connections file: {}", e))
        })
    }

    /// Save the storage file
    fn save_storage(&self, storage: &ConnectionStorage) -> Result<(), AppError> {
        let path = self.connections_file_path();
        let content = serde_json::to_string_pretty(storage).map_err(|e| {
            AppError::SerializationFailed(format!("Failed to serialize connections: {}", e))
        })?;

        fs::write(&path, content).map_err(|e| {
            AppError::InternalError(format!("Failed to write connections file: {}", e))
        })
    }

    /// Save a connection configuration (encrypts sensitive data)
    pub fn save_connection(&self, config: &S3ConnectionConfig) -> Result<(), AppError> {
        let mut storage = self.load_storage()?;

        // Serialize the full config to JSON
        let json_data = serde_json::to_string(config).map_err(|e| {
            AppError::SerializationFailed(format!("Failed to serialize connection: {}", e))
        })?;

        // Encrypt the sensitive data
        let (encrypted_data, nonce) = self.encryption_key.encrypt(json_data.as_bytes())?;

        let encrypted_connection = EncryptedConnection {
            id: config.id.clone(),
            name: config.name.clone(),
            encrypted_data: base64::Engine::encode(
                &base64::engine::general_purpose::STANDARD,
                &encrypted_data,
            ),
            nonce: base64::Engine::encode(&base64::engine::general_purpose::STANDARD, &nonce),
        };

        storage
            .connections
            .insert(config.id.clone(), encrypted_connection);
        self.save_storage(&storage)
    }

    /// Load a connection configuration by ID (decrypts sensitive data)
    pub fn load_connection(&self, id: &str) -> Result<S3ConnectionConfig, AppError> {
        let storage = self.load_storage()?;

        let encrypted_connection = storage.connections.get(id).ok_or_else(|| {
            AppError::InternalError(format!("Connection '{}' not found in storage", id))
        })?;

        // Decode base64
        let encrypted_data = base64::Engine::decode(
            &base64::engine::general_purpose::STANDARD,
            &encrypted_connection.encrypted_data,
        )
        .map_err(|e| {
            AppError::DeserializationFailed(format!("Failed to decode connection data: {}", e))
        })?;

        let nonce = base64::Engine::decode(
            &base64::engine::general_purpose::STANDARD,
            &encrypted_connection.nonce,
        )
        .map_err(|e| AppError::DeserializationFailed(format!("Failed to decode nonce: {}", e)))?;

        // Decrypt the data
        let decrypted_data = self.encryption_key.decrypt(&encrypted_data, &nonce)?;

        // Deserialize the connection config
        let json_str = String::from_utf8(decrypted_data).map_err(|e| {
            AppError::DeserializationFailed(format!("Invalid UTF-8 in decrypted data: {}", e))
        })?;

        serde_json::from_str(&json_str).map_err(|e| {
            AppError::DeserializationFailed(format!("Failed to parse connection config: {}", e))
        })
    }

    /// Delete a connection by ID
    pub fn delete_connection(&self, id: &str) -> Result<(), AppError> {
        let mut storage = self.load_storage()?;

        if storage.connections.remove(id).is_none() {
            return Err(AppError::InternalError(format!(
                "Connection '{}' not found in storage",
                id
            )));
        }

        self.save_storage(&storage)
    }

    /// List all connections (returns sanitized versions without secrets)
    pub fn list_connections(&self) -> Result<Vec<S3ConnectionSanitized>, AppError> {
        let storage = self.load_storage()?;
        let mut connections = Vec::new();

        for encrypted_connection in storage.connections.values() {
            // Decrypt each connection to get the full config
            match self.load_connection(&encrypted_connection.id) {
                Ok(config) => {
                    connections.push(config.to_sanitized());
                }
                Err(e) => {
                    // Log the error but continue with other connections
                    eprintln!(
                        "Warning: Failed to decrypt connection '{}': {}",
                        encrypted_connection.id, e
                    );
                }
            }
        }

        // Sort by name for consistent ordering
        connections.sort_by(|a, b| a.name.cmp(&b.name));

        Ok(connections)
    }

    /// Check if a connection exists
    pub fn connection_exists(&self, id: &str) -> Result<bool, AppError> {
        let storage = self.load_storage()?;
        Ok(storage.connections.contains_key(id))
    }

    /// Update a connection (replaces existing)
    pub fn update_connection(&self, config: &S3ConnectionConfig) -> Result<(), AppError> {
        if !self.connection_exists(&config.id)? {
            return Err(AppError::InternalError(format!(
                "Connection '{}' not found in storage",
                config.id
            )));
        }
        self.save_connection(config)
    }

    /// Get the storage directory path (for debugging/info)
    pub fn get_storage_path(&self) -> PathBuf {
        self.data_dir.clone()
    }
}

/// Response containing the storage path
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageInfo {
    /// Path to the storage directory
    pub storage_path: String,
    /// Number of stored connections
    pub connection_count: usize,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{S3Credentials, S3Provider};
    use tempfile::TempDir;

    fn create_test_service() -> (LocalStorageService, TempDir) {
        let temp_dir = TempDir::new().unwrap();
        let data_dir = temp_dir.path().to_path_buf();
        let salt = encryption::generate_salt();
        let encryption_key = EncryptionKey::derive_from_salt(&salt);

        let service = LocalStorageService {
            data_dir,
            encryption_key,
        };

        (service, temp_dir)
    }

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
    fn test_save_and_load_connection() {
        let (service, _temp_dir) = create_test_service();
        let config = create_test_connection("test-id-1", "Test Connection");

        // Save the connection
        service.save_connection(&config).unwrap();

        // Load it back
        let loaded = service.load_connection("test-id-1").unwrap();

        assert_eq!(loaded.id, config.id);
        assert_eq!(loaded.name, config.name);
        assert_eq!(loaded.endpoint, config.endpoint);
        assert_eq!(loaded.region, config.region);
        assert_eq!(loaded.credentials.access_key, config.credentials.access_key);
        assert_eq!(loaded.credentials.secret_key, config.credentials.secret_key);
        assert_eq!(loaded.provider, config.provider);
    }

    #[test]
    fn test_list_connections() {
        let (service, _temp_dir) = create_test_service();

        // Save multiple connections
        let config1 = create_test_connection("id-1", "Connection B");
        let config2 = create_test_connection("id-2", "Connection A");

        service.save_connection(&config1).unwrap();
        service.save_connection(&config2).unwrap();

        // List connections
        let connections = service.list_connections().unwrap();

        assert_eq!(connections.len(), 2);
        // Should be sorted by name
        assert_eq!(connections[0].name, "Connection A");
        assert_eq!(connections[1].name, "Connection B");
    }

    #[test]
    fn test_delete_connection() {
        let (service, _temp_dir) = create_test_service();
        let config = create_test_connection("test-id", "Test");

        service.save_connection(&config).unwrap();
        assert!(service.connection_exists("test-id").unwrap());

        service.delete_connection("test-id").unwrap();
        assert!(!service.connection_exists("test-id").unwrap());
    }

    #[test]
    fn test_update_connection() {
        let (service, _temp_dir) = create_test_service();
        let mut config = create_test_connection("test-id", "Original Name");

        service.save_connection(&config).unwrap();

        // Update the name
        config.name = "Updated Name".to_string();
        service.update_connection(&config).unwrap();

        let loaded = service.load_connection("test-id").unwrap();
        assert_eq!(loaded.name, "Updated Name");
    }

    #[test]
    fn test_connection_not_found() {
        let (service, _temp_dir) = create_test_service();

        let result = service.load_connection("nonexistent-id");
        assert!(result.is_err());
    }
}
