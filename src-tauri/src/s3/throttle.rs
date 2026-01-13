//! Bandwidth Throttling Module
//!
//! This module provides bandwidth throttling for uploads and downloads
//! using a token bucket algorithm with support for:
//! - Global upload/download speed limits
//! - Per-transfer overrides
//! - Scheduled throttling (business hours)
//! - Burst allowance for smooth transfers

use chrono::{Datelike, Local, NaiveTime, Weekday};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;
use tokio::time::sleep;

/// Bandwidth limit in bytes per second (0 = unlimited)
pub type BytesPerSecond = u64;

/// Time range for scheduled throttling
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimeRange {
    /// Start hour (0-23)
    pub start_hour: u8,
    /// Start minute (0-59)
    pub start_minute: u8,
    /// End hour (0-23)
    pub end_hour: u8,
    /// End minute (0-59)
    pub end_minute: u8,
}

impl Default for TimeRange {
    fn default() -> Self {
        Self {
            start_hour: 9,
            start_minute: 0,
            end_hour: 17,
            end_minute: 0,
        }
    }
}

impl TimeRange {
    /// Check if the given time falls within this range
    pub fn contains(&self, time: NaiveTime) -> bool {
        let start = NaiveTime::from_hms_opt(self.start_hour as u32, self.start_minute as u32, 0)
            .unwrap_or_else(|| NaiveTime::from_hms_opt(9, 0, 0).unwrap());
        let end = NaiveTime::from_hms_opt(self.end_hour as u32, self.end_minute as u32, 0)
            .unwrap_or_else(|| NaiveTime::from_hms_opt(17, 0, 0).unwrap());

        if start <= end {
            // Normal range (e.g., 9:00 - 17:00)
            time >= start && time < end
        } else {
            // Overnight range (e.g., 22:00 - 06:00)
            time >= start || time < end
        }
    }
}

/// Days of the week for scheduled throttling
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleDays {
    pub monday: bool,
    pub tuesday: bool,
    pub wednesday: bool,
    pub thursday: bool,
    pub friday: bool,
    pub saturday: bool,
    pub sunday: bool,
}

impl ScheduleDays {
    /// Create a weekday-only schedule (Mon-Fri)
    pub fn weekdays() -> Self {
        Self {
            monday: true,
            tuesday: true,
            wednesday: true,
            thursday: true,
            friday: true,
            saturday: false,
            sunday: false,
        }
    }

    /// Create an everyday schedule
    pub fn every_day() -> Self {
        Self {
            monday: true,
            tuesday: true,
            wednesday: true,
            thursday: true,
            friday: true,
            saturday: true,
            sunday: true,
        }
    }

    /// Check if the given weekday is enabled
    pub fn is_enabled(&self, weekday: Weekday) -> bool {
        match weekday {
            Weekday::Mon => self.monday,
            Weekday::Tue => self.tuesday,
            Weekday::Wed => self.wednesday,
            Weekday::Thu => self.thursday,
            Weekday::Fri => self.friday,
            Weekday::Sat => self.saturday,
            Weekday::Sun => self.sunday,
        }
    }
}

/// Throttle schedule configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ThrottleSchedule {
    /// Whether scheduled throttling is enabled
    pub enabled: bool,
    /// Time range when throttling is active
    pub time_range: TimeRange,
    /// Days when throttling is active
    pub days: ScheduleDays,
    /// Upload limit during scheduled hours (bytes/sec, 0 = unlimited)
    pub upload_limit: BytesPerSecond,
    /// Download limit during scheduled hours (bytes/sec, 0 = unlimited)
    pub download_limit: BytesPerSecond,
}

impl Default for ThrottleSchedule {
    fn default() -> Self {
        Self {
            enabled: false,
            time_range: TimeRange::default(),
            days: ScheduleDays::weekdays(),
            upload_limit: 5 * 1024 * 1024, // 5 MB/s default during business hours
            download_limit: 5 * 1024 * 1024,
        }
    }
}

impl ThrottleSchedule {
    /// Check if the schedule is currently active
    pub fn is_active_now(&self) -> bool {
        if !self.enabled {
            return false;
        }

        let now = Local::now();
        let weekday = now.weekday();
        let time = now.time();

        self.days.is_enabled(weekday) && self.time_range.contains(time)
    }
}

/// Global bandwidth throttling settings
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BandwidthSettings {
    /// Whether bandwidth throttling is enabled
    pub enabled: bool,
    /// Global upload limit (bytes/sec, 0 = unlimited)
    pub upload_limit: BytesPerSecond,
    /// Global download limit (bytes/sec, 0 = unlimited)
    pub download_limit: BytesPerSecond,
    /// Allow brief bursts above the limit (improves perceived speed)
    pub burst_enabled: bool,
    /// Burst multiplier (e.g., 1.5 = allow 50% more in short bursts)
    pub burst_multiplier: f64,
    /// Scheduled throttling configuration
    pub schedule: ThrottleSchedule,
}

