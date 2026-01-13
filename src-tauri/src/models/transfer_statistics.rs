//! Transfer Statistics Models
//!
//! Data structures for tracking aggregate transfer statistics including
//! total uploaded/downloaded bytes, average speed, success rate, and session totals.

use serde::{Deserialize, Serialize};
use std::collections::VecDeque;

/// Transfer type for statistics
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum StatisticsTransferType {
    Upload,
    Download,
}

/// Time period for statistics aggregation
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum StatisticsPeriod {
    Session,
    Today,
    Week,
    Month,
    All,
}

/// Individual transfer record for statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferRecord {
    /// Unique identifier
    pub id: String,
    /// Type of transfer
    pub transfer_type: StatisticsTransferType,
    /// Total bytes transferred
    pub bytes_transferred: u64,
    /// Total bytes of the transfer
    pub total_bytes: u64,
    /// Duration in milliseconds
    pub duration_ms: u64,
    /// Average speed in bytes/sec
    pub average_speed: f64,
    /// Peak speed in bytes/sec
    pub peak_speed: f64,
    /// Whether transfer completed successfully
    pub successful: bool,
    /// Connection ID
    pub connection_id: String,
    /// Bucket name
    pub bucket_name: String,
    /// Object key
    pub object_key: String,
    /// Start timestamp (Unix ms)
    pub started_at: u64,
    /// End timestamp (Unix ms)
    pub completed_at: u64,
    /// Error message if failed
    pub error_message: Option<String>,
}

/// Aggregate statistics for a period
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AggregateStatistics {
    /// Total number of uploads
    pub total_uploads: u64,
    /// Total number of downloads
    pub total_downloads: u64,
    /// Total bytes uploaded
    pub total_bytes_uploaded: u64,
    /// Total bytes downloaded
    pub total_bytes_downloaded: u64,
    /// Successful transfers count
    pub successful_transfers: u64,
    /// Failed transfers count
    pub failed_transfers: u64,
    /// Success rate (0-100)
    pub success_rate: f64,
    /// Average upload speed (bytes/sec)
    pub average_upload_speed: f64,
    /// Average download speed (bytes/sec)
    pub average_download_speed: f64,
    /// Peak upload speed (bytes/sec)
    pub peak_upload_speed: f64,
    /// Peak download speed (bytes/sec)
    pub peak_download_speed: f64,
    /// Total transfer time (ms)
    pub total_transfer_time_ms: u64,
    /// Average transfer time (ms)
    pub average_transfer_time_ms: f64,
    /// Period start timestamp
    pub period_start: u64,
    /// Period end timestamp
    pub period_end: u64,
}

impl Default for AggregateStatistics {
    fn default() -> Self {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;

        Self {
            total_uploads: 0,
            total_downloads: 0,
            total_bytes_uploaded: 0,
            total_bytes_downloaded: 0,
            successful_transfers: 0,
            failed_transfers: 0,
            success_rate: 0.0,
            average_upload_speed: 0.0,
            average_download_speed: 0.0,
            peak_upload_speed: 0.0,
            peak_download_speed: 0.0,
            total_transfer_time_ms: 0,
            average_transfer_time_ms: 0.0,
            period_start: now,
            period_end: now,
        }
    }
}

impl AggregateStatistics {
    /// Update statistics with a new transfer record
    pub fn add_transfer(&mut self, record: &TransferRecord) {
        match record.transfer_type {
            StatisticsTransferType::Upload => {
                self.total_uploads += 1;
                self.total_bytes_uploaded += record.bytes_transferred;
                if record.average_speed > self.peak_upload_speed {
                    self.peak_upload_speed = record.average_speed;
                }
            }
            StatisticsTransferType::Download => {
                self.total_downloads += 1;
                self.total_bytes_downloaded += record.bytes_transferred;
                if record.average_speed > self.peak_download_speed {
                    self.peak_download_speed = record.average_speed;
                }
            }
        }

        if record.successful {
            self.successful_transfers += 1;
        } else {
            self.failed_transfers += 1;
        }

        self.total_transfer_time_ms += record.duration_ms;

        // Update averages
        self.recalculate_averages();

        // Update period end
        self.period_end = record.completed_at;
    }

