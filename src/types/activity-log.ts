/**
 * Activity Log Types
 *
 * TypeScript interfaces for the activity log feature, matching
 * the Rust backend models.
 */

/**
 * Types of operations that can be logged
 */
export type ActivityOperationType =
    | 'upload'
    | 'download'
    | 'delete'
    | 'copy'
    | 'createFolder'
    | 'createBucket'
    | 'deleteBucket'
    | 'updateMetadata'
    | 'connectionCreated'
    | 'connectionDeleted'
    | 'generatePresignedUrl';

/**
 * Status of an activity log entry
 */
export type ActivityStatus = 'success' | 'failed' | 'cancelled' | 'inProgress';

/**
 * A single activity log entry
 */
export interface ActivityLogEntry {
    /** Unique identifier for this log entry */
    id: string;
    /** Type of operation performed */
    operationType: ActivityOperationType;
    /** Current status of the operation */
    status: ActivityStatus;
    /** Timestamp when the operation started (ISO 8601) */
    timestamp: string;
    /** Timestamp when the operation completed (ISO 8601), if applicable */
    completedAt?: string;
    /** Duration of the operation in milliseconds */
    durationMs?: number;
    /** Connection ID associated with this operation */
    connectionId?: string;
    /** Connection name for display purposes */
    connectionName?: string;
    /** Bucket name, if applicable */
    bucketName?: string;
    /** Object key/path, if applicable */
    objectKey?: string;
    /** File name (extracted from object key) */
    fileName?: string;
    /** Size of the object in bytes, if applicable */
    sizeBytes?: number;
    /** Human-readable size string */
    formattedSize?: string;
    /** Source path for copy operations */
    sourcePath?: string;
    /** Destination path for copy/download operations */
    destinationPath?: string;
    /** Error message if the operation failed */
    errorMessage?: string;
    /** Error code if the operation failed */
    errorCode?: string;
    /** Additional metadata/details about the operation */
    details?: Record<string, string>;
}

/**
 * Input for querying activity logs
 */
export interface ActivityLogQuery {
    /** Filter by operation types (empty = all types) */
    operationTypes?: ActivityOperationType[];
    /** Filter by status (empty = all statuses) */
    statuses?: ActivityStatus[];
    /** Filter by connection ID */
    connectionId?: string;
    /** Filter by bucket name */
    bucketName?: string;
    /** Start date filter (ISO 8601) */
    startDate?: string;
    /** End date filter (ISO 8601) */
    endDate?: string;
    /** Search term for file names/object keys */
    searchTerm?: string;
    /** Maximum number of entries to return */
    limit?: number;
    /** Offset for pagination */
    offset?: number;
}

/**
 * Response from querying activity logs
 */
export interface ActivityLogResponse {
    /** Log entries matching the query */
    entries: ActivityLogEntry[];
    /** Total count of entries matching the query (before pagination) */
    totalCount: number;
    /** Whether there are more entries available */
    hasMore: boolean;
}

/**
 * Settings for log retention and rotation
 */
export interface ActivityLogSettings {
    /** Maximum number of log entries to keep in memory */
    maxEntries: number;
    /** Maximum age of log entries in days (0 = unlimited) */
    maxAgeDays: number;
    /** Whether to persist logs to disk */
    persistToDisk: boolean;
    /** Maximum size of persisted log file in MB */
    maxFileSizeMb: number;
    /** Number of log file backups to keep */
    maxBackupFiles: number;
}

/**
 * Summary statistics for activity logs
 */
export interface ActivityLogStats {
    /** Total number of entries */
    totalEntries: number;
    /** Count by operation type */
    byOperationType: Record<string, number>;
    /** Count by status */
    byStatus: Record<string, number>;
    /** Total bytes transferred (uploads + downloads) */
    totalBytesTransferred: number;
    /** Formatted total bytes transferred */
    formattedTotalTransferred: string;
    /** Count of successful operations */
    successCount: number;
    /** Count of failed operations */
    failedCount: number;
}

/**
 * Default settings for activity log
 */
export const DEFAULT_ACTIVITY_LOG_SETTINGS: ActivityLogSettings = {
    maxEntries: 10000,
    maxAgeDays: 30,
    persistToDisk: true,
    maxFileSizeMb: 10,
    maxBackupFiles: 5,
};

/**
 * Get a human-readable label for an operation type
 */
