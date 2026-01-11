pub mod errors;
pub mod models;
pub mod s3;
pub mod storage;

use std::collections::HashMap;
use std::sync::Mutex;

use errors::{AppError, ErrorResponse};
use models::{
    CreateBucketInput, CreateBucketResponse, CreateConnectionInput, DeleteObjectInput,
    DeleteObjectResponse, DeleteObjectsInput, DeleteObjectsResponse, GetBucketSizeInput,
    GetBucketSizeResponse, ListObjectsInput, ListObjectsResponse, S3BucketInfo, S3ConnectionConfig,
    S3ConnectionSanitized, S3Provider,
};
use storage::stronghold::{StrongholdInfo, StrongholdService, VaultInitStatus};
use storage::{LocalStorageService, StorageInfo};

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

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

/// Get the list of supported S3 providers
#[tauri::command]
fn get_providers() -> Vec<S3Provider> {
    vec![
        S3Provider::AwsS3,
        S3Provider::MinIO,
        S3Provider::Wasabi,
        S3Provider::DigitalOceanSpaces,
        S3Provider::Backblaze,
        S3Provider::Custom,
    ]
}

/// Validate and create a connection config from input
/// Returns the sanitized version (without secret key) for display
#[tauri::command]
fn create_connection(
    state: tauri::State<'_, AppState>,
    input: CreateConnectionInput,
) -> Result<S3ConnectionSanitized, ErrorResponse> {
    // Validate required fields using the new error system
    if input.name.trim().is_empty() {
        return Err(AppError::ValidationNameRequired.to_response());
    }
    if input.endpoint.trim().is_empty() {
        return Err(AppError::ValidationEndpointRequired.to_response());
    }
    if input.region.trim().is_empty() {
        return Err(AppError::ValidationRegionRequired.to_response());
    }
    if input.access_key.trim().is_empty() {
        return Err(AppError::ValidationAccessKeyRequired.to_response());
    }
    if input.secret_key.trim().is_empty() {
        return Err(AppError::ValidationSecretKeyRequired.to_response());
    }

    let config = input.into_config();
    let sanitized = config.to_sanitized();

    // Store the full config (with secrets) in state
    let mut connections = state.connections.lock().unwrap();
    connections.insert(config.id.clone(), config);

    Ok(sanitized)
}

/// Serialize a connection config to JSON for storage
#[tauri::command]
fn serialize_connection(input: CreateConnectionInput) -> Result<String, ErrorResponse> {
    let config = input.into_config();
    config
        .to_json()
        .map_err(|e| AppError::SerializationFailed(e.to_string()).to_response())
}

/// Deserialize a connection config from JSON
#[tauri::command]
fn deserialize_connection(json: String) -> Result<S3ConnectionSanitized, ErrorResponse> {
    let config = S3ConnectionConfig::from_json(&json)
        .map_err(|e| AppError::DeserializationFailed(e.to_string()).to_response())?;
    Ok(config.to_sanitized())
}

/// Store a connection from a JSON string (useful for loading saved connections)
#[tauri::command]
fn store_connection(
    state: tauri::State<'_, AppState>,
    json: String,
) -> Result<S3ConnectionSanitized, ErrorResponse> {
    let config = S3ConnectionConfig::from_json(&json)
        .map_err(|e| AppError::DeserializationFailed(e.to_string()).to_response())?;
    let sanitized = config.to_sanitized();

    let mut connections = state.connections.lock().unwrap();
    connections.insert(config.id.clone(), config);

    Ok(sanitized)
}