    /// Recalculate average values
    pub fn recalculate_averages(&mut self) {
        let total_transfers = self.successful_transfers + self.failed_transfers;

        // Success rate
        if total_transfers > 0 {
            self.success_rate =
                (self.successful_transfers as f64 / total_transfers as f64) * 100.0;
        }

        // Average transfer time
        if total_transfers > 0 {
            self.average_transfer_time_ms =
                self.total_transfer_time_ms as f64 / total_transfers as f64;
        }

        // Average upload speed (bytes / time)
        if self.total_uploads > 0 && self.total_transfer_time_ms > 0 {
            // Calculate based on total bytes and approximate upload time
            let upload_time_ms = self.total_transfer_time_ms as f64
                * (self.total_uploads as f64 / (self.total_uploads + self.total_downloads) as f64);
            if upload_time_ms > 0.0 {
                self.average_upload_speed =
                    (self.total_bytes_uploaded as f64 / upload_time_ms) * 1000.0;
            }
        }

        // Average download speed
        if self.total_downloads > 0 && self.total_transfer_time_ms > 0 {
            let download_time_ms = self.total_transfer_time_ms as f64
                * (self.total_downloads as f64
                    / (self.total_uploads + self.total_downloads) as f64);
            if download_time_ms > 0.0 {
                self.average_download_speed =
                    (self.total_bytes_downloaded as f64 / download_time_ms) * 1000.0;
            }
        }
    }

    /// Reset statistics
    pub fn reset(&mut self) {
        *self = Self::default();
    }
}

/// Real-time bandwidth data point for graphs
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BandwidthDataPoint {
    /// Timestamp (Unix ms)
    pub timestamp: u64,
    /// Upload speed (bytes/sec)
    pub upload_speed: f64,
    /// Download speed (bytes/sec)
    pub download_speed: f64,
    /// Combined speed (bytes/sec)
    pub total_speed: f64,
}

/// Session statistics (in-memory, resets on app restart)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionStatistics {
    /// Session start time
    pub session_started_at: u64,
    /// Current session duration (ms)
    pub session_duration_ms: u64,
    /// Session aggregate stats
    pub aggregate: AggregateStatistics,
    /// Recent bandwidth data points (last 60 seconds)
    pub bandwidth_history: Vec<BandwidthDataPoint>,
    /// Current upload speed
    pub current_upload_speed: f64,
    /// Current download speed
    pub current_download_speed: f64,
    /// Active uploads count
    pub active_uploads: u32,
    /// Active downloads count
    pub active_downloads: u32,
}

impl Default for SessionStatistics {
    fn default() -> Self {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;

        Self {
            session_started_at: now,
            session_duration_ms: 0,
            aggregate: AggregateStatistics::default(),
            bandwidth_history: Vec::new(),
            current_upload_speed: 0.0,
            current_download_speed: 0.0,
            active_uploads: 0,
            active_downloads: 0,
        }
    }
}

/// Persisted statistics summary
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersistedStatistics {
    /// All-time aggregate stats
    pub all_time: AggregateStatistics,
    /// Today's aggregate stats
    pub today: AggregateStatistics,
    /// This week's aggregate stats
    pub week: AggregateStatistics,
    /// This month's aggregate stats
    pub month: AggregateStatistics,
    /// Last updated timestamp
    pub last_updated: u64,
}

impl Default for PersistedStatistics {
    fn default() -> Self {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;

        Self {
            all_time: AggregateStatistics::default(),
            today: AggregateStatistics::default(),
            week: AggregateStatistics::default(),
            month: AggregateStatistics::default(),
            last_updated: now,
        }
    }
}

