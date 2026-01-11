/// Connection management - create, test, and manage S3 connections
use crate::errors::{AppError, ErrorResponse};
use crate::models::{CreateConnectionInput, S3ConnectionConfig, S3ConnectionSanitized, S3Provider};
use crate::{s3, AppState};

/// Get the list of supported S3 providers
#[tauri::command]
pub fn get_providers() -> Vec<S3Provider> {
    vec![
        S3Provider::AwsS3,
        S3Provider::MinIO,
        S3Provider::Wasabi,
        S3Provider::DigitalOceanSpaces,
        S3Provider::Backblaze,
        S3Provider::CloudflareR2,
        S3Provider::Custom,
    ]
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

/// Get provider defaults for a given S3 provider type
#[tauri::command]
pub fn get_provider_defaults(provider: S3Provider) -> ProviderDefaults {
    ProviderDefaults {
        endpoint: s3::provider_defaults::default_endpoint(&provider).to_string(),
        region: s3::provider_defaults::default_region(&provider).to_string(),
        requires_endpoint: s3::provider_defaults::requires_endpoint(&provider),
        path_style: s3::should_use_path_style(&provider),
        description: s3::provider_defaults::provider_description(&provider).to_string(),
    }
}

/// Create a connection (in-memory only)
#[tauri::command]
pub fn create_connection(
    state: tauri::State<'_, AppState>,
    input: CreateConnectionInput,
) -> Result<S3ConnectionSanitized, ErrorResponse> {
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

    let mut connections = state.connections.lock().unwrap();
    connections.insert(config.id.clone(), config);

    Ok(sanitized)
}

/// Serialize a connection config to JSON
#[tauri::command]
pub fn serialize_connection(input: CreateConnectionInput) -> Result<String, ErrorResponse> {
    let config = input.into_config();
    config
        .to_json()
        .map_err(|e| AppError::SerializationFailed(e.to_string()).to_response())
}

/// Deserialize a connection config from JSON
#[tauri::command]
pub fn deserialize_connection(json: String) -> Result<S3ConnectionSanitized, ErrorResponse> {
    let config = S3ConnectionConfig::from_json(&json)
        .map_err(|e| AppError::DeserializationFailed(e.to_string()).to_response())?;
    Ok(config.to_sanitized())
}

/// Store a connection from JSON string
#[tauri::command]
pub fn store_connection(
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

/// Test a connection with explicit parameters
#[tauri::command]
pub async fn test_connection(
    endpoint: String,
    region: String,
    access_key: String,
    secret_key: String,
    path_style: Option<bool>,
) -> Result<(), ErrorResponse> {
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

/// Test an existing stored connection
#[tauri::command]
pub async fn test_stored_connection(
    state: tauri::State<'_, AppState>,
    connection_id: String,
) -> Result<(), ErrorResponse> {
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

    s3::test_connection(&connection)
        .await
        .map_err(|e| e.to_response())
}
