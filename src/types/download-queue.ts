/**
 * Download Queue Types
 * TypeScript interfaces for the download queue management system
 */

import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';

/**
 * Download item status
 */
export type DownloadStatus = 'queued' | 'downloading' | 'paused' | 'completed' | 'cancelled' | 'failed' | 'retrying';

/**
 * Download priority levels
 */
export type DownloadPriority = 'low' | 'normal' | 'high';

/**
 * A single download item in the queue
 */
export interface DownloadQueueItem {
    /** Unique identifier for this download */
    id: string;
    /** Connection ID to use */
    connectionId: string;
    /** Bucket name */
    bucketName: string;
    /** Object key to download */
    objectKey: string;
    /** File name (extracted from object key) */
    fileName: string;
    /** Download directory */
    downloadPath: string;
    /** Full save path */
    savePath: string;
    /** Current status */
    status: DownloadStatus;
    /** Download priority */
    priority: DownloadPriority;
    /** Total bytes to download */
    totalBytes: number;
    /** Bytes downloaded so far */
    downloadedBytes: number;
    /** Download percentage (0-100) */
    percentage: number;
    /** Human-readable transfer speed */
    speed: string;
    /** Human-readable ETA */
    eta: string;
    /** Number of retry attempts made */
    retryCount: number;
    /** Maximum retry attempts */
    maxRetries: number;
    /** Error message if failed */
    errorMessage?: string;
    /** Timestamp when added to queue (Unix timestamp ms) */
    addedAt: number;
    /** Timestamp when download started */
    startedAt?: number;
    /** Timestamp when download completed */
    completedAt?: number;
    /** Bytes downloaded before pause (for resume support) */
    bytesBeforePause: number;
}

/**
 * Input for adding items to the download queue
 */
export interface AddToQueueInput {
    /** Connection ID to use */
    connectionId: string;
    /** Bucket name */
    bucketName: string;
    /** Object keys to add to queue */
    objectKeys: string[];
    /** Optional custom download directory */
    downloadPath?: string;
    /** Priority for these downloads */
    priority?: DownloadPriority;
}

/**
 * Response from adding items to queue
 */
export interface AddToQueueResponse {
    /** IDs of the newly queued downloads */
    downloadIds: string[];
    /** Number of items added */
    addedCount: number;
}

/**
 * Input for queue operations on a single download
 */
export interface QueueItemInput {
    /** The download ID to operate on */
    downloadId: string;
}

/**
 * Input for changing download priority
 */
export interface SetPriorityInput {
    /** The download ID */
    downloadId: string;
    /** New priority */
    priority: DownloadPriority;
}

/**
 * Download queue settings
 */
export interface QueueSettings {
    /** Maximum concurrent downloads */
    maxConcurrent: number;
    /** Maximum retry attempts for failed downloads */
    maxRetries: number;
    /** Delay between retries (in milliseconds) */
    retryDelayMs: number;
    /** Whether to auto-start downloads when added */
    autoStart: boolean;
}

/**
 * Queue state update emitted as events
 */
export interface QueueStateUpdate {
    /** All items in the queue */
    items: DownloadQueueItem[];
    /** Current queue settings */
    settings: QueueSettings;
    /** Number of active downloads */
    activeCount: number;
    /** Number of queued downloads */
    queuedCount: number;
    /** Number of completed downloads */
    completedCount: number;
    /** Number of failed downloads */
    failedCount: number;
    /** Total bytes across all downloads */
    totalBytes: number;
    /** Total bytes downloaded */
    totalDownloadedBytes: number;
    /** Overall percentage */
    overallPercentage: number;
}

// ============================================================================
// Download Queue API Functions
// ============================================================================

/**
 * Add objects to the download queue
 */
export async function addToDownloadQueue(input: AddToQueueInput): Promise<AddToQueueResponse> {
    return await invoke<AddToQueueResponse>('add_to_download_queue', { input });
}

/**
 * Get current queue state
 */
export async function getDownloadQueueState(): Promise<QueueStateUpdate> {
    return await invoke<QueueStateUpdate>('get_download_queue_state');
}

