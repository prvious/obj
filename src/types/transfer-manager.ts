/**
 * Transfer Manager Types
 * Unified TypeScript interfaces for managing all uploads and downloads
 */

import type { UploadProgress, BulkUploadProgress, FolderUploadProgress } from './upload';
import type { DownloadProgress, BulkDownloadProgress } from './download';
import type { DownloadQueueItem } from './download-queue';
import type { UploadQueueItem } from './upload-queue';

/**
 * Transfer type
 */
export type TransferType = 'upload' | 'download';

/**
 * Transfer operation type
 */
export type TransferOperationType = 'single' | 'bulk' | 'folder' | 'queue';

/**
 * Unified transfer status
 */
export type TransferStatus = 'queued' | 'active' | 'paused' | 'completed' | 'cancelled' | 'failed' | 'retrying';

/**
 * Transfer filter options
 */
export type TransferFilter = 'all' | 'active' | 'queued' | 'completed' | 'failed';

/**
 * Unified transfer item for display
 */
export interface TransferItem {
    /** Unique identifier for this transfer */
    id: string;
    /** Type of transfer */
    type: TransferType;
    /** Operation type */
    operationType: TransferOperationType;
    /** File name or description */
    name: string;
    /** Full object key or path */
    objectKey: string;
    /** Current status */
    status: TransferStatus;
    /** Bytes transferred so far */
    transferredBytes: number;
    /** Total bytes to transfer */
    totalBytes: number;
    /** Transfer percentage (0-100) */
    percentage: number;
    /** Human-readable transfer speed */
    speed: string;
    /** Human-readable ETA */
    eta: string;
    /** Error message if failed */
    errorMessage?: string;
    /** Bucket name (if available) */
    bucketName?: string;
    /** Connection ID (if available) */
    connectionId?: string;
    /** Timestamp when transfer was added */
    addedAt: number;
    /** Timestamp when transfer completed */
    completedAt?: number;
    /** For bulk/folder operations: current file index */
    currentIndex?: number;
    /** For bulk/folder operations: total files */
    totalFiles?: number;
    /** For queue items: save path */
    savePath?: string;
    /** For queue items: can be paused/resumed */
    canPause?: boolean;
    /** For queue items: can be retried */
    canRetry?: boolean;
}

/**
 * Transfer manager state
 */
