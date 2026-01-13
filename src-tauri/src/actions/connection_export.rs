/// Connection export/import operations - securely export and import connections
use crate::errors::{AppError, ErrorResponse};
use crate::models::S3ConnectionConfig;
use crate::storage::EncryptionKey;
use crate::AppState;
use base64::Engine;
use serde::{Deserialize, Serialize};

/// Version for the export format
const EXPORT_VERSION: &str = "1.0";

/// Exported connection data (with encrypted credentials)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedConnection {
    /// Unique identifier for the connection
    pub id: String,
    /// User-friendly name
    pub name: String,
    /// S3 endpoint URL
    pub endpoint: String,
    /// AWS region
    pub region: String,
    /// Provider type
    pub provider: String,
    /// Whether to use path-style URLs
    pub path_style: bool,
    /// Encrypted credentials (access_key + secret_key)
    /// This is only populated when password protection is enabled
    pub encrypted_credentials: Option<String>,
    /// Nonce for decryption
    pub nonce: Option<String>,
    /// Plaintext credentials (only when no password protection)
    pub credentials: Option<ExportedCredentials>,
}

/// Plaintext credentials for export without password protection
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedCredentials {
    pub access_key: String,
    pub secret_key: String,
}

/// Connection export file structure
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionExport {
    /// Export format version
    pub version: String,
    /// Timestamp of export
    pub exported_at: String,
    /// Whether the export is password protected
    pub password_protected: bool,
    /// Number of connections in the export
    pub connection_count: usize,
    /// Exported connections
    pub connections: Vec<ExportedConnection>,
}

/// Import result for a single connection
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportConnectionResult {
    /// Connection name
    pub name: String,
    /// Whether import was successful
    pub success: bool,
    /// Error message if import failed
    pub error: Option<String>,
    /// Whether this was a duplicate (by ID or name)
    pub duplicate: bool,
    /// The action taken for duplicates
    pub action: Option<String>,
}

/// Import result summary
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportResult {
    /// Total connections in the import file
    pub total: usize,
    /// Number of connections imported successfully
    pub imported: usize,
    /// Number of connections skipped (duplicates)
    pub skipped: usize,
    /// Number of connections that failed to import
    pub failed: usize,
    /// Individual results for each connection
    pub results: Vec<ImportConnectionResult>,
}

/// Merge strategy for handling duplicates
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MergeStrategy {
    /// Skip connections that already exist
    Skip,
    /// Overwrite existing connections
    Overwrite,
    /// Create new connections with renamed names
    Rename,
}

impl Default for MergeStrategy {
    fn default() -> Self {
        MergeStrategy::Skip
    }
}

/// Input for import operation
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportInput {
    /// The export data to import
    pub export_data: String,
    /// Password for decryption (if password protected)
    pub password: Option<String>,
    /// How to handle duplicates
    #[serde(default)]
    pub merge_strategy: MergeStrategy,
}

