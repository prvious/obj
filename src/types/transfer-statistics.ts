/**
 * Transfer Statistics Types
 *
 * TypeScript interfaces for tracking and displaying aggregate transfer statistics
 * including total uploaded/downloaded bytes, average speed, success rate, and session totals.
 */

import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

/**
 * Transfer type for statistics
 */
export type StatisticsTransferType = 'upload' | 'download';

/**
 * Time period for statistics aggregation
 */
export type StatisticsPeriod = 'session' | 'today' | 'week' | 'month' | 'all';

/**
 * Individual transfer record for statistics
 */
export interface TransferRecord {
    /** Unique identifier */
    id: string;
    /** Type of transfer */
    transferType: StatisticsTransferType;
    /** Total bytes transferred */
    bytesTransferred: number;
    /** Total bytes of the transfer */
    totalBytes: number;
    /** Duration in milliseconds */
    durationMs: number;
    /** Average speed in bytes/sec */
    averageSpeed: number;
    /** Peak speed in bytes/sec */
    peakSpeed: number;
    /** Whether transfer completed successfully */
    successful: boolean;
    /** Connection ID */
    connectionId: string;
    /** Bucket name */
    bucketName: string;
    /** Object key */
    objectKey: string;
    /** Start timestamp (Unix ms) */
    startedAt: number;
    /** End timestamp (Unix ms) */
    completedAt: number;
    /** Error message if failed */
    errorMessage?: string;
}

/**
 * Aggregate statistics for a period
 */
export interface AggregateStatistics {
    /** Total number of uploads */
    totalUploads: number;
    /** Total number of downloads */
    totalDownloads: number;
    /** Total bytes uploaded */
    totalBytesUploaded: number;
    /** Total bytes downloaded */
    totalBytesDownloaded: number;
    /** Successful transfers count */
    successfulTransfers: number;
    /** Failed transfers count */
    failedTransfers: number;
    /** Success rate (0-100) */
    successRate: number;
    /** Average upload speed (bytes/sec) */
    averageUploadSpeed: number;
    /** Average download speed (bytes/sec) */
    averageDownloadSpeed: number;
    /** Peak upload speed (bytes/sec) */
    peakUploadSpeed: number;
    /** Peak download speed (bytes/sec) */
    peakDownloadSpeed: number;
    /** Total transfer time (ms) */
    totalTransferTimeMs: number;
    /** Average transfer time (ms) */
    averageTransferTimeMs: number;
    /** Period start timestamp */
    periodStart: number;
    /** Period end timestamp */
    periodEnd: number;
}

/**
 * Real-time bandwidth data point for graphs
 */
export interface BandwidthDataPoint {
    /** Timestamp (Unix ms) */
    timestamp: number;
    /** Upload speed (bytes/sec) */
    uploadSpeed: number;
    /** Download speed (bytes/sec) */
    downloadSpeed: number;
    /** Combined speed (bytes/sec) */
    totalSpeed: number;
}

/**
 * Session statistics (in-memory, resets on app restart)
 */
export interface SessionStatistics {
    /** Session start time */
    sessionStartedAt: number;
    /** Current session duration (ms) */
    sessionDurationMs: number;
    /** Session aggregate stats */
    aggregate: AggregateStatistics;
    /** Recent bandwidth data points (last 60 seconds) */
    bandwidthHistory: BandwidthDataPoint[];
    /** Current upload speed */
    currentUploadSpeed: number;
    /** Current download speed */
    currentDownloadSpeed: number;
    /** Active uploads count */
    activeUploads: number;
    /** Active downloads count */
    activeDownloads: number;
}

/**
 * Persisted statistics summary
 */
export interface PersistedStatistics {
    /** All-time aggregate stats */
    allTime: AggregateStatistics;
    /** Today's aggregate stats */
    today: AggregateStatistics;
    /** This week's aggregate stats */
    week: AggregateStatistics;
    /** This month's aggregate stats */
    month: AggregateStatistics;
    /** Last updated timestamp */
    lastUpdated: number;
}

/**
 * Transfer statistics state emitted via events
 */
export interface TransferStatisticsState {
    /** Session statistics (in-memory) */
    session: SessionStatistics;
    /** Persisted statistics */
    persisted: PersistedStatistics;
}

/**
 * Input for querying transfer history
 */
export interface QueryTransferHistoryInput {
    /** Start timestamp filter */
    startTime?: number;
    /** End timestamp filter */
    endTime?: number;
    /** Transfer type filter */
    transferType?: StatisticsTransferType;
    /** Success filter */
    successfulOnly?: boolean;
    /** Connection ID filter */
    connectionId?: string;
    /** Bucket name filter */
    bucketName?: string;
    /** Limit results */
    limit?: number;
    /** Offset for pagination */
    offset?: number;
}

/**
 * Response from transfer history query
 */
export interface TransferHistoryResponse {
    /** Transfer records */
    records: TransferRecord[];
    /** Total count (without pagination) */
    totalCount: number;
    /** Has more records */
    hasMore: boolean;
}

/**
 * Statistics export format
 */