export interface TransferManagerState {
    /** All transfer items */
    items: TransferItem[];
    /** Current filter */
    filter: TransferFilter;
    /** Whether the panel is open */
    isOpen: boolean;
    /** Number of active transfers */
    activeCount: number;
    /** Number of completed transfers */
    completedCount: number;
    /** Number of failed transfers */
    failedCount: number;
    /** Total bytes being transferred */
    totalBytes: number;
    /** Total bytes transferred */
    totalTransferredBytes: number;
    /** Overall percentage */
    overallPercentage: number;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Convert upload progress to transfer item
 */
export function uploadProgressToTransferItem(progress: UploadProgress): TransferItem {
    return {
        id: progress.uploadId,
        type: 'upload',
        operationType: 'single',
        name: progress.fileName,
        objectKey: progress.objectKey,
        status: mapUploadStatus(progress.status),
        transferredBytes: progress.uploadedBytes,
        totalBytes: progress.totalBytes,
        percentage: progress.percentage,
        speed: progress.speed,
        eta: progress.eta,
        errorMessage: progress.errorMessage,
        addedAt: Date.now(),
        completedAt: progress.status === 'completed' ? Date.now() : undefined,
    };
}

/**
 * Convert bulk upload progress to transfer item
 */
export function bulkUploadProgressToTransferItem(progress: BulkUploadProgress): TransferItem {
    return {
        id: progress.bulkUploadId,
        type: 'upload',
        operationType: 'bulk',
        name: `${progress.totalFiles} files`,
        objectKey: progress.currentObjectKey,
        status: mapBulkStatus(progress.status),
        transferredBytes: progress.totalUploadedBytes,
        totalBytes: progress.totalBytes,
        percentage: progress.overallPercentage,
        speed: progress.speed,
        eta: progress.eta,
        errorMessage: progress.errorMessage,
        addedAt: Date.now(),
        completedAt: progress.status === 'completed' ? Date.now() : undefined,
        currentIndex: progress.currentIndex,
        totalFiles: progress.totalFiles,
    };
}

/**
 * Convert folder upload progress to transfer item
 */
export function folderUploadProgressToTransferItem(progress: FolderUploadProgress): TransferItem {
    return {
        id: progress.folderUploadId,
        type: 'upload',
        operationType: 'folder',
        name: `Folder (${progress.totalFiles} files)`,
        objectKey: progress.currentObjectKey,
        status: mapBulkStatus(progress.status),
        transferredBytes: progress.totalUploadedBytes,
        totalBytes: progress.totalBytes,
        percentage: progress.overallPercentage,
        speed: progress.speed,
        eta: progress.eta,
        errorMessage: progress.errorMessage,
        addedAt: Date.now(),
        completedAt: progress.status === 'completed' ? Date.now() : undefined,
        currentIndex: progress.currentIndex,
        totalFiles: progress.totalFiles,
    };
}

/**
 * Convert download progress to transfer item
 */
export function downloadProgressToTransferItem(progress: DownloadProgress): TransferItem {
    return {
        id: progress.downloadId,
        type: 'download',
        operationType: 'single',
        name: progress.fileName,
        objectKey: progress.objectKey,
        status: mapDownloadStatus(progress.status),
        transferredBytes: progress.downloadedBytes,
        totalBytes: progress.totalBytes,
        percentage: progress.percentage,
        speed: progress.speed,
        eta: progress.eta,
        errorMessage: progress.errorMessage,
        addedAt: Date.now(),
        completedAt: progress.status === 'completed' ? Date.now() : undefined,
        savePath: progress.savedPath,
    };
}

/**
 * Convert bulk download progress to transfer item
 */
export function bulkDownloadProgressToTransferItem(progress: BulkDownloadProgress): TransferItem {
    return {
        id: progress.bulkDownloadId,
        type: 'download',
        operationType: 'bulk',
        name: `${progress.totalFiles} files`,
        objectKey: progress.currentObjectKey,
        status: mapBulkDownloadStatus(progress.status),
        transferredBytes: progress.totalDownloadedBytes,
        totalBytes: progress.totalBytes,
        percentage: progress.overallPercentage,
        speed: progress.speed,
        eta: progress.eta,
        errorMessage: progress.errorMessage,
        addedAt: Date.now(),
        completedAt: progress.status === 'completed' ? Date.now() : undefined,
        currentIndex: progress.currentIndex,
        totalFiles: progress.totalFiles,
        savePath: progress.savedPath,
    };
}

/**
 * Convert download queue item to transfer item
 */
export function queueItemToTransferItem(item: DownloadQueueItem): TransferItem {
    return {
        id: item.id,
        type: 'download',
        operationType: 'queue',
        name: item.fileName,
        objectKey: item.objectKey,
        status: mapQueueStatus(item.status),
        transferredBytes: item.downloadedBytes,
        totalBytes: item.totalBytes,
        percentage: item.percentage,
        speed: item.speed,
        eta: item.eta,
        errorMessage: item.errorMessage,
        bucketName: item.bucketName,
        connectionId: item.connectionId,
        addedAt: item.addedAt,
        completedAt: item.completedAt,
        savePath: item.savePath,
        canPause: item.status === 'downloading' || item.status === 'paused',
        canRetry: item.status === 'failed',
    };
}

/**
 * Convert upload queue item to transfer item
 */
export function uploadQueueItemToTransferItem(item: UploadQueueItem): TransferItem {
    return {
        id: item.id,
        type: 'upload',
        operationType: 'queue',
        name: item.fileName,
        objectKey: item.objectKey,
        status: mapUploadQueueStatus(item.status),
        transferredBytes: item.uploadedBytes,
        totalBytes: item.totalBytes,
        percentage: item.percentage,
        speed: item.speed,
        eta: item.eta,
        errorMessage: item.errorMessage,
        bucketName: item.bucketName,
        connectionId: item.connectionId,
        addedAt: item.addedAt,
        completedAt: item.completedAt,
        canPause: item.status === 'uploading' || item.status === 'paused',
        canRetry: item.status === 'failed',
    };
}

/**
 * Map upload status to unified status
 */
function mapUploadStatus(status: UploadProgress['status']): TransferStatus {
    switch (status) {
        case 'uploading':
            return 'active';
        case 'completed':
            return 'completed';
        case 'cancelled':
            return 'cancelled';
        case 'error':
            return 'failed';
        default:
            return 'active';
    }
}

/**
 * Map download status to unified status
 */
function mapDownloadStatus(status: DownloadProgress['status']): TransferStatus {
    switch (status) {
        case 'downloading':
            return 'active';
        case 'completed':
            return 'completed';
        case 'cancelled':
            return 'cancelled';
        case 'error':
            return 'failed';
        default:
            return 'active';
    }
}

/**
 * Map bulk upload status to unified status
 */
function mapBulkStatus(status: BulkUploadProgress['status']): TransferStatus {
    switch (status) {
        case 'uploading':
            return 'active';
        case 'completed':
        case 'completed_with_errors':
            return 'completed';
        case 'cancelled':
            return 'cancelled';
        case 'error':
            return 'failed';
        default:
            return 'active';
    }
}

/**
 * Map bulk download status to unified status
 */
function mapBulkDownloadStatus(status: BulkDownloadProgress['status']): TransferStatus {
    switch (status) {
        case 'downloading':
            return 'active';
        case 'completed':
        case 'completed_with_errors':
            return 'completed';
        case 'cancelled':
            return 'cancelled';
        case 'error':
            return 'failed';
        default:
            return 'active';
    }
}

/**
 * Map queue item status to unified status
 */
function mapQueueStatus(status: DownloadQueueItem['status']): TransferStatus {
    switch (status) {
        case 'queued':
            return 'queued';
        case 'downloading':
            return 'active';
        case 'paused':
            return 'paused';
        case 'completed':
            return 'completed';
        case 'cancelled':
            return 'cancelled';
        case 'failed':
            return 'failed';
        case 'retrying':
            return 'retrying';
        default:
            return 'queued';
    }
}

/**
 * Map upload queue item status to unified status
 */
function mapUploadQueueStatus(status: UploadQueueItem['status']): TransferStatus {
    switch (status) {
        case 'queued':
            return 'queued';
        case 'uploading':
            return 'active';
        case 'paused':
            return 'paused';
        case 'completed':
            return 'completed';
        case 'cancelled':
            return 'cancelled';
        case 'failed':
            return 'failed';
        case 'retrying':
            return 'retrying';
        default:
            return 'queued';
    }
}

/**
 * Get status display text
 */
export function getTransferStatusText(status: TransferStatus): string {
    switch (status) {
        case 'queued':
            return 'Queued';
        case 'active':
            return 'Transferring';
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
export function getTransferStatusColor(status: TransferStatus): string {
    switch (status) {
        case 'queued':
            return 'text-muted-foreground';
        case 'active':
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
 * Get filter display text
 */
export function getFilterText(filter: TransferFilter): string {
    switch (filter) {
        case 'all':
            return 'All';
        case 'active':
            return 'Active';
        case 'queued':
            return 'Queued';
        case 'completed':
            return 'Completed';
        case 'failed':
            return 'Failed';
        default:
            return 'All';
    }
}

/**
 * Filter transfer items by status
 */
export function filterTransferItems(items: TransferItem[], filter: TransferFilter): TransferItem[] {
    switch (filter) {
        case 'all':
            return items;
        case 'active':
            return items.filter((item) => item.status === 'active' || item.status === 'retrying');
        case 'queued':
            return items.filter((item) => item.status === 'queued' || item.status === 'paused');
        case 'completed':
            return items.filter((item) => item.status === 'completed');
        case 'failed':
            return items.filter((item) => item.status === 'failed' || item.status === 'cancelled');
        default:
            return items;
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