/// Create a new S3 bucket with configurable region and access control settings
///
/// This command:
/// 1. Validates the bucket name according to S3 naming rules
/// 2. Validates the region
/// 3. Creates the bucket with the specified ACL
/// 4. Returns the bucket details on success
///
/// # Arguments
/// * `input` - CreateBucketInput containing bucket_name, region, acl, and connection_id
///
/// # Returns
/// * `Ok(CreateBucketResponse)` - Bucket details on success
/// * `Err(ErrorResponse)` - Structured error response on failure
#[tauri::command]
async fn create_bucket(
    state: tauri::State<'_, AppState>,
    input: CreateBucketInput,
) -> Result<CreateBucketResponse, ErrorResponse> {
    // Get the connection config from state (in a separate scope to ensure lock is released)
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&input.connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            input.connection_id
        ))
        .to_response()
    })?;

    // Create S3 client from connection config
    let client = s3::create_s3_client(&connection).await;

    // Create the bucket
    s3::create_bucket(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// List all buckets for the given connection
///
/// # Arguments
/// * `connection_id` - The ID of the stored connection to use
///
/// # Returns
/// * `Ok(Vec<S3BucketInfo>)` - List of buckets on success
/// * `Err(ErrorResponse)` - Structured error response on failure
#[tauri::command]
async fn list_buckets(
    state: tauri::State<'_, AppState>,
    connection_id: String,
) -> Result<Vec<S3BucketInfo>, ErrorResponse> {
    // Get the connection config from state
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            connection_id
        ))
        .to_response()
    })?;

    // Create S3 client from connection config
    let client = s3::create_s3_client(&connection).await;

    // List the buckets
    s3::list_buckets(&client, Some(&connection.region))
        .await
        .map_err(|e| e.to_response())
}

/// Delete an empty S3 bucket
///
/// This command:
/// 1. Validates that the bucket exists
/// 2. Checks that the bucket is empty (contains no objects)
/// 3. Deletes the bucket if empty
/// 4. Returns an error if the bucket is not empty
///
/// # Arguments
/// * `connection_id` - The ID of the stored connection to use
/// * `bucket_name` - The name of the bucket to delete
///
/// # Returns
/// * `Ok(())` - Bucket was deleted successfully
/// * `Err(ErrorResponse)` - Structured error response on failure (bucket not empty, not found, etc.)
#[tauri::command]
async fn delete_bucket(
    state: tauri::State<'_, AppState>,
    connection_id: String,
    bucket_name: String,
) -> Result<(), ErrorResponse> {
    // Get the connection config from state
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            connection_id
        ))
        .to_response()
    })?;

    // Create S3 client from connection config
    let client = s3::create_s3_client(&connection).await;

    // Delete the bucket
    s3::delete_bucket(&client, &bucket_name)
        .await
        .map_err(|e| e.to_response())
}