impl PersistedStatistics {
    /// Check and reset period stats if needed (e.g., new day/week/month)
    pub fn check_and_reset_periods(&mut self) {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;

        // Check if we need to reset daily stats
        if !is_same_day(self.today.period_start, now) {
            self.today = AggregateStatistics::default();
        }

        // Check if we need to reset weekly stats
        if !is_same_week(self.week.period_start, now) {
            self.week = AggregateStatistics::default();
        }

        // Check if we need to reset monthly stats
        if !is_same_month(self.month.period_start, now) {
            self.month = AggregateStatistics::default();
        }

        self.last_updated = now;
    }

    /// Add a transfer record to all relevant period stats
    pub fn add_transfer(&mut self, record: &TransferRecord) {
        self.check_and_reset_periods();

        // Add to all-time stats
        self.all_time.add_transfer(record);

        // Add to today's stats (if transfer completed today)
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;

        if is_same_day(record.completed_at, now) {
            self.today.add_transfer(record);
        }

        if is_same_week(record.completed_at, now) {
            self.week.add_transfer(record);
        }

        if is_same_month(record.completed_at, now) {
            self.month.add_transfer(record);
        }

        self.last_updated = now;
    }
}

/// Transfer statistics state emitted via events
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferStatisticsState {
    /// Session statistics (in-memory)
    pub session: SessionStatistics,
    /// Persisted statistics
    pub persisted: PersistedStatistics,
}

impl Default for TransferStatisticsState {
    fn default() -> Self {
        Self {
            session: SessionStatistics::default(),
            persisted: PersistedStatistics::default(),
        }
    }
}

/// Input for querying transfer history
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryTransferHistoryInput {
    /// Start timestamp filter
    pub start_time: Option<u64>,
    /// End timestamp filter
    pub end_time: Option<u64>,
    /// Transfer type filter
    pub transfer_type: Option<StatisticsTransferType>,
    /// Success filter
    pub successful_only: Option<bool>,
    /// Connection ID filter
    pub connection_id: Option<String>,
    /// Bucket name filter
    pub bucket_name: Option<String>,
    /// Limit results
    pub limit: Option<usize>,
    /// Offset for pagination
    pub offset: Option<usize>,
}

/// Response from transfer history query
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferHistoryResponse {
    /// Transfer records
    pub records: Vec<TransferRecord>,
    /// Total count (without pagination)
    pub total_count: usize,
    /// Has more records
    pub has_more: bool,
}

/// Statistics export format
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatisticsExport {
    /// Export version
    pub version: String,
    /// Export timestamp
    pub exported_at: String,
    /// Aggregate statistics
    pub statistics: PersistedStatistics,
    /// Recent transfer history (optional)
    pub recent_history: Option<Vec<TransferRecord>>,
}

// ============================================================================
// Helper Functions
// ============================================================================

/// Check if two timestamps are in the same day (UTC)
fn is_same_day(ts1: u64, ts2: u64) -> bool {
    let day1 = ts1 / (24 * 60 * 60 * 1000);
    let day2 = ts2 / (24 * 60 * 60 * 1000);
    day1 == day2
}

/// Check if two timestamps are in the same week (UTC, week starts Monday)
fn is_same_week(ts1: u64, ts2: u64) -> bool {
    // Calculate days since epoch
    let days1 = ts1 / (24 * 60 * 60 * 1000);
    let days2 = ts2 / (24 * 60 * 60 * 1000);
    // Epoch (Jan 1, 1970) was a Thursday, so we adjust by 3 days to start week on Monday
    let week1 = (days1 + 3) / 7;
    let week2 = (days2 + 3) / 7;
    week1 == week2
}

