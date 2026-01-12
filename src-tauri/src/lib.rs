pub mod actions;
pub mod errors;
pub mod models;
pub mod s3;
pub mod storage;

use std::collections::HashMap;
use std::sync::Mutex;

use errors::AppError;
use models::S3ConnectionConfig;
use storage::stronghold::StrongholdService;
use storage::LocalStorageService;

/// Application state for storing connection configurations
pub struct AppState {
    /// Map of connection ID to full connection config (includes secrets) - in-memory cache
    connections: Mutex<HashMap<String, S3ConnectionConfig>>,
    /// Local storage service for persistent storage
    storage: Mutex<Option<LocalStorageService>>,
    /// Stronghold service for secure credential storage
    stronghold: Mutex<Option<StrongholdService>>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            connections: Mutex::new(HashMap::new()),
            storage: Mutex::new(None),
            stronghold: Mutex::new(None),
        }
    }
}

impl AppState {
    /// Initialize the storage service
    fn init_storage(&self) -> Result<(), AppError> {
        let mut storage_guard = self.storage.lock().unwrap();
        if storage_guard.is_none() {
            *storage_guard = Some(LocalStorageService::new()?);
        }
        Ok(())
    }

    /// Get a reference to the storage service (initializes if needed)
    fn get_storage(
        &self,
    ) -> Result<std::sync::MutexGuard<'_, Option<LocalStorageService>>, AppError> {
        self.init_storage()?;
        Ok(self.storage.lock().unwrap())
    }

    /// Initialize the Stronghold service
    fn init_stronghold(&self) -> Result<(), AppError> {
        let mut stronghold_guard = self.stronghold.lock().unwrap();
        if stronghold_guard.is_none() {
            *stronghold_guard = Some(StrongholdService::new()?);
        }
        Ok(())
    }

    /// Get a reference to the Stronghold service (initializes if needed)
    fn get_stronghold(
        &self,
    ) -> Result<std::sync::MutexGuard<'_, Option<StrongholdService>>, AppError> {
        self.init_stronghold()?;
        Ok(self.stronghold.lock().unwrap())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(
            tauri_plugin_stronghold::Builder::new(|password| {
                // Use argon2id for password hashing with secure parameters
                use argon2::{
                    password_hash::{PasswordHasher, SaltString},
                    Argon2, Params,
                };

                // Create Argon2 hasher with secure parameters
                let params =
                    Params::new(10_000, 10, 4, Some(32)).expect("Invalid Argon2 parameters");
                let argon2 =
                    Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params);

                // Use a fixed salt for deterministic key derivation
                // This is safe because we're using a strong password and Argon2id
                let salt =
                    SaltString::encode_b64(b"obj-stronghold-salt!").expect("Failed to create salt");

                // Hash the password to get the encryption key
                let hash = argon2
                    .hash_password(password.as_ref(), &salt)
                    .expect("Failed to hash password for Stronghold");

                hash.hash.expect("Missing hash output").as_bytes().to_vec()
            })
            .build(),
        )
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            // Connection commands
            actions::connection::get_providers,
            actions::connection::get_provider_defaults,
            actions::connection::create_connection,
            actions::connection::serialize_connection,
            actions::connection::deserialize_connection,
            actions::connection::store_connection,
            actions::connection::test_connection,
            actions::connection::test_stored_connection,
            // Bucket commands
            actions::bucket::create_bucket,
            actions::bucket::list_buckets,
            actions::bucket::delete_bucket,
            actions::bucket::get_bucket_size,
            actions::bucket::create_bucket_with_credentials,
            // Object commands
            actions::object::delete_object,
            actions::object::delete_objects,
            actions::object::list_objects,
            // Storage commands
            actions::storage::save_connection_to_storage,
            actions::storage::load_connection_from_storage,
            actions::storage::load_connection_with_credentials,
            actions::storage::delete_connection_from_storage,
            actions::storage::list_connections_from_storage,
            actions::storage::update_connection_in_storage,
            actions::storage::get_storage_info,
            actions::storage::create_and_save_connection,
            actions::storage::load_all_connections_to_memory,
            // Stronghold commands
            actions::stronghold::get_stronghold_info,
            actions::stronghold::get_stronghold_vault_path,
            actions::stronghold::get_stronghold_record_path,
            actions::stronghold::serialize_connection_for_stronghold,
            actions::stronghold::deserialize_connection_from_stronghold,
            actions::stronghold::load_connection_to_memory,
            actions::stronghold::get_vault_init_status
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