export interface StatisticsExport {
    /** Export version */
    version: string;
    /** Export timestamp */
    exportedAt: string;
    /** Aggregate statistics */
    statistics: PersistedStatistics;
    /** Recent transfer history (optional) */
    recentHistory?: TransferRecord[];
}

// ============================================================================
// Default Values
// ============================================================================

/**
 * Default aggregate statistics
 */
export const DEFAULT_AGGREGATE_STATISTICS: AggregateStatistics = {
    totalUploads: 0,
    totalDownloads: 0,
    totalBytesUploaded: 0,
    totalBytesDownloaded: 0,
    successfulTransfers: 0,
    failedTransfers: 0,
    successRate: 0,
    averageUploadSpeed: 0,
    averageDownloadSpeed: 0,
    peakUploadSpeed: 0,
    peakDownloadSpeed: 0,
    totalTransferTimeMs: 0,
    averageTransferTimeMs: 0,
    periodStart: Date.now(),
    periodEnd: Date.now(),
};

/**
 * Default session statistics
 */
export const DEFAULT_SESSION_STATISTICS: SessionStatistics = {
    sessionStartedAt: Date.now(),
    sessionDurationMs: 0,
    aggregate: { ...DEFAULT_AGGREGATE_STATISTICS },
    bandwidthHistory: [],
    currentUploadSpeed: 0,
    currentDownloadSpeed: 0,
    activeUploads: 0,
    activeDownloads: 0,
};

/**
 * Default persisted statistics
 */
export const DEFAULT_PERSISTED_STATISTICS: PersistedStatistics = {
    allTime: { ...DEFAULT_AGGREGATE_STATISTICS },
    today: { ...DEFAULT_AGGREGATE_STATISTICS },
    week: { ...DEFAULT_AGGREGATE_STATISTICS },
    month: { ...DEFAULT_AGGREGATE_STATISTICS },
    lastUpdated: Date.now(),
};

// ============================================================================
// Tauri Commands
// ============================================================================

/**
 * Get current transfer statistics state
 */
export async function getTransferStatistics(): Promise<TransferStatisticsState> {
    return invoke<TransferStatisticsState>('get_transfer_statistics');
}

/**
 * Get aggregate statistics for a specific period
 */
export async function getStatisticsForPeriod(period: StatisticsPeriod): Promise<AggregateStatistics> {
    return invoke<AggregateStatistics>('get_statistics_for_period', { period });
}

/**
 * Query transfer history
 */
export async function queryTransferHistory(input: QueryTransferHistoryInput): Promise<TransferHistoryResponse> {
    return invoke<TransferHistoryResponse>('query_transfer_history', { input });
}

/**
 * Clear statistics for a period
 */
export async function clearStatistics(period: StatisticsPeriod): Promise<void> {
    return invoke<void>('clear_statistics', { period });
}

/**
 * Export statistics to file
 */
export async function exportStatistics(includeHistory: boolean): Promise<StatisticsExport> {
    return invoke<StatisticsExport>('export_statistics', { includeHistory });
}

/**
 * Reset session statistics
 */
export async function resetSessionStatistics(): Promise<void> {
    return invoke<void>('reset_session_statistics');
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Listen for transfer statistics updates
 */
export async function onTransferStatisticsUpdate(callback: (state: TransferStatisticsState) => void): Promise<UnlistenFn> {
    return listen<TransferStatisticsState>('transfer-statistics-update', (event) => {
        callback(event.payload);
    });
}

/**
 * Listen for bandwidth data point updates (real-time)
 */
export async function onBandwidthUpdate(callback: (dataPoint: BandwidthDataPoint) => void): Promise<UnlistenFn> {
    return listen<BandwidthDataPoint>('bandwidth-update', (event) => {
        callback(event.payload);
    });
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Format bytes to human-readable size
 */
export function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * Format speed to human-readable string
 */
export function formatSpeed(bytesPerSecond: number): string {
    if (bytesPerSecond === 0) return '0 B/s';
    const k = 1024;
    const sizes = ['B/s', 'KB/s', 'MB/s', 'GB/s'];
    const i = Math.floor(Math.log(bytesPerSecond) / Math.log(k));
    return `${parseFloat((bytesPerSecond / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * Format duration to human-readable string
 */
export function formatDuration(ms: number): string {
    if (ms < 1000) return `${ms}ms`;
    const seconds = Math.floor(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    if (minutes < 60) return `${minutes}m ${remainingSeconds}s`;
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours}h ${remainingMinutes}m`;
}

/**
 * Format percentage
 */
export function formatPercentage(value: number): string {
    return `${value.toFixed(1)}%`;
}

/**
 * Get period display name
 */
export function getPeriodDisplayName(period: StatisticsPeriod): string {
    switch (period) {
        case 'session':
            return 'This Session';
        case 'today':
            return 'Today';
        case 'week':
            return 'This Week';
        case 'month':
            return 'This Month';
        case 'all':
            return 'All Time';
        default:
            return period;
    }
}

/**
 * Calculate success rate from stats
 */
export function calculateSuccessRate(successful: number, failed: number): number {
    const total = successful + failed;
    if (total === 0) return 0;
    return (successful / total) * 100;
}
