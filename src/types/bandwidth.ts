/**
 * Bandwidth Throttling Types
 *
 * TypeScript types for the bandwidth throttling feature.
 * These types mirror the Rust structs in src-tauri/src/s3/throttle.rs
 */

/**
 * Time range for scheduled throttling
 */
export interface TimeRange {
    /** Start hour (0-23) */
    startHour: number;
    /** Start minute (0-59) */
    startMinute: number;
    /** End hour (0-23) */
    endHour: number;
    /** End minute (0-59) */
    endMinute: number;
}

/**
 * Days of the week for scheduled throttling
 */
export interface ScheduleDays {
    monday: boolean;
    tuesday: boolean;
    wednesday: boolean;
    thursday: boolean;
    friday: boolean;
    saturday: boolean;
    sunday: boolean;
}

/**
 * Throttle schedule configuration
 */
export interface ThrottleSchedule {
    /** Whether scheduled throttling is enabled */
    enabled: boolean;
    /** Time range when throttling is active */
    timeRange: TimeRange;
    /** Days when throttling is active */
    days: ScheduleDays;
    /** Upload limit during scheduled hours (bytes/sec, 0 = unlimited) */
    uploadLimit: number;
    /** Download limit during scheduled hours (bytes/sec, 0 = unlimited) */
    downloadLimit: number;
}

/**
 * Global bandwidth throttling settings
 */
export interface BandwidthSettings {
    /** Whether bandwidth throttling is enabled */
    enabled: boolean;
    /** Global upload limit (bytes/sec, 0 = unlimited) */
    uploadLimit: number;
    /** Global download limit (bytes/sec, 0 = unlimited) */
    downloadLimit: number;
    /** Allow brief bursts above the limit */
    burstEnabled: boolean;
    /** Burst multiplier (e.g., 1.5 = allow 50% more in short bursts) */
    burstMultiplier: number;
    /** Scheduled throttling configuration */
    schedule: ThrottleSchedule;
}

/**
 * Response from bandwidth settings operations
 */
export interface BandwidthSettingsResponse {
    settings: BandwidthSettings;
}

/**
 * Effective bandwidth limits (considering schedule)
 */
export interface EffectiveLimitsResponse {
    /** Effective upload limit (bytes/sec, 0 = unlimited) */
    uploadLimit: number;
    /** Effective download limit (bytes/sec, 0 = unlimited) */
    downloadLimit: number;
    /** Whether throttling is currently active */
    isThrottlingActive: boolean;
    /** Whether scheduled throttling is currently in effect */
    isScheduleActive: boolean;
    /** Human-readable upload limit */
    uploadLimitDisplay: string;
    /** Human-readable download limit */
    downloadLimitDisplay: string;
}

/**
 * Default bandwidth settings
 */
export const DEFAULT_BANDWIDTH_SETTINGS: BandwidthSettings = {
    enabled: false,
    uploadLimit: 0,
    downloadLimit: 0,
    burstEnabled: true,
    burstMultiplier: 1.5,
    schedule: {
        enabled: false,
        timeRange: {
            startHour: 9,
            startMinute: 0,
            endHour: 17,
            endMinute: 0,
        },
        days: {
            monday: true,
            tuesday: true,
            wednesday: true,
            thursday: true,
            friday: true,
            saturday: false,
            sunday: false,
        },
        uploadLimit: 5 * 1024 * 1024, // 5 MB/s
        downloadLimit: 5 * 1024 * 1024,
    },
};

/**
 * Common preset bandwidth limits
 */
export const BANDWIDTH_PRESETS = {
    unlimited: 0,
    '1mbps': 125 * 1024, // ~1 Mbps
    '5mbps': 625 * 1024, // ~5 Mbps
    '10mbps': 1.25 * 1024 * 1024, // ~10 Mbps
    '50mbps': 6.25 * 1024 * 1024, // ~50 Mbps
    '100mbps': 12.5 * 1024 * 1024, // ~100 Mbps
} as const;

/**
 * Format bytes per second to human-readable string
 */
export function formatBandwidth(bytesPerSecond: number): string {
    if (bytesPerSecond === 0) {
        return 'Unlimited';
    }

    const KB = 1024;
    const MB = KB * 1024;
    const GB = MB * 1024;

    if (bytesPerSecond < KB) {
        return `${bytesPerSecond} B/s`;
    } else if (bytesPerSecond < MB) {
        return `${(bytesPerSecond / KB).toFixed(1)} KB/s`;
    } else if (bytesPerSecond < GB) {
        return `${(bytesPerSecond / MB).toFixed(1)} MB/s`;
    } else {
        return `${(bytesPerSecond / GB).toFixed(2)} GB/s`;
    }
}

/**
 * Format bytes per second to Mbps (for display)
 */
export function formatMbps(bytesPerSecond: number): string {
    if (bytesPerSecond === 0) {
        return 'Unlimited';
    }
    // 1 Mbps = 125,000 bytes/sec
    const mbps = bytesPerSecond / 125000;
    return `${mbps.toFixed(1)} Mbps`;
}

/**
 * Parse human-readable bandwidth string to bytes per second
 */
export function parseBandwidth(value: string): number {
    const cleaned = value.trim().toLowerCase();
    if (cleaned === 'unlimited' || cleaned === '0') {
        return 0;
    }

    const KB = 1024;
    const MB = KB * 1024;
    const GB = MB * 1024;

    // Try parsing as number with unit suffix
    const match = cleaned.match(/^([\d.]+)\s*(b|kb|mb|gb)?(\/s)?$/i);
    if (match) {
        const num = parseFloat(match[1]);
        const unit = (match[2] || 'b').toLowerCase();

        switch (unit) {
            case 'b':
                return Math.floor(num);
            case 'kb':
                return Math.floor(num * KB);
            case 'mb':
                return Math.floor(num * MB);
            case 'gb':
                return Math.floor(num * GB);
            default:
                return Math.floor(num);
        }
    }

    // Try parsing as plain number
    const num = parseFloat(cleaned);
    if (!isNaN(num)) {
        return Math.floor(num);
    }

    return 0;
}