export function getOperationTypeLabel(type: ActivityOperationType): string {
    const labels: Record<ActivityOperationType, string> = {
        upload: 'Upload',
        download: 'Download',
        delete: 'Delete',
        copy: 'Copy',
        createFolder: 'Create Folder',
        createBucket: 'Create Bucket',
        deleteBucket: 'Delete Bucket',
        updateMetadata: 'Update Metadata',
        connectionCreated: 'Connection Created',
        connectionDeleted: 'Connection Deleted',
        generatePresignedUrl: 'Generate Presigned URL',
    };
    return labels[type] || type;
}

/**
 * Get a human-readable label for a status
 */
export function getStatusLabel(status: ActivityStatus): string {
    const labels: Record<ActivityStatus, string> = {
        success: 'Success',
        failed: 'Failed',
        cancelled: 'Cancelled',
        inProgress: 'In Progress',
    };
    return labels[status] || status;
}

/**
 * Get a color class for a status
 */
export function getStatusColor(status: ActivityStatus): string {
    const colors: Record<ActivityStatus, string> = {
        success: 'text-green-600 dark:text-green-400',
        failed: 'text-red-600 dark:text-red-400',
        cancelled: 'text-gray-500 dark:text-gray-400',
        inProgress: 'text-blue-600 dark:text-blue-400',
    };
    return colors[status] || 'text-muted-foreground';
}

/**
 * Get a background color class for a status
 */
export function getStatusBgColor(status: ActivityStatus): string {
    const colors: Record<ActivityStatus, string> = {
        success: 'bg-green-100 dark:bg-green-900/30',
        failed: 'bg-red-100 dark:bg-red-900/30',
        cancelled: 'bg-gray-100 dark:bg-gray-800/50',
        inProgress: 'bg-blue-100 dark:bg-blue-900/30',
    };
    return colors[status] || 'bg-muted';
}

/**
 * Get an icon name for an operation type
 */
export function getOperationTypeIcon(type: ActivityOperationType): string {
    const icons: Record<ActivityOperationType, string> = {
        upload: 'upload',
        download: 'download',
        delete: 'trash',
        copy: 'copy',
        createFolder: 'folder-plus',
        createBucket: 'database',
        deleteBucket: 'database-x',
        updateMetadata: 'file-cog',
        connectionCreated: 'plug',
        connectionDeleted: 'unplug',
        generatePresignedUrl: 'link',
    };
    return icons[type] || 'activity';
}

/**
 * Format duration in milliseconds to human-readable string
 */
export function formatDuration(durationMs: number | undefined): string {
    if (durationMs === undefined || durationMs === null) {
        return '-';
    }

    if (durationMs < 1000) {
        return `${durationMs}ms`;
    }

    const seconds = Math.floor(durationMs / 1000);
    if (seconds < 60) {
        return `${seconds}s`;
    }

    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    if (minutes < 60) {
        return remainingSeconds > 0 ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`;
    }

    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}

/**
 * Format a timestamp to a relative time string
 */
export function formatRelativeTime(timestamp: string): string {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffSeconds = Math.floor(diffMs / 1000);
    const diffMinutes = Math.floor(diffSeconds / 60);
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSeconds < 60) {
        return 'Just now';
    }
    if (diffMinutes < 60) {
        return `${diffMinutes}m ago`;
    }
    if (diffHours < 24) {
        return `${diffHours}h ago`;
    }
    if (diffDays < 7) {
        return `${diffDays}d ago`;
    }

    return date.toLocaleDateString();
}

/**
 * Filter type for the activity log UI
 */
export type ActivityLogFilter = 'all' | 'success' | 'failed' | 'inProgress';

/**
 * Get filter display text
 */
export function getFilterText(filter: ActivityLogFilter): string {
    switch (filter) {
        case 'all':
            return 'All';
        case 'success':
            return 'Successful';
        case 'failed':
            return 'Failed';
        case 'inProgress':
            return 'In Progress';
        default:
            return 'All';
    }
}

/**
 * Map UI filter to API statuses
 */
export function filterToStatuses(filter: ActivityLogFilter): ActivityStatus[] {
    switch (filter) {
        case 'success':
            return ['success'];
        case 'failed':
            return ['failed', 'cancelled'];
        case 'inProgress':
            return ['inProgress'];
        case 'all':
        default:
            return [];
    }
}

/**
 * All available operation types for filtering
 */
export const ALL_OPERATION_TYPES: ActivityOperationType[] = [
    'upload',
    'download',
    'delete',
    'copy',
    'createFolder',
    'createBucket',
    'deleteBucket',
    'updateMetadata',
    'connectionCreated',
    'connectionDeleted',
    'generatePresignedUrl',
];

/**
 * Common operation types for quick filtering
 */
export const COMMON_OPERATION_TYPES: ActivityOperationType[] = ['upload', 'download', 'delete', 'copy'];
