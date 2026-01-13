//! Bandwidth Throttling Actions
//!
//! Tauri commands for managing bandwidth throttling settings.

use crate::errors::ErrorResponse;
use crate::s3::throttle::{BandwidthSettings, BANDWIDTH_MANAGER};
use serde::{Deserialize, Serialize};

/// Input for updating bandwidth settings
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateBandwidthSettingsInput {
    /// The new bandwidth settings
    pub settings: BandwidthSettings,
}

/// Response from bandwidth operations
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BandwidthSettingsResponse {
    /// The current bandwidth settings
    pub settings: BandwidthSettings,
}

/// Get the current bandwidth settings
#[tauri::command]
pub async fn get_bandwidth_settings() -> Result<BandwidthSettingsResponse, ErrorResponse> {
    let settings = BANDWIDTH_MANAGER.get_settings().await;
    Ok(BandwidthSettingsResponse { settings })
}

/// Update the bandwidth settings
#[tauri::command]
pub async fn update_bandwidth_settings(
    input: UpdateBandwidthSettingsInput,
) -> Result<BandwidthSettingsResponse, ErrorResponse> {
    BANDWIDTH_MANAGER.update_settings(input.settings).await;
    let settings = BANDWIDTH_MANAGER.get_settings().await;
    Ok(BandwidthSettingsResponse { settings })
}

/// Get the effective current limits (considering schedule)
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EffectiveLimitsResponse {
    /// Effective upload limit (bytes/sec, 0 = unlimited)
    pub upload_limit: u64,
    /// Effective download limit (bytes/sec, 0 = unlimited)
    pub download_limit: u64,
    /// Whether throttling is currently active
    pub is_throttling_active: bool,
    /// Whether scheduled throttling is currently in effect
    pub is_schedule_active: bool,
    /// Human-readable upload limit
    pub upload_limit_display: String,
    /// Human-readable download limit
    pub download_limit_display: String,
}

/// Get the effective current bandwidth limits
#[tauri::command]
pub async fn get_effective_bandwidth_limits() -> Result<EffectiveLimitsResponse, ErrorResponse> {
    let settings = BANDWIDTH_MANAGER.get_settings().await;

    let upload_limit = settings.effective_upload_limit();
    let download_limit = settings.effective_download_limit();
    let is_schedule_active = settings.schedule.is_active_now();

    Ok(EffectiveLimitsResponse {
        upload_limit,
        download_limit,
        is_throttling_active: settings.enabled && (upload_limit > 0 || download_limit > 0),
        is_schedule_active,
        upload_limit_display: crate::s3::throttle::format_bandwidth_limit(upload_limit),
        download_limit_display: crate::s3::throttle::format_bandwidth_limit(download_limit),
    })
}