/// Delete a single object from an S3 bucket
///
/// This command:
/// 1. Validates the object key is not empty
/// 2. Validates the bucket name
/// 3. Calls the S3 DeleteObject API
/// 4. Returns information about the deletion
///
/// # Arguments
/// * `input` - DeleteObjectInput containing connection_id, bucket_name, and object_key
///
/// # Returns
/// * `Ok(DeleteObjectResponse)` - Object was deleted successfully (or didn't exist)
/// * `Err(ErrorResponse)` - Structured error response on failure (access denied, invalid bucket, etc.)
///
/// # Note
/// S3's DeleteObject operation is idempotent - deleting a non-existent object
/// does not return an error. The operation succeeds silently in this case.
#[tauri::command]
async fn delete_object(
    state: tauri::State<'_, AppState>,
    input: DeleteObjectInput,
) -> Result<DeleteObjectResponse, ErrorResponse> {
    // Get the connection config from state
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&input.connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            input.connection_id
        ))
        .to_response()
    })?;

    // Create S3 client from connection config
    let client = s3::create_s3_client(&connection).await;

    // Delete the object
    s3::delete_object(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Delete multiple objects from an S3 bucket
///
/// This command uses S3's batch delete API for efficient multi-object deletion.
/// It can delete up to 1000 objects in a single API call.
///
/// # Arguments
/// * `input` - DeleteObjectsInput containing connection_id, bucket_name, and object_keys
///
/// # Returns
/// * `Ok(DeleteObjectsResponse)` - Detailed results for each object deletion attempt
/// * `Err(ErrorResponse)` - Structured error response on failure (validation errors, connection issues)
///
/// # Note
/// Individual object deletion failures are reported in the response (not as errors).
/// The response includes counts of successfully deleted and failed objects.
#[tauri::command]
async fn delete_objects(
    state: tauri::State<'_, AppState>,
    input: DeleteObjectsInput,
) -> Result<DeleteObjectsResponse, ErrorResponse> {
    // Get the connection config from state
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&input.connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            input.connection_id
        ))
        .to_response()
    })?;

    // Create S3 client from connection config
    let client = s3::create_s3_client(&connection).await;

    // Delete the objects
    s3::delete_objects(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// List objects in an S3 bucket with pagination support
///
/// This command:
/// 1. Validates the bucket name
/// 2. Calls the S3 ListObjectsV2 API with optional prefix and pagination
/// 3. Returns the list of objects with pagination information
///
/// # Arguments
/// * `input` - ListObjectsInput containing connection_id, bucket_name, and optional prefix/pagination
///
/// # Returns
/// * `Ok(ListObjectsResponse)` - List of objects with pagination info
/// * `Err(ErrorResponse)` - Structured error response on failure
#[tauri::command]
async fn list_objects(
    state: tauri::State<'_, AppState>,
    input: ListObjectsInput,
) -> Result<ListObjectsResponse, ErrorResponse> {
    // Get the connection config from state
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&input.connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            input.connection_id
        ))
        .to_response()
    })?;

    // Create S3 client from connection config
    let client = s3::create_s3_client(&connection).await;

    // List the objects
    s3::list_objects(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Calculate the total size of all objects in an S3 bucket
///
/// This command iterates through all objects in the bucket (using pagination)
/// and sums their sizes. This is useful for displaying bucket size information
/// in the UI.
///
/// # Arguments
/// * `input` - GetBucketSizeInput containing connection_id, bucket_name, and optional prefix
///
/// # Returns
/// * `Ok(GetBucketSizeResponse)` - Total size, object count, and formatted size string
/// * `Err(ErrorResponse)` - Structured error response on failure
#[tauri::command]
async fn get_bucket_size(
    state: tauri::State<'_, AppState>,
    input: GetBucketSizeInput,
) -> Result<GetBucketSizeResponse, ErrorResponse> {
    // Get the connection config from state
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&input.connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            input.connection_id
        ))
        .to_response()
    })?;

    // Create S3 client from connection config
    let client = s3::create_s3_client(&connection).await;

    // Calculate the bucket size
    s3::get_bucket_size(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Create a new S3 bucket using explicit connection parameters
/// This is useful when you want to create a bucket without storing the connection
///
/// # Arguments
/// * `input` - CreateBucketInput containing bucket_name, region, and acl
/// * `endpoint` - S3 endpoint URL
/// * `access_key` - S3 access key
/// * `secret_key` - S3 secret key
/// * `path_style` - Whether to use path-style URLs
///
/// # Returns
/// * `Ok(CreateBucketResponse)` - Bucket details on success
/// * `Err(ErrorResponse)` - Structured error response on failure
#[tauri::command]
async fn create_bucket_with_credentials(
    bucket_name: String,
    region: String,
    acl: Option<models::BucketAcl>,
    endpoint: String,
    access_key: String,
    secret_key: String,
    path_style: Option<bool>,
) -> Result<CreateBucketResponse, ErrorResponse> {
    // Validate inputs using the new error system
    if bucket_name.trim().is_empty() {
        return Err(AppError::InvalidBucketName(
            String::new(),
            "Bucket name is required".to_string(),
        )
        .to_response());
    }
    if region.trim().is_empty() {
        return Err(AppError::ValidationRegionRequired.to_response());
    }
    if endpoint.trim().is_empty() {
        return Err(AppError::ValidationEndpointRequired.to_response());
    }
    if access_key.trim().is_empty() {
        return Err(AppError::ValidationAccessKeyRequired.to_response());
    }
    if secret_key.trim().is_empty() {
        return Err(AppError::ValidationSecretKeyRequired.to_response());
    }

    let input = CreateBucketInput {
        bucket_name,
        region: region.clone(),
        acl: acl.unwrap_or_default(),
        connection_id: String::new(), // Not used in this flow
    };

    // Create S3 client directly from parameters
    let client = s3::create_s3_client_from_params(
        &endpoint,
        &region,
        &access_key,
        &secret_key,
        path_style.unwrap_or(false),
    )
    .await;

    // Create the bucket
    s3::create_bucket(&client, &input)
        .await
        .map_err(|e| e.to_response())
}

/// Test an S3 connection using explicit parameters
///
/// This command tests connectivity and authentication without storing the connection.
/// Useful for validating credentials before saving a connection configuration.
///
/// # Arguments
/// * `endpoint` - S3 endpoint URL
/// * `region` - AWS region
/// * `access_key` - Access key ID
/// * `secret_key` - Secret access key
/// * `path_style` - Whether to use path-style URLs (required for MinIO, optional for others)
///
/// # Returns
/// * `Ok(())` - Connection is valid and working
/// * `Err(ErrorResponse)` - Connection failed with specific error details
#[tauri::command]
async fn test_connection(
    endpoint: String,
    region: String,
    access_key: String,
    secret_key: String,
    path_style: Option<bool>,
) -> Result<(), ErrorResponse> {
    // Validate inputs
    if endpoint.trim().is_empty() {
        return Err(AppError::ValidationEndpointRequired.to_response());
    }
    if region.trim().is_empty() {
        return Err(AppError::ValidationRegionRequired.to_response());
    }
    if access_key.trim().is_empty() {
        return Err(AppError::ValidationAccessKeyRequired.to_response());
    }
    if secret_key.trim().is_empty() {
        return Err(AppError::ValidationSecretKeyRequired.to_response());
    }

    // Test the connection
    s3::test_connection_with_params(
        &endpoint,
        &region,
        &access_key,
        &secret_key,
        path_style.unwrap_or(false),
    )
    .await
    .map_err(|e| e.to_response())
}

/// Test an existing stored S3 connection
///
/// # Arguments
/// * `connection_id` - The ID of the stored connection to test
///
/// # Returns
/// * `Ok(())` - Connection is valid and working
/// * `Err(ErrorResponse)` - Connection failed with specific error details
#[tauri::command]
async fn test_stored_connection(
    state: tauri::State<'_, AppState>,
    connection_id: String,
) -> Result<(), ErrorResponse> {
    // Get the connection config from state
    let connection = {
        let connections = state.connections.lock().unwrap();
        connections.get(&connection_id).cloned()
    };

    let connection = connection.ok_or_else(|| {
        AppError::InternalError(format!(
            "Connection '{}' not found. Please create a connection first.",
            connection_id
        ))
        .to_response()
    })?;

    // Test the connection
    s3::test_connection(&connection)
        .await
        .map_err(|e| e.to_response())
}

/// Get provider defaults for a given S3 provider type
///
/// Returns default endpoint, region, and path-style settings for the provider.
///
/// # Arguments
/// * `provider` - The S3 provider type
///
/// # Returns
/// Provider defaults including endpoint, region, and whether path-style is required
#[tauri::command]
fn get_provider_defaults(provider: S3Provider) -> ProviderDefaults {
    ProviderDefaults {
        endpoint: s3::provider_defaults::default_endpoint(&provider).to_string(),
        region: s3::provider_defaults::default_region(&provider).to_string(),
        requires_endpoint: s3::provider_defaults::requires_endpoint(&provider),
        path_style: s3::should_use_path_style(&provider),
        description: s3::provider_defaults::provider_description(&provider).to_string(),
    }
}

/// Provider default configuration response
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderDefaults {
    /// Default endpoint URL (empty if user must provide)
    pub endpoint: String,
    /// Default region
    pub region: String,
    /// Whether user must provide endpoint URL
    pub requires_endpoint: bool,
    /// Whether path-style URLs should be used
    pub path_style: bool,
    /// User-friendly provider description
    pub description: String,
}

// ============================================================================
// Storage Commands - Persist connections to local encrypted storage
// ============================================================================

/// Save a connection to persistent local storage (encrypted)
///
/// This command saves the full connection configuration including credentials
/// to the local file system. The sensitive data (credentials) is encrypted
/// using AES-256-GCM before being written to disk.
///
/// # Arguments
/// * `config` - The full connection configuration to save
///
/// # Returns
/// * `Ok(())` - Connection was saved successfully
/// * `Err(ErrorResponse)` - Failed to save connection
#[tauri::command]
fn save_connection_to_storage(
    state: tauri::State<'_, AppState>,
    config: S3ConnectionConfig,
) -> Result<(), ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    storage
        .save_connection(&config)
        .map_err(|e| e.to_response())
}