impl Default for BandwidthSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            upload_limit: 0, // Unlimited by default
            download_limit: 0,
            burst_enabled: true,
            burst_multiplier: 1.5,
            schedule: ThrottleSchedule::default(),
        }
    }
}

impl BandwidthSettings {
    /// Get the effective upload limit considering schedule
    pub fn effective_upload_limit(&self) -> BytesPerSecond {
        if !self.enabled {
            return 0; // Unlimited
        }

        // Check if scheduled throttling is active
        if self.schedule.is_active_now() && self.schedule.upload_limit > 0 {
            return self.schedule.upload_limit;
        }

        self.upload_limit
    }

    /// Get the effective download limit considering schedule
    pub fn effective_download_limit(&self) -> BytesPerSecond {
        if !self.enabled {
            return 0; // Unlimited
        }

        // Check if scheduled throttling is active
        if self.schedule.is_active_now() && self.schedule.download_limit > 0 {
            return self.schedule.download_limit;
        }

        self.download_limit
    }
}

/// Token bucket implementation for rate limiting
///
/// The token bucket algorithm allows for smooth rate limiting with burst support.
/// Tokens are added at a constant rate up to a maximum capacity, and each byte
/// transferred consumes one token.
#[derive(Debug)]
pub struct TokenBucket {
    /// Maximum tokens (burst capacity)
    capacity: u64,
    /// Current available tokens
    tokens: f64,
    /// Rate at which tokens are added (per second)
    refill_rate: f64,
    /// Last time tokens were refilled
    last_refill: Instant,
}

impl TokenBucket {
    /// Create a new token bucket with the given rate limit
    ///
    /// # Arguments
    /// * `bytes_per_second` - The rate limit in bytes per second
    /// * `burst_multiplier` - How much burst capacity above the rate (e.g., 1.5 = 50% burst)
    pub fn new(bytes_per_second: u64, burst_multiplier: f64) -> Self {
        let capacity = (bytes_per_second as f64 * burst_multiplier) as u64;
        Self {
            capacity,
            tokens: capacity as f64, // Start full
            refill_rate: bytes_per_second as f64,
            last_refill: Instant::now(),
        }
    }

    /// Update the rate limit
    pub fn update_rate(&mut self, bytes_per_second: u64, burst_multiplier: f64) {
        self.refill_rate = bytes_per_second as f64;
        self.capacity = (bytes_per_second as f64 * burst_multiplier) as u64;
        // Don't exceed new capacity
        if self.tokens > self.capacity as f64 {
            self.tokens = self.capacity as f64;
        }
    }

    /// Refill tokens based on elapsed time
    fn refill(&mut self) {
        let now = Instant::now();
        let elapsed = now.duration_since(self.last_refill).as_secs_f64();
        self.last_refill = now;

        // Add tokens based on elapsed time
        self.tokens = (self.tokens + elapsed * self.refill_rate).min(self.capacity as f64);
    }

    /// Try to consume tokens, returns the time to wait if insufficient
    ///
    /// # Arguments
    /// * `bytes` - Number of bytes (tokens) to consume
    ///
    /// # Returns
    /// * `Ok(())` - Tokens consumed successfully
    /// * `Err(Duration)` - Wait this long before trying again
    pub fn try_consume(&mut self, bytes: u64) -> Result<(), Duration> {
        self.refill();

        let bytes_f64 = bytes as f64;

        if self.tokens >= bytes_f64 {
            self.tokens -= bytes_f64;
            Ok(())
        } else {
            // Calculate wait time
            let deficit = bytes_f64 - self.tokens;
            let wait_secs = deficit / self.refill_rate;
            Err(Duration::from_secs_f64(wait_secs))
        }
    }

    /// Consume tokens, waiting if necessary
    ///
    /// # Arguments
    /// * `bytes` - Number of bytes (tokens) to consume
    pub async fn consume(&mut self, bytes: u64) {
        loop {
            match self.try_consume(bytes) {
                Ok(()) => return,
                Err(wait_duration) => {
                    // Wait, but with a minimum to prevent busy-waiting
                    let wait = wait_duration.max(Duration::from_millis(10));
                    sleep(wait).await;
                }
            }
        }
    }

    /// Get the current fill level (0.0 to 1.0)
    pub fn fill_level(&mut self) -> f64 {
        self.refill();
        self.tokens / self.capacity as f64
    }
}