/// Check if two timestamps are in the same month (UTC)
fn is_same_month(ts1: u64, ts2: u64) -> bool {
    use chrono::{TimeZone, Utc};

    let dt1 = Utc.timestamp_millis_opt(ts1 as i64).unwrap();
    let dt2 = Utc.timestamp_millis_opt(ts2 as i64).unwrap();

    dt1.format("%Y-%m").to_string() == dt2.format("%Y-%m").to_string()
}

/// In-memory storage for session statistics and bandwidth history
pub struct TransferStatisticsManager {
    /// Session statistics
    session: SessionStatistics,
    /// Persisted statistics
    persisted: PersistedStatistics,
    /// Transfer history (limited to recent records for in-memory)
    history: VecDeque<TransferRecord>,
    /// Maximum history records to keep in memory
    max_history_records: usize,
    /// Maximum bandwidth data points to keep
    max_bandwidth_points: usize,
    /// Accumulated bytes for speed calculation
    accumulated_upload_bytes: u64,
    accumulated_download_bytes: u64,
    /// Last speed calculation timestamp
    last_speed_calc_time: u64,
}

impl Default for TransferStatisticsManager {
    fn default() -> Self {
        Self::new()
    }
}

impl TransferStatisticsManager {
    /// Create a new statistics manager
    pub fn new() -> Self {
        Self {
            session: SessionStatistics::default(),
            persisted: PersistedStatistics::default(),
            history: VecDeque::new(),
            max_history_records: 1000,
            max_bandwidth_points: 60, // 60 seconds of data
            accumulated_upload_bytes: 0,
            accumulated_download_bytes: 0,
            last_speed_calc_time: 0,
        }
    }

    /// Load persisted statistics from storage
    pub fn load_persisted(&mut self, stats: PersistedStatistics) {
        self.persisted = stats;
        self.persisted.check_and_reset_periods();
    }

    /// Get persisted statistics for saving
    pub fn get_persisted(&self) -> PersistedStatistics {
        self.persisted.clone()
    }

    /// Record a completed transfer
    pub fn record_transfer(&mut self, record: TransferRecord) {
        // Add to session stats
        self.session.aggregate.add_transfer(&record);

        // Add to persisted stats
        self.persisted.add_transfer(&record);

        // Add to history
        self.history.push_front(record);
        while self.history.len() > self.max_history_records {
            self.history.pop_back();
        }
    }

    /// Update active transfer counts
    pub fn update_active_counts(&mut self, active_uploads: u32, active_downloads: u32) {
        self.session.active_uploads = active_uploads;
        self.session.active_downloads = active_downloads;
    }

    /// Update current bandwidth (called periodically with bytes transferred since last call)
    pub fn update_bandwidth(&mut self, upload_bytes: u64, download_bytes: u64) {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;

        self.accumulated_upload_bytes += upload_bytes;
        self.accumulated_download_bytes += download_bytes;

        // Calculate speed every second
        if self.last_speed_calc_time == 0 {
            self.last_speed_calc_time = now;
            return;
        }

        let elapsed_ms = now - self.last_speed_calc_time;
        if elapsed_ms >= 1000 {
            let elapsed_sec = elapsed_ms as f64 / 1000.0;

            self.session.current_upload_speed =
                self.accumulated_upload_bytes as f64 / elapsed_sec;
            self.session.current_download_speed =
                self.accumulated_download_bytes as f64 / elapsed_sec;

            // Add bandwidth data point
            let data_point = BandwidthDataPoint {
                timestamp: now,
                upload_speed: self.session.current_upload_speed,
                download_speed: self.session.current_download_speed,
                total_speed: self.session.current_upload_speed
                    + self.session.current_download_speed,
            };
            self.session.bandwidth_history.push(data_point);

            // Keep only last 60 seconds
            while self.session.bandwidth_history.len() > self.max_bandwidth_points {
                self.session.bandwidth_history.remove(0);
            }

            // Update peak speeds in session
            if self.session.current_upload_speed > self.session.aggregate.peak_upload_speed {
                self.session.aggregate.peak_upload_speed = self.session.current_upload_speed;
            }
            if self.session.current_download_speed > self.session.aggregate.peak_download_speed {
                self.session.aggregate.peak_download_speed = self.session.current_download_speed;
            }

            // Reset accumulators
            self.accumulated_upload_bytes = 0;
            self.accumulated_download_bytes = 0;
            self.last_speed_calc_time = now;
        }

        // Update session duration
        self.session.session_duration_ms = now - self.session.session_started_at;
    }