/// Load a connection from persistent local storage (decrypted)
///
/// This command loads and decrypts a connection configuration from local storage.
/// The connection is also added to the in-memory cache for use with other commands.
///
/// # Arguments
/// * `id` - The unique identifier of the connection to load
///
/// # Returns
/// * `Ok(S3ConnectionSanitized)` - The sanitized connection (without secret key)
/// * `Err(ErrorResponse)` - Connection not found or decryption failed
#[tauri::command]
fn load_connection_from_storage(
    state: tauri::State<'_, AppState>,
    id: String,
) -> Result<S3ConnectionSanitized, ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    let config = storage.load_connection(&id).map_err(|e| e.to_response())?;
    let sanitized = config.to_sanitized();

    // Also add to in-memory cache for use with S3 operations
    let mut connections = state.connections.lock().unwrap();
    connections.insert(config.id.clone(), config);

    Ok(sanitized)
}

/// Delete a connection from persistent local storage
///
/// # Arguments
/// * `id` - The unique identifier of the connection to delete
///
/// # Returns
/// * `Ok(())` - Connection was deleted successfully
/// * `Err(ErrorResponse)` - Connection not found or deletion failed
#[tauri::command]
fn delete_connection_from_storage(
    state: tauri::State<'_, AppState>,
    id: String,
) -> Result<(), ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    storage
        .delete_connection(&id)
        .map_err(|e| e.to_response())?;

    // Also remove from in-memory cache
    let mut connections = state.connections.lock().unwrap();
    connections.remove(&id);

    Ok(())
}