/// Bandwidth throttler that manages throttling for a single transfer
#[derive(Debug)]
pub struct TransferThrottle {
    /// Token bucket for rate limiting
    bucket: Option<TokenBucket>,
    /// Current rate limit (0 = unlimited)
    limit: BytesPerSecond,
    /// Whether burst is enabled
    burst_enabled: bool,
    /// Burst multiplier
    burst_multiplier: f64,
}

impl TransferThrottle {
    /// Create a new transfer throttle
    pub fn new(limit: BytesPerSecond, burst_enabled: bool, burst_multiplier: f64) -> Self {
        let bucket = if limit > 0 {
            Some(TokenBucket::new(
                limit,
                if burst_enabled { burst_multiplier } else { 1.0 },
            ))
        } else {
            None
        };

        Self {
            bucket,
            limit,
            burst_enabled,
            burst_multiplier,
        }
    }

    /// Create an unlimited throttle (no throttling)
    pub fn unlimited() -> Self {
        Self {
            bucket: None,
            limit: 0,
            burst_enabled: false,
            burst_multiplier: 1.0,
        }
    }

    /// Update the rate limit
    pub fn update_limit(&mut self, limit: BytesPerSecond) {
        self.limit = limit;
        if limit > 0 {
            let multiplier = if self.burst_enabled {
                self.burst_multiplier
            } else {
                1.0
            };
            if let Some(ref mut bucket) = self.bucket {
                bucket.update_rate(limit, multiplier);
            } else {
                self.bucket = Some(TokenBucket::new(limit, multiplier));
            }
        } else {
            self.bucket = None;
        }
    }

    /// Wait for bandwidth, applying throttling
    ///
    /// Call this after each chunk transfer to respect the rate limit.
    ///
    /// # Arguments
    /// * `bytes` - Number of bytes that were transferred
    pub async fn wait_for_bandwidth(&mut self, bytes: u64) {
        if let Some(ref mut bucket) = self.bucket {
            bucket.consume(bytes).await;
        }
    }

    /// Check if throttling is enabled
    pub fn is_throttled(&self) -> bool {
        self.limit > 0 && self.bucket.is_some()
    }

    /// Get the current rate limit
    pub fn get_limit(&self) -> BytesPerSecond {
        self.limit
    }

    /// Get the fill level of the bucket (0.0 to 1.0, 1.0 = unlimited)
    pub fn fill_level(&mut self) -> f64 {
        if let Some(ref mut bucket) = self.bucket {
            bucket.fill_level()
        } else {
            1.0 // Unlimited = always full
        }
    }
}

/// Global bandwidth manager for the application
#[derive(Debug)]
pub struct BandwidthManager {
    /// Current settings
    settings: RwLock<BandwidthSettings>,
}

impl Default for BandwidthManager {
    fn default() -> Self {
        Self::new()
    }
}

impl BandwidthManager {
    /// Create a new bandwidth manager
    pub fn new() -> Self {
        Self {
            settings: RwLock::new(BandwidthSettings::default()),
        }
    }

    /// Update the bandwidth settings
    pub async fn update_settings(&self, settings: BandwidthSettings) {
        let mut current = self.settings.write().await;
        *current = settings;
    }

    /// Get the current settings
    pub async fn get_settings(&self) -> BandwidthSettings {
        self.settings.read().await.clone()
    }

    /// Create a throttle for an upload transfer
    pub async fn create_upload_throttle(
        &self,
        override_limit: Option<BytesPerSecond>,
    ) -> TransferThrottle {
        let settings = self.settings.read().await;

        // Use override if provided, otherwise use effective limit
        let limit = override_limit.unwrap_or_else(|| settings.effective_upload_limit());

        TransferThrottle::new(limit, settings.burst_enabled, settings.burst_multiplier)
    }

    /// Create a throttle for a download transfer
    pub async fn create_download_throttle(
        &self,
        override_limit: Option<BytesPerSecond>,
    ) -> TransferThrottle {
        let settings = self.settings.read().await;

        // Use override if provided, otherwise use effective limit
        let limit = override_limit.unwrap_or_else(|| settings.effective_download_limit());

        TransferThrottle::new(limit, settings.burst_enabled, settings.burst_multiplier)
    }

    /// Check if throttling is currently enabled
    pub async fn is_throttling_enabled(&self) -> bool {
        let settings = self.settings.read().await;
        settings.enabled && (settings.upload_limit > 0 || settings.download_limit > 0)
    }
}

/// Global bandwidth manager instance
lazy_static::lazy_static! {
    pub static ref BANDWIDTH_MANAGER: Arc<BandwidthManager> = Arc::new(BandwidthManager::new());
}