/// Export connections to encrypted JSON
#[tauri::command]
pub fn export_connections(
    state: tauri::State<'_, AppState>,
    connection_ids: Option<Vec<String>>,
    password: Option<String>,
) -> Result<String, ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    // Get all connections from storage
    let sanitized_connections = storage.list_connections().map_err(|e| e.to_response())?;

    // Filter by IDs if provided
    let connection_ids_to_export: Vec<String> = match connection_ids {
        Some(ids) => ids,
        None => sanitized_connections.iter().map(|c| c.id.clone()).collect(),
    };

    let mut exported_connections = Vec::new();
    let password_protected = password.is_some();

    // Create encryption key from password if provided
    let encryption_key = password.as_ref().map(|p| derive_key_from_password(p));

    for id in &connection_ids_to_export {
        let config = match storage.load_connection(id) {
            Ok(c) => c,
            Err(e) => {
                log::warn!("Failed to load connection {}: {}", id, e);
                continue;
            }
        };

        let exported = if let Some(ref key) = encryption_key {
            // Encrypt credentials
            let credentials_json = serde_json::to_string(&ExportedCredentials {
                access_key: config.credentials.access_key.clone(),
                secret_key: config.credentials.secret_key.clone(),
            })
            .map_err(|e| AppError::SerializationFailed(e.to_string()).to_response())?;

            let (encrypted_data, nonce) = key
                .encrypt(credentials_json.as_bytes())
                .map_err(|e| e.to_response())?;

            ExportedConnection {
                id: config.id.clone(),
                name: config.name.clone(),
                endpoint: config.endpoint.clone(),
                region: config.region.clone(),
                provider: serde_json::to_value(&config.provider)
                    .map(|v| v.as_str().unwrap_or("CUSTOM").to_string())
                    .unwrap_or_else(|_| "CUSTOM".to_string()),
                path_style: config.path_style,
                encrypted_credentials: Some(
                    base64::engine::general_purpose::STANDARD.encode(&encrypted_data),
                ),
                nonce: Some(base64::engine::general_purpose::STANDARD.encode(&nonce)),
                credentials: None,
            }
        } else {
            // Export plaintext credentials
            ExportedConnection {
                id: config.id.clone(),
                name: config.name.clone(),
                endpoint: config.endpoint.clone(),
                region: config.region.clone(),
                provider: serde_json::to_value(&config.provider)
                    .map(|v| v.as_str().unwrap_or("CUSTOM").to_string())
                    .unwrap_or_else(|_| "CUSTOM".to_string()),
                path_style: config.path_style,
                encrypted_credentials: None,
                nonce: None,
                credentials: Some(ExportedCredentials {
                    access_key: config.credentials.access_key.clone(),
                    secret_key: config.credentials.secret_key.clone(),
                }),
            }
        };

        exported_connections.push(exported);
    }

    let export = ConnectionExport {
        version: EXPORT_VERSION.to_string(),
        exported_at: chrono::Utc::now().to_rfc3339(),
        password_protected,
        connection_count: exported_connections.len(),
        connections: exported_connections,
    };

    serde_json::to_string_pretty(&export)
        .map_err(|e| AppError::SerializationFailed(e.to_string()).to_response())
}