/// List all connections from persistent local storage
///
/// Returns sanitized versions of all stored connections (without secret keys).
/// This is useful for displaying a list of saved connections to the user.
///
/// # Returns
/// * `Ok(Vec<S3ConnectionSanitized>)` - List of all stored connections
/// * `Err(ErrorResponse)` - Failed to read storage
#[tauri::command]
fn list_connections_from_storage(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<S3ConnectionSanitized>, ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    storage.list_connections().map_err(|e| e.to_response())
}

/// Update an existing connection in persistent local storage
///
/// # Arguments
/// * `config` - The updated connection configuration
///
/// # Returns
/// * `Ok(())` - Connection was updated successfully
/// * `Err(ErrorResponse)` - Connection not found or update failed
#[tauri::command]
fn update_connection_in_storage(
    state: tauri::State<'_, AppState>,
    config: S3ConnectionConfig,
) -> Result<(), ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    storage
        .update_connection(&config)
        .map_err(|e| e.to_response())?;

    // Also update in-memory cache
    let mut connections = state.connections.lock().unwrap();
    connections.insert(config.id.clone(), config);

    Ok(())
}

/// Get storage information (path and connection count)
///
/// # Returns
/// * `Ok(StorageInfo)` - Storage path and number of stored connections
/// * `Err(ErrorResponse)` - Failed to read storage
#[tauri::command]
fn get_storage_info(state: tauri::State<'_, AppState>) -> Result<StorageInfo, ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    let connections = storage.list_connections().map_err(|e| e.to_response())?;

    Ok(StorageInfo {
        storage_path: storage.get_storage_path().to_string_lossy().to_string(),
        connection_count: connections.len(),
    })
}

