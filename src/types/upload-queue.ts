/**
 * Upload Queue Types
 * TypeScript interfaces for the upload queue management system
 */

import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';

/**
 * Upload item status
 */
export type UploadQueueStatus = 'queued' | 'uploading' | 'paused' | 'completed' | 'cancelled' | 'failed' | 'retrying';

/**
 * Upload priority levels
 */
export type UploadPriority = 'low' | 'normal' | 'high';

/**
 * A single upload item in the queue
 */
export interface UploadQueueItem {
    /** Unique identifier for this upload */
    id: string;
    /** Connection ID to use */
    connectionId: string;
    /** Bucket name */
    bucketName: string;
    /** Local file path */
    filePath: string;
    /** File name (extracted from file path) */
    fileName: string;
    /** Object key (destination path in S3) */
    objectKey: string;
    /** Current status */
    status: UploadQueueStatus;
    /** Upload priority */
    priority: UploadPriority;
    /** Total bytes to upload */
    totalBytes: number;
    /** Bytes uploaded so far */
    uploadedBytes: number;
    /** Upload percentage (0-100) */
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
    /** Timestamp when upload started */
    startedAt?: number;
    /** Timestamp when upload completed */
    completedAt?: number;
    /** Bytes uploaded before pause (for resume tracking) */
    bytesBeforePause: number;
}

/**
 * Input for adding items to the upload queue
 */
export interface AddToUploadQueueInput {
    /** Connection ID to use */
    connectionId: string;
    /** Bucket name */
    bucketName: string;
    /** File paths to add to queue */
    filePaths: string[];
    /** Optional prefix for destination keys (e.g., "folder/subfolder/") */
    destinationPrefix?: string;
    /** Priority for these uploads */
    priority?: UploadPriority;
}

/**
 * Response from adding items to queue
 */
export interface AddToUploadQueueResponse {
    /** IDs of the newly queued uploads */
    uploadIds: string[];
    /** Number of items added */
    addedCount: number;
}

/**
 * Input for queue operations on a single upload
 */
export interface UploadQueueItemInput {
    /** The upload ID to operate on */
    uploadId: string;
}

/**
 * Input for changing upload priority
 */
export interface SetUploadPriorityInput {
    /** The upload ID */
    uploadId: string;
    /** New priority */
    priority: UploadPriority;
}

/**
 * Upload queue settings
 */
export interface UploadQueueSettings {
    /** Maximum concurrent uploads */
    maxConcurrent: number;
    /** Maximum retry attempts for failed uploads */
    maxRetries: number;
    /** Delay between retries (in milliseconds) */
    retryDelayMs: number;
    /** Whether to auto-start uploads when added */
    autoStart: boolean;
}

/**
 * Queue state update emitted as events
 */
export interface UploadQueueStateUpdate {
    /** All items in the queue */
    items: UploadQueueItem[];
    /** Current queue settings */
    settings: UploadQueueSettings;
    /** Number of active uploads */
    activeCount: number;
    /** Number of queued uploads */
    queuedCount: number;
    /** Number of completed uploads */
    completedCount: number;
    /** Number of failed uploads */
    failedCount: number;
    /** Total bytes across all uploads */
    totalBytes: number;
    /** Total bytes uploaded */
    totalUploadedBytes: number;
    /** Overall percentage */
    overallPercentage: number;
}

// ============================================================================
// Upload Queue API Functions
// ============================================================================

/**
 * Add files to the upload queue
 */
export async function addToUploadQueue(input: AddToUploadQueueInput): Promise<AddToUploadQueueResponse> {
    return await invoke<AddToUploadQueueResponse>('add_to_upload_queue', { input });
}

/**
 * Get current queue state
 */
export async function getUploadQueueState(): Promise<UploadQueueStateUpdate> {
    return await invoke<UploadQueueStateUpdate>('get_upload_queue_state');
}

/**
 * Pause a specific upload
 */
export async function pauseQueueUpload(uploadId: string): Promise<void> {
    return await invoke<void>('pause_queue_upload', {
        input: { uploadId },
    });
}

/**
 * Resume a paused upload
 */
export async function resumeQueueUpload(uploadId: string): Promise<void> {
    return await invoke<void>('resume_queue_upload', {
        input: { uploadId },
    });
}

/**
 * Cancel a specific upload
 */
export async function cancelQueueUpload(uploadId: string): Promise<void> {
    return await invoke<void>('cancel_queue_upload', {
        input: { uploadId },
    });
}

/**
 * Retry a failed upload
 */
export async function retryQueueUpload(uploadId: string): Promise<void> {
    return await invoke<void>('retry_queue_upload', {
        input: { uploadId },
    });
}

/**
 * Remove an upload from the queue
 */
export async function removeQueueUpload(uploadId: string): Promise<void> {
    return await invoke<void>('remove_queue_upload', {
        input: { uploadId },
    });
}

/**
 * Set upload priority
 */
export async function setQueueUploadPriority(uploadId: string, priority: UploadPriority): Promise<void> {
    return await invoke<void>('set_queue_upload_priority', {
        input: { uploadId, priority },
    });
}

/**
 * Pause all uploads
 */
export async function pauseAllUploads(): Promise<void> {
    return await invoke<void>('pause_all_uploads');
}

/**
 * Resume all paused uploads
 */
export async function resumeAllUploads(): Promise<void> {
    return await invoke<void>('resume_all_uploads');
}

/**
 * Cancel all uploads
 */
export async function cancelAllUploads(): Promise<void> {
    return await invoke<void>('cancel_all_uploads');
}

/**
 * Clear completed uploads from queue
 */
export async function clearCompletedUploads(): Promise<void> {
    return await invoke<void>('clear_completed_uploads');
}

/**
 * Clear failed uploads from queue
 */
export async function clearFailedUploads(): Promise<void> {
    return await invoke<void>('clear_failed_uploads');
}

/**
 * Get queue settings
 */
export async function getUploadQueueSettings(): Promise<UploadQueueSettings> {
    return await invoke<UploadQueueSettings>('get_upload_queue_settings');
}

/**
 * Update queue settings
 */
export async function updateUploadQueueSettings(settings: UploadQueueSettings): Promise<void> {
    return await invoke<void>('update_upload_queue_settings', { settings });
}

/**
 * Subscribe to queue state updates
 */
export async function onUploadQueueUpdate(callback: (state: UploadQueueStateUpdate) => void): Promise<UnlistenFn> {
    return await listen<UploadQueueStateUpdate>('upload-queue-update', (event) => {
        callback(event.payload);
    });
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Get status display text
 */
export function getUploadStatusText(status: UploadQueueStatus): string {
    switch (status) {
        case 'queued':
            return 'Queued';
        case 'uploading':
            return 'Uploading';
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
export function getUploadStatusColor(status: UploadQueueStatus): string {
    switch (status) {
        case 'queued':
            return 'text-muted-foreground';
        case 'uploading':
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
export function getUploadPriorityText(priority: UploadPriority): string {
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
