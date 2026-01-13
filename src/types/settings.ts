/**
 * Application Settings Types
 *
 * Comprehensive settings for the Obj S3 Manager application.
 */

import type { Theme } from '@/lib/theme-provider';

/**
 * Appearance settings for the application
 */
export interface AppearanceSettings {
    /** Theme preference: light, dark, or system */
    theme: Theme;
    /** Show file sizes in human-readable format (KB, MB, GB) */
    humanReadableSizes: boolean;
    /** Date format for displaying timestamps */
    dateFormat: 'relative' | 'absolute' | 'iso';
    /** Compact mode for denser UI */
    compactMode: boolean;
}

/**
 * Transfer settings for uploads and downloads
 */
export interface TransferSettings {
    /** Maximum concurrent uploads */
    maxConcurrentUploads: number;
    /** Maximum concurrent downloads */
    maxConcurrentDownloads: number;
    /** Default part size for multipart uploads (in MB) */
    multipartThresholdMb: number;
    /** Auto-retry failed transfers */
    autoRetryFailedTransfers: boolean;
    /** Number of retry attempts for failed transfers */
    retryAttempts: number;
    /** Preserve file timestamps on download */
    preserveTimestamps: boolean;
    /** Overwrite existing files without confirmation */
    overwriteWithoutConfirm: boolean;
    /** Whether bandwidth throttling is enabled */
    bandwidthThrottlingEnabled: boolean;
    /** Upload speed limit in bytes/sec (0 = unlimited) */
    uploadSpeedLimit: number;
    /** Download speed limit in bytes/sec (0 = unlimited) */
    downloadSpeedLimit: number;
}

/**
 * Security settings for the application
 */
export interface SecuritySettings {
    /** Auto-lock vault after inactivity (minutes, 0 = never) */
    autoLockMinutes: number;
    /** Clear clipboard after copying sensitive data (seconds, 0 = never) */
    clearClipboardSeconds: number;
    /** Require confirmation before deleting objects */
    confirmBeforeDelete: boolean;
    /** Mask access keys in UI */
    maskAccessKeys: boolean;
}

/**
 * Advanced settings for power users
 */
export interface AdvancedSettings {
    /** Enable debug logging */
    debugLogging: boolean;
    /** Custom user agent for S3 requests */
    customUserAgent: string;
    /** Request timeout in seconds */
    requestTimeoutSeconds: number;
    /** Enable request/response logging */
    verboseNetworkLogging: boolean;
    /** Default region for new connections */
    defaultRegion: string;
    /** Show hidden files (files starting with .) */
    showHiddenFiles: boolean;
}

/**
 * Complete application settings
 */
export interface AppSettings {
    appearance: AppearanceSettings;
    transfers: TransferSettings;
    security: SecuritySettings;
    advanced: AdvancedSettings;
}

/**
 * Settings metadata for export/import
 */
export interface SettingsExport {
    version: string;
    exportedAt: string;
    settings: AppSettings;
}

/**
 * Default appearance settings
 */
export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
    theme: 'system',
    humanReadableSizes: true,
    dateFormat: 'relative',
    compactMode: false,
};

/**
 * Default transfer settings
 */
export const DEFAULT_TRANSFER_SETTINGS: TransferSettings = {
    maxConcurrentUploads: 3,
    maxConcurrentDownloads: 3,
    multipartThresholdMb: 100,
    autoRetryFailedTransfers: true,
    retryAttempts: 3,
    preserveTimestamps: true,
    overwriteWithoutConfirm: false,
    bandwidthThrottlingEnabled: false,
    uploadSpeedLimit: 0, // Unlimited
    downloadSpeedLimit: 0, // Unlimited
};

/**
 * Default security settings
 */
export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
    autoLockMinutes: 30,
    clearClipboardSeconds: 30,
    confirmBeforeDelete: true,
    maskAccessKeys: true,
};

/**
 * Default advanced settings
 */
export const DEFAULT_ADVANCED_SETTINGS: AdvancedSettings = {
    debugLogging: false,
    customUserAgent: '',
    requestTimeoutSeconds: 30,
    verboseNetworkLogging: false,
    defaultRegion: 'us-east-1',
    showHiddenFiles: false,
};

/**
 * Default application settings
 */
export const DEFAULT_SETTINGS: AppSettings = {
    appearance: DEFAULT_APPEARANCE_SETTINGS,
    transfers: DEFAULT_TRANSFER_SETTINGS,
    security: DEFAULT_SECURITY_SETTINGS,
    advanced: DEFAULT_ADVANCED_SETTINGS,
};

/**
 * Settings version for migration purposes
 */
export const SETTINGS_VERSION = '1.0.0';