/// Create a connection and save it to persistent storage
///
/// This is a convenience command that combines create_connection and save_connection_to_storage.
/// It validates the input, creates the connection, stores it in memory, and persists it to disk.
///
/// # Arguments
/// * `input` - The connection input data
///
/// # Returns
/// * `Ok(S3ConnectionSanitized)` - The created connection (without secret key)
/// * `Err(ErrorResponse)` - Validation or storage failed
#[tauri::command]
fn create_and_save_connection(
    state: tauri::State<'_, AppState>,
    input: CreateConnectionInput,
) -> Result<S3ConnectionSanitized, ErrorResponse> {
    // Validate required fields using the error system
    if input.name.trim().is_empty() {
        return Err(AppError::ValidationNameRequired.to_response());
    }
    if input.endpoint.trim().is_empty() {
        return Err(AppError::ValidationEndpointRequired.to_response());
    }
    if input.region.trim().is_empty() {
        return Err(AppError::ValidationRegionRequired.to_response());
    }
    if input.access_key.trim().is_empty() {
        return Err(AppError::ValidationAccessKeyRequired.to_response());
    }
    if input.secret_key.trim().is_empty() {
        return Err(AppError::ValidationSecretKeyRequired.to_response());
    }

    let config = input.into_config();
    let sanitized = config.to_sanitized();

    // Save to persistent storage
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;
    storage
        .save_connection(&config)
        .map_err(|e| e.to_response())?;

    // Store in memory cache
    let mut connections = state.connections.lock().unwrap();
    connections.insert(config.id.clone(), config);

    Ok(sanitized)
}

/// Load all connections from storage into memory cache
///
/// This should be called on application startup to populate the in-memory cache
/// with all stored connections, enabling S3 operations.
///
/// # Returns
/// * `Ok(Vec<S3ConnectionSanitized>)` - All loaded connections
/// * `Err(ErrorResponse)` - Failed to load connections
#[tauri::command]
fn load_all_connections_to_memory(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<S3ConnectionSanitized>, ErrorResponse> {
    let storage_guard = state.get_storage().map_err(|e| e.to_response())?;
    let storage = storage_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Storage service not initialized".to_string()).to_response()
    })?;

    let sanitized_connections = storage.list_connections().map_err(|e| e.to_response())?;

    // Load each connection into memory
    let mut connections = state.connections.lock().unwrap();
    for sanitized in &sanitized_connections {
        if let Ok(config) = storage.load_connection(&sanitized.id) {
            connections.insert(config.id.clone(), config);
        }
    }

    Ok(sanitized_connections)
}

// ============================================================================
// Stronghold Commands - Secure credential storage with IOTA Stronghold
// ============================================================================

/// Get Stronghold vault information (path and status)
///
/// This returns information about the Stronghold vault location and whether
/// the vault file exists. The actual vault operations are handled by the
/// frontend through the @tauri-apps/plugin-stronghold TypeScript API.
///
/// # Returns
/// * `Ok(StrongholdInfo)` - Vault path and status
/// * `Err(ErrorResponse)` - Failed to get Stronghold info
#[tauri::command]
fn get_stronghold_info(state: tauri::State<'_, AppState>) -> Result<StrongholdInfo, ErrorResponse> {
    let stronghold_guard = state.get_stronghold().map_err(|e| e.to_response())?;
    let stronghold = stronghold_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Stronghold service not initialized".to_string()).to_response()
    })?;

    Ok(stronghold.get_info())
}

/// Get the Stronghold vault path
///
/// Returns the path where the Stronghold vault file is stored.
/// This is useful for initializing the Stronghold from the frontend.
///
/// # Returns
/// * `Ok(String)` - Path to the Stronghold vault file
/// * `Err(ErrorResponse)` - Failed to get vault path
#[tauri::command]
fn get_stronghold_vault_path(state: tauri::State<'_, AppState>) -> Result<String, ErrorResponse> {
    let stronghold_guard = state.get_stronghold().map_err(|e| e.to_response())?;
    let stronghold = stronghold_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Stronghold service not initialized".to_string()).to_response()
    })?;

    Ok(stronghold.get_vault_path_string())
}