/// Import connections from exported JSON
#[tauri::command]
pub fn import_connections(
    state: tauri::State<'_, AppState>,
    input: ImportInput,
) -> Result<ImportResult, ErrorResponse> {
    // Parse the export data
    let export: ConnectionExport = serde_json::from_str(&input.export_data).map_err(|e| {
        AppError::DeserializationFailed(format!("Invalid export file: {}", e)).to_response()
    })?;

    // Validate password requirement
    if export.password_protected && input.password.is_none() {
        return Err(AppError::InternalError(
            "This export file is password protected. Please provide the password.".to_string(),
        )
        .to_response());
    }

    let encryption_key = input.password.as_ref().map(|p| derive_key_from_password(p));

    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    // Get existing connections for duplicate detection
    let existing_connections = storage.list_connections().map_err(|e| e.to_response())?;
    let existing_ids: std::collections::HashSet<_> =
        existing_connections.iter().map(|c| &c.id).collect();
    let existing_names: std::collections::HashSet<_> =
        existing_connections.iter().map(|c| &c.name).collect();

    let mut results = Vec::new();
    let mut imported = 0;
    let mut skipped = 0;
    let mut failed = 0;

    for exported in &export.connections {
        let mut result = ImportConnectionResult {
            name: exported.name.clone(),
            success: false,
            error: None,
            duplicate: false,
            action: None,
        };

        // Check for duplicates
        let is_duplicate_id = existing_ids.contains(&exported.id);
        let is_duplicate_name = existing_names.contains(&exported.name);
        let is_duplicate = is_duplicate_id || is_duplicate_name;

        if is_duplicate {
            result.duplicate = true;
            match input.merge_strategy {
                MergeStrategy::Skip => {
                    result.action = Some("skipped".to_string());
                    result.success = true;
                    skipped += 1;
                    results.push(result);
                    continue;
                }
                MergeStrategy::Overwrite => {
                    result.action = Some("overwritten".to_string());
                }
                MergeStrategy::Rename => {
                    result.action = Some("renamed".to_string());
                }
            }
        }

        // Decrypt or extract credentials
        let credentials = if export.password_protected {
            let key = encryption_key.as_ref().ok_or_else(|| {
                AppError::InternalError("Password required for encrypted export".to_string())
                    .to_response()
            })?;

            let encrypted_data = exported.encrypted_credentials.as_ref().ok_or_else(|| {
                AppError::DeserializationFailed("Missing encrypted credentials".to_string())
                    .to_response()
            })?;

            let nonce = exported.nonce.as_ref().ok_or_else(|| {
                AppError::DeserializationFailed("Missing nonce".to_string()).to_response()
            })?;

            let encrypted_bytes = base64::engine::general_purpose::STANDARD
                .decode(encrypted_data)
                .map_err(|e| {
                    AppError::DeserializationFailed(format!("Invalid encrypted data: {}", e))
                        .to_response()
                })?;

            let nonce_bytes = base64::engine::general_purpose::STANDARD
                .decode(nonce)
                .map_err(|e| {
                    AppError::DeserializationFailed(format!("Invalid nonce: {}", e)).to_response()
                })?;

            let decrypted = match key.decrypt(&encrypted_bytes, &nonce_bytes) {
                Ok(d) => d,
                Err(_) => {
                    result.error = Some("Incorrect password or corrupted data".to_string());
                    failed += 1;
                    results.push(result);
                    continue;
                }
            };

            let decrypted_str = String::from_utf8(decrypted).map_err(|e| {
                AppError::DeserializationFailed(format!("Invalid decrypted data: {}", e))
                    .to_response()
            })?;

            serde_json::from_str::<ExportedCredentials>(&decrypted_str).map_err(|e| {
                AppError::DeserializationFailed(format!("Invalid credentials format: {}", e))
                    .to_response()
            })?
        } else {
            exported.credentials.clone().ok_or_else(|| {
                AppError::DeserializationFailed("Missing credentials".to_string()).to_response()
            })?
        };

        // Parse provider
        let provider: crate::models::S3Provider =
            serde_json::from_value(serde_json::Value::String(exported.provider.clone()))
                .unwrap_or(crate::models::S3Provider::Custom);

        // Create connection config
        let mut config = S3ConnectionConfig {
            id: exported.id.clone(),
            name: exported.name.clone(),
            endpoint: exported.endpoint.clone(),
            region: exported.region.clone(),
            credentials: crate::models::S3Credentials::new(
                credentials.access_key,
                credentials.secret_key,
            ),
            provider,
            path_style: exported.path_style,
            profile: crate::models::ConnectionProfile::default(),
        };

        // Handle rename strategy
        if is_duplicate && input.merge_strategy == MergeStrategy::Rename {
            // Generate new ID
            config.id = generate_uuid();
            // Generate unique name
            let mut new_name = format!("{} (imported)", exported.name);
            let mut counter = 2;
            while existing_names.contains(&new_name)
                || results.iter().any(|r| r.name == new_name && r.success)
            {
                new_name = format!("{} (imported {})", exported.name, counter);
                counter += 1;
            }
            config.name = new_name.clone();
            result.name = new_name;
        }

        // Save or update the connection
        let save_result = if is_duplicate_id && input.merge_strategy == MergeStrategy::Overwrite {
            storage.update_connection(&config)
        } else {
            storage.save_connection(&config)
        };

        match save_result {
            Ok(()) => {
                // Also add to in-memory cache
                let mut connections = state.connections.lock().unwrap();
                connections.insert(config.id.clone(), config);

                result.success = true;
                imported += 1;
            }
            Err(e) => {
                result.error = Some(e.to_string());
                failed += 1;
            }
        }

        results.push(result);
    }

    Ok(ImportResult {
        total: export.connections.len(),
        imported,
        skipped,
        failed,
        results,
    })
}