/**
 * Pause a specific download
 */
export async function pauseQueueDownload(downloadId: string): Promise<void> {
    return await invoke<void>('pause_queue_download', {
        input: { downloadId },
    });
}

/**
 * Resume a paused download
 */
export async function resumeQueueDownload(downloadId: string): Promise<void> {
    return await invoke<void>('resume_queue_download', {
        input: { downloadId },
    });
}

/**
 * Cancel a specific download
 */
export async function cancelQueueDownload(downloadId: string): Promise<void> {
    return await invoke<void>('cancel_queue_download', {
        input: { downloadId },
    });
}

/**
 * Retry a failed download
 */
export async function retryQueueDownload(downloadId: string): Promise<void> {
    return await invoke<void>('retry_queue_download', {
        input: { downloadId },
    });
}

/**
 * Remove a download from the queue
 */
export async function removeQueueDownload(downloadId: string): Promise<void> {
    return await invoke<void>('remove_queue_download', {
        input: { downloadId },
    });
}

/**
 * Set download priority
 */
export async function setQueueDownloadPriority(downloadId: string, priority: DownloadPriority): Promise<void> {
    return await invoke<void>('set_queue_download_priority', {
        input: { downloadId, priority },
    });
}

/**
 * Pause all downloads
 */
export async function pauseAllDownloads(): Promise<void> {
    return await invoke<void>('pause_all_downloads');
}

/**
 * Resume all paused downloads
 */
export async function resumeAllDownloads(): Promise<void> {
    return await invoke<void>('resume_all_downloads');
}

/**
 * Cancel all downloads
 */
export async function cancelAllDownloads(): Promise<void> {
    return await invoke<void>('cancel_all_downloads');
}

/**
 * Clear completed downloads from queue
 */
export async function clearCompletedDownloads(): Promise<void> {
    return await invoke<void>('clear_completed_downloads');
}

/**
 * Clear failed downloads from queue
 */
export async function clearFailedDownloads(): Promise<void> {
    return await invoke<void>('clear_failed_downloads');
}

/**
 * Get queue settings
 */
export async function getDownloadQueueSettings(): Promise<QueueSettings> {
    return await invoke<QueueSettings>('get_download_queue_settings');
}

/**
 * Update queue settings
 */
export async function updateDownloadQueueSettings(settings: QueueSettings): Promise<void> {
    return await invoke<void>('update_download_queue_settings', { settings });
}

/**
 * Subscribe to queue state updates
 */
export async function onDownloadQueueUpdate(callback: (state: QueueStateUpdate) => void): Promise<UnlistenFn> {
    return await listen<QueueStateUpdate>('download-queue-update', (event) => {
        callback(event.payload);
    });
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Get status display text
 */
export function getStatusText(status: DownloadStatus): string {
    switch (status) {
        case 'queued':
            return 'Queued';
        case 'downloading':
            return 'Downloading';
        case 'paused':
            return 'Paused';
        case 'completed':
            return 'Completed';
        case 'cancelled':
            return 'Cancelled';
        case 'failed':
            return 'Failed';
        case 'retrying':
            return 'Retrying';
        default:
            return 'Unknown';
    }
}

/**
 * Get status color for UI
 */
export function getStatusColor(status: DownloadStatus): string {
    switch (status) {
        case 'queued':
            return 'text-muted-foreground';
        case 'downloading':
            return 'text-blue-500';
        case 'paused':
            return 'text-yellow-500';
        case 'completed':
            return 'text-green-500';
        case 'cancelled':
            return 'text-gray-500';
        case 'failed':
            return 'text-red-500';
        case 'retrying':
            return 'text-orange-500';
        default:
            return 'text-muted-foreground';
    }
}

/**
 * Get priority display text
 */
export function getPriorityText(priority: DownloadPriority): string {
    switch (priority) {
        case 'low':
            return 'Low';
        case 'normal':
            return 'Normal';
        case 'high':
            return 'High';
        default:
            return 'Normal';
    }
}

/**
 * Format bytes into human-readable size string
 */
export function formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * Format duration in milliseconds to human-readable string
 */
export function formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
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