/// Generate a record path for a connection ID
///
/// Creates a standardized path for storing connection credentials in Stronghold.
///
/// # Arguments
/// * `connection_id` - The unique identifier of the connection
///
/// # Returns
/// * `String` - The record path for the connection
#[tauri::command]
fn get_stronghold_record_path(connection_id: String) -> String {
    StrongholdService::connection_record_path(&connection_id)
}

/// Serialize a connection configuration to bytes for Stronghold storage
///
/// # Arguments
/// * `config` - The full connection configuration to serialize
///
/// # Returns
/// * `Ok(Vec<u8>)` - Serialized connection data
/// * `Err(ErrorResponse)` - Serialization failed
#[tauri::command]
fn serialize_connection_for_stronghold(
    config: S3ConnectionConfig,
) -> Result<Vec<u8>, ErrorResponse> {
    StrongholdService::serialize_connection(&config).map_err(|e| e.to_response())
}

/// Deserialize a connection configuration from Stronghold bytes
///
/// # Arguments
/// * `data` - The serialized connection data
///
/// # Returns
/// * `Ok(S3ConnectionConfig)` - Deserialized connection configuration
/// * `Err(ErrorResponse)` - Deserialization failed
#[tauri::command]
fn deserialize_connection_from_stronghold(
    data: Vec<u8>,
) -> Result<S3ConnectionConfig, ErrorResponse> {
    StrongholdService::deserialize_connection(&data).map_err(|e| e.to_response())
}

/// Load a connection into memory from deserialized data
///
/// This command takes connection data (typically retrieved from Stronghold)
/// and loads it into the in-memory cache for use with S3 operations.
///
/// # Arguments
/// * `config` - The full connection configuration
///
/// # Returns
/// * `Ok(S3ConnectionSanitized)` - Sanitized connection (without secret key)
#[tauri::command]
fn load_connection_to_memory(
    state: tauri::State<'_, AppState>,
    config: S3ConnectionConfig,
) -> Result<S3ConnectionSanitized, ErrorResponse> {
    let sanitized = config.to_sanitized();

    // Store in memory cache for S3 operations
    let mut connections = state.connections.lock().unwrap();
    connections.insert(config.id.clone(), config);

    Ok(sanitized)
}

/// Get the vault initialization status
///
/// This command checks whether the Stronghold vault exists and returns
/// status information useful for determining if this is a first-time launch.
/// The `passwordStored` parameter indicates whether a password has been
/// stored in the Tauri store (checked by the frontend).
///
/// # Arguments
/// * `password_stored` - Whether a password exists in the Tauri store
///
/// # Returns
/// * `Ok(VaultInitStatus)` - Vault initialization status
/// * `Err(ErrorResponse)` - Failed to get status
#[tauri::command]
fn get_vault_init_status(
    state: tauri::State<'_, AppState>,
    password_stored: bool,
) -> Result<VaultInitStatus, ErrorResponse> {
    let stronghold_guard = state.get_stronghold().map_err(|e| e.to_response())?;
    let stronghold = stronghold_guard.as_ref().ok_or_else(|| {
        AppError::InternalError("Stronghold service not initialized".to_string()).to_response()
    })?;

    Ok(stronghold.get_vault_init_status(password_stored))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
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
            greet,
            get_providers,
            get_provider_defaults,
            create_connection,
            serialize_connection,
            deserialize_connection,
            store_connection,
            create_bucket,
            list_buckets,
            delete_bucket,
            delete_object,
            delete_objects,
            list_objects,
            get_bucket_size,
            create_bucket_with_credentials,
            test_connection,
            test_stored_connection,
            // Storage commands
            save_connection_to_storage,
            load_connection_from_storage,
            delete_connection_from_storage,
            list_connections_from_storage,
            update_connection_in_storage,
            get_storage_info,
            create_and_save_connection,
            load_all_connections_to_memory,
            // Stronghold commands
            get_stronghold_info,
            get_stronghold_vault_path,
            get_stronghold_record_path,
            serialize_connection_for_stronghold,
            deserialize_connection_from_stronghold,
            load_connection_to_memory,
            get_vault_init_status
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