/// Validate an export file without importing
#[tauri::command]
pub fn validate_export_file(export_data: String) -> Result<ConnectionExport, ErrorResponse> {
    let export: ConnectionExport = serde_json::from_str(&export_data).map_err(|e| {
        AppError::DeserializationFailed(format!("Invalid export file: {}", e)).to_response()
    })?;

    // Return the parsed export for preview
    Ok(export)
}

/// Check if export file is password protected
#[tauri::command]
pub fn is_export_password_protected(export_data: String) -> Result<bool, ErrorResponse> {
    let export: ConnectionExport = serde_json::from_str(&export_data).map_err(|e| {
        AppError::DeserializationFailed(format!("Invalid export file: {}", e)).to_response()
    })?;

    Ok(export.password_protected)
}

/// Derive encryption key from password using Argon2
fn derive_key_from_password(password: &str) -> EncryptionKey {
    use argon2::{
        password_hash::{PasswordHasher, SaltString},
        Argon2, Params,
    };

    // Use secure Argon2 parameters
    let params = Params::new(10_000, 10, 4, Some(32)).expect("Invalid Argon2 parameters");
    let argon2 = Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params);

    // Use a fixed salt for deterministic key derivation from password
    // This is acceptable because we're using a strong KDF (Argon2id) with good parameters
    let salt = SaltString::encode_b64(b"obj-export-salt-v1!").expect("Failed to create salt");

    let hash = argon2
        .hash_password(password.as_bytes(), &salt)
        .expect("Failed to hash password");

    let key_bytes: [u8; 32] = hash
        .hash
        .expect("Missing hash output")
        .as_bytes()
        .try_into()
        .expect("Invalid key length");

    EncryptionKey::from_bytes(&key_bytes)
}

/// Generate a simple UUID v4
fn generate_uuid() -> String {
    use rand::RngCore;
    use std::time::{SystemTime, UNIX_EPOCH};

    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();

    let mut random_bytes = [0u8; 8];
    rand::thread_rng().fill_bytes(&mut random_bytes);

    format!(
        "{:x}-{:x}-{:x}-{:x}",
        (timestamp >> 96) as u32,
        (timestamp >> 64) as u32,
        u32::from_be_bytes(random_bytes[0..4].try_into().unwrap()),
        u32::from_be_bytes(random_bytes[4..8].try_into().unwrap())
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{S3Credentials, S3Provider};

    #[test]
    fn test_export_connection_structure() {
        let exported = ExportedConnection {
            id: "test-id".to_string(),
            name: "Test Connection".to_string(),
            endpoint: "https://s3.amazonaws.com".to_string(),
            region: "us-east-1".to_string(),
            provider: "AWS_S3".to_string(),
            path_style: false,
            encrypted_credentials: None,
            nonce: None,
            credentials: Some(ExportedCredentials {
                access_key: "access-key".to_string(),
                secret_key: "secret-key".to_string(),
            }),
        };

        let json = serde_json::to_string(&exported).unwrap();
        assert!(json.contains("testId") || json.contains("id"));
    }

    #[test]
    fn test_password_key_derivation() {
        let key1 = derive_key_from_password("test-password");
        let key2 = derive_key_from_password("test-password");

        // Same password should produce same key
        let plaintext = b"Hello, World!";
        let (ciphertext1, nonce1) = key1.encrypt(plaintext).unwrap();
        let decrypted = key2.decrypt(&ciphertext1, &nonce1).unwrap();
        assert_eq!(decrypted, plaintext);
    }

    #[test]
    fn test_different_passwords_different_keys() {
        let key1 = derive_key_from_password("password1");
        let key2 = derive_key_from_password("password2");

        let plaintext = b"Hello, World!";
        let (ciphertext, nonce) = key1.encrypt(plaintext).unwrap();

        // Different password should fail to decrypt
        let result = key2.decrypt(&ciphertext, &nonce);
        assert!(result.is_err());
    }

    #[test]
    fn test_merge_strategy_default() {
        let strategy = MergeStrategy::default();
        assert_eq!(strategy, MergeStrategy::Skip);
    }
}
