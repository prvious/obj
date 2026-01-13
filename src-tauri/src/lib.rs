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
use tauri::Manager;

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

/// Determine the startup route based on active connection
fn determine_startup_route<R: tauri::Runtime>(
    app_handle: &tauri::AppHandle<R>,
    state: &tauri::State<AppState>,
) -> Result<String, Box<dyn std::error::Error>> {
    use tauri_plugin_store::StoreExt;

    // Try to get the active connection from the store
    let store = app_handle.store("store.json")?;

    let active_connection_id: Option<String> = store
        .get("active-connection-id")
        .and_then(|v| v.as_str().map(|s| s.to_string()));

    log::info!(
        "🔵 Active connection ID from store: {:?}",
        active_connection_id
    );

    // If no active connection, return home route
    let Some(connection_id) = active_connection_id else {
        log::info!("✅ No active connection, using home route");
        return Ok("/".to_string());
    };

    // Check if the connection still exists in storage
    let storage_guard = state.get_storage()?;
    let storage = storage_guard
        .as_ref()
        .ok_or("Storage service not initialized")?;

    match storage.connection_exists(&connection_id) {
        Ok(true) => {
            log::info!(
                "✅ Active connection exists, using route: /{}/buckets",
                connection_id
            );
            Ok(format!("/{}/buckets", connection_id))
        }
        Ok(false) => {
            log::info!("⚠️  Active connection no longer exists, clearing and using home route");
            // Clear the active connection from store since it no longer exists
            store.delete("active-connection-id");
            if let Err(e) = store.save() {
                log::error!("❌ Failed to save store: {}", e);
            }
            Ok("/".to_string())
        }
        Err(e) => {
            log::error!("❌ Failed to check connection existence: {}", e);
            Ok("/".to_string())
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .target(tauri_plugin_log::Target::new(
                    tauri_plugin_log::TargetKind::Stdout,
                ))
                .target(tauri_plugin_log::Target::new(
                    tauri_plugin_log::TargetKind::Webview,
                ))
                .build(),
        )
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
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
        .setup(|app| {
            log::info!("🔵 App setup: Determining startup route");

            let app_handle = app.handle();
            let state = app_handle.state::<AppState>();

            // Determine the startup route
            let startup_route = determine_startup_route(app_handle, &state)?;
            log::info!("✅ Startup route determined: {}", startup_route);

            // Create a window with the determined route
            let base_url = "http://localhost:1420";
            let url = format!("{}{}", base_url, startup_route);
            log::info!("🔵 Creating window with URL: {}", url);

            let _ = tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::External(url.parse().unwrap()),
            )
            .title("Obj")
            .build()?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Startup commands
            actions::startup::get_startup_route,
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
            actions::bucket::get_bucket_properties,
            actions::bucket::create_bucket_with_credentials,
            // Object commands
            actions::object::delete_object,
            actions::object::delete_objects,
            actions::object::list_objects,
            actions::object::copy_object,
            actions::object::create_folder,
            // Download commands
            actions::download::download_object,
            actions::download::cancel_download,
            actions::download::get_active_downloads,
            actions::download::download_objects_bulk,
            actions::download::cancel_bulk_download,
            actions::download::get_active_bulk_downloads,
            // Folder download commands
            actions::download::scan_folder,
            actions::download::download_folder,
            actions::download::cancel_folder_download,
            // Upload commands
            actions::upload::upload_object,
            actions::upload::cancel_upload,
            actions::upload::get_active_uploads,
            actions::upload::upload_objects_bulk,
            actions::upload::cancel_bulk_upload,
            actions::upload::get_active_bulk_uploads,
            // Folder upload commands
            actions::upload::scan_folder_for_upload,
            actions::upload::upload_folder,
            actions::upload::cancel_folder_upload,
            actions::upload::get_active_folder_uploads,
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
            actions::stronghold::get_vault_init_status,
            // Download queue commands
            actions::download_queue::add_to_download_queue,
            actions::download_queue::get_download_queue_state,
            actions::download_queue::pause_queue_download,
            actions::download_queue::resume_queue_download,
            actions::download_queue::cancel_queue_download,
            actions::download_queue::retry_queue_download,
            actions::download_queue::remove_queue_download,
            actions::download_queue::set_queue_download_priority,
            actions::download_queue::pause_all_downloads,
            actions::download_queue::resume_all_downloads,
            actions::download_queue::cancel_all_downloads,
            actions::download_queue::clear_completed_downloads,
            actions::download_queue::clear_failed_downloads,
            actions::download_queue::get_download_queue_settings,
            actions::download_queue::update_download_queue_settings
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