/// Format a bandwidth limit for display
pub fn format_bandwidth_limit(bytes_per_second: BytesPerSecond) -> String {
    if bytes_per_second == 0 {
        "Unlimited".to_string()
    } else {
        const KB: u64 = 1024;
        const MB: u64 = KB * 1024;
        const GB: u64 = MB * 1024;

        if bytes_per_second < KB {
            format!("{} B/s", bytes_per_second)
        } else if bytes_per_second < MB {
            format!("{:.1} KB/s", bytes_per_second as f64 / KB as f64)
        } else if bytes_per_second < GB {
            format!("{:.1} MB/s", bytes_per_second as f64 / MB as f64)
        } else {
            format!("{:.2} GB/s", bytes_per_second as f64 / GB as f64)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_time_range_contains() {
        let range = TimeRange {
            start_hour: 9,
            start_minute: 0,
            end_hour: 17,
            end_minute: 0,
        };

        // Within range
        assert!(range.contains(NaiveTime::from_hms_opt(10, 0, 0).unwrap()));
        assert!(range.contains(NaiveTime::from_hms_opt(9, 0, 0).unwrap()));
        assert!(range.contains(NaiveTime::from_hms_opt(16, 59, 0).unwrap()));

        // Outside range
        assert!(!range.contains(NaiveTime::from_hms_opt(8, 0, 0).unwrap()));
        assert!(!range.contains(NaiveTime::from_hms_opt(17, 0, 0).unwrap()));
        assert!(!range.contains(NaiveTime::from_hms_opt(20, 0, 0).unwrap()));
    }

    #[test]
    fn test_overnight_time_range() {
        let range = TimeRange {
            start_hour: 22,
            start_minute: 0,
            end_hour: 6,
            end_minute: 0,
        };

        // Within range
        assert!(range.contains(NaiveTime::from_hms_opt(23, 0, 0).unwrap()));
        assert!(range.contains(NaiveTime::from_hms_opt(3, 0, 0).unwrap()));
        assert!(range.contains(NaiveTime::from_hms_opt(22, 0, 0).unwrap()));

        // Outside range
        assert!(!range.contains(NaiveTime::from_hms_opt(6, 0, 0).unwrap()));
        assert!(!range.contains(NaiveTime::from_hms_opt(12, 0, 0).unwrap()));
        assert!(!range.contains(NaiveTime::from_hms_opt(21, 0, 0).unwrap()));
    }

    #[test]
    fn test_schedule_days() {
        let weekdays = ScheduleDays::weekdays();
        assert!(weekdays.is_enabled(Weekday::Mon));
        assert!(weekdays.is_enabled(Weekday::Fri));
        assert!(!weekdays.is_enabled(Weekday::Sat));
        assert!(!weekdays.is_enabled(Weekday::Sun));
    }

    #[test]
    fn test_token_bucket_immediate_consume() {
        let mut bucket = TokenBucket::new(1000, 1.0);

        // Should be able to consume immediately when full
        assert!(bucket.try_consume(500).is_ok());
        assert!(bucket.try_consume(400).is_ok());
    }

    #[test]
    fn test_token_bucket_wait_needed() {
        let mut bucket = TokenBucket::new(1000, 1.0);

        // Consume all tokens
        let _ = bucket.try_consume(1000);

        // Should need to wait now
        let result = bucket.try_consume(100);
        assert!(result.is_err());

        if let Err(wait) = result {
            // Should need to wait approximately 0.1 seconds for 100 bytes at 1000 bytes/sec
            assert!(wait.as_secs_f64() > 0.05);
            assert!(wait.as_secs_f64() < 0.2);
        }
    }

    #[test]
    fn test_bandwidth_limit_formatting() {
        assert_eq!(format_bandwidth_limit(0), "Unlimited");
        assert_eq!(format_bandwidth_limit(512), "512 B/s");
        assert_eq!(format_bandwidth_limit(1024), "1.0 KB/s");
        assert_eq!(format_bandwidth_limit(5 * 1024 * 1024), "5.0 MB/s");
        assert_eq!(format_bandwidth_limit(2 * 1024 * 1024 * 1024), "2.00 GB/s");
    }

    #[test]
    fn test_transfer_throttle_unlimited() {
        let throttle = TransferThrottle::unlimited();
        assert!(!throttle.is_throttled());
        assert_eq!(throttle.get_limit(), 0);
    }

    #[test]
    fn test_transfer_throttle_limited() {
        let throttle = TransferThrottle::new(1024 * 1024, true, 1.5);
        assert!(throttle.is_throttled());
        assert_eq!(throttle.get_limit(), 1024 * 1024);
    }
}