    /// Get current statistics state
    pub fn get_state(&self) -> TransferStatisticsState {
        TransferStatisticsState {
            session: self.session.clone(),
            persisted: self.persisted.clone(),
        }
    }

    /// Get statistics for a specific period
    pub fn get_statistics_for_period(&self, period: StatisticsPeriod) -> AggregateStatistics {
        match period {
            StatisticsPeriod::Session => self.session.aggregate.clone(),
            StatisticsPeriod::Today => self.persisted.today.clone(),
            StatisticsPeriod::Week => self.persisted.week.clone(),
            StatisticsPeriod::Month => self.persisted.month.clone(),
            StatisticsPeriod::All => self.persisted.all_time.clone(),
        }
    }

    /// Query transfer history
    pub fn query_history(&self, input: QueryTransferHistoryInput) -> TransferHistoryResponse {
        let filtered: Vec<TransferRecord> = self
            .history
            .iter()
            .filter(|record| {
                // Time filters
                if let Some(start) = input.start_time {
                    if record.completed_at < start {
                        return false;
                    }
                }
                if let Some(end) = input.end_time {
                    if record.completed_at > end {
                        return false;
                    }
                }

                // Transfer type filter
                if let Some(transfer_type) = input.transfer_type {
                    if record.transfer_type != transfer_type {
                        return false;
                    }
                }

                // Success filter
                if let Some(successful_only) = input.successful_only {
                    if successful_only && !record.successful {
                        return false;
                    }
                }

                // Connection ID filter
                if let Some(ref connection_id) = input.connection_id {
                    if &record.connection_id != connection_id {
                        return false;
                    }
                }

                // Bucket name filter
                if let Some(ref bucket_name) = input.bucket_name {
                    if &record.bucket_name != bucket_name {
                        return false;
                    }
                }

                true
            })
            .cloned()
            .collect();

        let total_count = filtered.len();
        let offset = input.offset.unwrap_or(0);
        let limit = input.limit.unwrap_or(50);

        // Apply pagination
        let records: Vec<TransferRecord> = filtered.into_iter().skip(offset).take(limit).collect();

        let has_more = offset + records.len() < total_count;

        TransferHistoryResponse {
            records,
            total_count,
            has_more,
        }
    }

    /// Reset session statistics
    pub fn reset_session(&mut self) {
        self.session = SessionStatistics::default();
        self.accumulated_upload_bytes = 0;
        self.accumulated_download_bytes = 0;
        self.last_speed_calc_time = 0;
    }

    /// Clear statistics for a period
    pub fn clear_statistics(&mut self, period: StatisticsPeriod) {
        match period {
            StatisticsPeriod::Session => self.reset_session(),
            StatisticsPeriod::Today => self.persisted.today = AggregateStatistics::default(),
            StatisticsPeriod::Week => self.persisted.week = AggregateStatistics::default(),
            StatisticsPeriod::Month => self.persisted.month = AggregateStatistics::default(),
            StatisticsPeriod::All => {
                self.persisted = PersistedStatistics::default();
                self.history.clear();
            }
        }
    }

    /// Export statistics
    pub fn export_statistics(&self, include_history: bool) -> StatisticsExport {
        StatisticsExport {
            version: "1.0.0".to_string(),
            exported_at: chrono::Utc::now().to_rfc3339(),
            statistics: self.persisted.clone(),
            recent_history: if include_history {
                Some(self.history.iter().cloned().collect())
            } else {
                None
            },
        }
    }
}
