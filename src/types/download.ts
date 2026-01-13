/**
 * Download Types
 * TypeScript interfaces for S3 download operations with progress tracking
 */

import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';

/**
 * Progress update received during download
 */
export interface DownloadProgress {
    /** Unique identifier for this download */
    downloadId: string;
    /** Name of the file being downloaded */
    fileName: string;
    /** Full object key */
    objectKey: string;
    /** Bytes downloaded so far */
    downloadedBytes: number;
    /** Total bytes to download */
    totalBytes: number;
    /** Download percentage (0-100) */
    percentage: number;
    /** Human-readable transfer speed (e.g., "1.5 MB/s") */
    speed: string;
    /** Human-readable estimated time remaining (e.g., "2m 30s") */
    eta: string;
    /** Download status: "downloading", "completed", "cancelled", "error" */
    status: 'downloading' | 'completed' | 'cancelled' | 'error';
    /** Error message if status is "error" */
    errorMessage?: string;
    /** Path where file was saved (only set on completion) */
    savedPath?: string;
}

/**
 * Input for downloading an object
 */
export interface DownloadObjectInput {
    /** The bucket name containing the object */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The key (path/name) of the object to download */
    objectKey: string;
    /** Optional custom download directory (uses system default if not provided) */
    downloadPath?: string;
}

/**
 * Response from starting a download
 */
export interface DownloadObjectResponse {
    /** Unique identifier for tracking this download */
    downloadId: string;
    /** The object key being downloaded */
    objectKey: string;
    /** Full path where the file will be saved */
    savePath: string;
    /** Total size of the object in bytes */
    totalBytes: number;
}

/**
 * Input for cancelling a download
 */
export interface CancelDownloadInput {
    /** The download ID to cancel */
    downloadId: string;
}

/**
 * Response from cancelling a download
 */
export interface CancelDownloadResponse {
    /** The download ID that was cancelled */
    downloadId: string;
    /** Whether the cancellation was successful */
    success: boolean;
}

// ============================================================================
// Bulk Download Types
// ============================================================================

/**
 * Conflict resolution strategy for file naming conflicts
 */
export type ConflictStrategy = 'overwrite' | 'skip' | 'rename';

/**
 * Input for downloading multiple objects
 */
export interface DownloadObjectsBulkInput {
    /** The bucket name containing the objects */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** List of object keys to download */
    objectKeys: string[];
    /** Optional custom download directory (uses system default if not provided) */
    downloadPath?: string;
    /** Whether to preserve the folder structure from S3 keys */
    preserveStructure: boolean;
    /** Strategy for handling naming conflicts */
    conflictStrategy?: ConflictStrategy;
    /** Optional common prefix to strip from keys when preserving structure */
    stripPrefix?: string;
}

/**
 * Response from starting a bulk download
 */
export interface DownloadObjectsBulkResponse {
    /** Unique identifier for tracking this bulk download */
    bulkDownloadId: string;
    /** Total number of objects to download */
    totalFiles: number;
    /** Total bytes across all files */
    totalBytes: number;
    /** Base download directory */
    downloadPath: string;
}

/**
 * Progress update for bulk download operation
 */
export interface BulkDownloadProgress {
    /** Unique identifier for this bulk download */
    bulkDownloadId: string;
    /** Index of current file being downloaded (1-based) */
    currentIndex: number;
    /** Total number of files to download */
    totalFiles: number;
    /** Current file's object key */
    currentObjectKey: string;
    /** Current file name being displayed */
    currentFileName: string;
    /** Bytes downloaded for current file */
    currentDownloadedBytes: number;
    /** Total bytes for current file */
    currentTotalBytes: number;
    /** Percentage for current file (0-100) */
    currentPercentage: number;
    /** Total bytes downloaded across all files */
    totalDownloadedBytes: number;
    /** Total bytes across all files */
    totalBytes: number;
    /** Overall percentage (0-100) */
    overallPercentage: number;
    /** Human-readable transfer speed */
    speed: string;
    /** Human-readable estimated time remaining */
    eta: string;
    /** Status: "downloading", "completed", "completed_with_errors", "cancelled", "error" */
    status: 'downloading' | 'completed' | 'completed_with_errors' | 'cancelled' | 'error';
    /** Error message if status is "error" */
    errorMessage?: string;
    /** List of files that failed to download */
    failedFiles: string[];
    /** List of files that were skipped (due to conflict strategy) */
    skippedFiles: string[];
    /** Path where files are being saved */
    savedPath?: string;
}

/**
 * Input for cancelling a bulk download
 */
export interface CancelBulkDownloadInput {
    /** The bulk download ID to cancel */
    bulkDownloadId: string;
}

/**
 * Response from cancelling a bulk download
 */
export interface CancelBulkDownloadResponse {
    /** The bulk download ID that was cancelled */
    bulkDownloadId: string;
    /** Whether the cancellation was successful */
    success: boolean;
}

// ============================================================================
// Download API Functions
// ============================================================================

/**
 * Start downloading an object from S3 with progress tracking
 *
 * @param input - The download input containing bucket name, connection ID, and object key
 * @returns Promise resolving to download response with tracking info
 */
export async function downloadObject(input: DownloadObjectInput): Promise<DownloadObjectResponse> {
    return await invoke<DownloadObjectResponse>('download_object', { input });
}

/**
 * Cancel an active download
 *
 * @param downloadId - The download ID to cancel
 * @returns Promise resolving to cancellation result
 */
export async function cancelDownload(downloadId: string): Promise<CancelDownloadResponse> {
    return await invoke<CancelDownloadResponse>('cancel_download', {
        input: { downloadId },
    });
}

/**
 * Get list of active download IDs
 *
 * @returns Promise resolving to array of active download IDs
 */
export async function getActiveDownloads(): Promise<string[]> {
    return await invoke<string[]>('get_active_downloads');
}

/**
 * Subscribe to download progress events
 *
 * @param callback - Function to call with each progress update
 * @returns Promise resolving to unlisten function
 */
export async function onDownloadProgress(callback: (progress: DownloadProgress) => void): Promise<UnlistenFn> {
    return await listen<DownloadProgress>('download-progress', (event) => {
        callback(event.payload);
    });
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

// ============================================================================
// Bulk Download API Functions
// ============================================================================

/**
 * Start downloading multiple objects from S3 with progress tracking
 *
 * @param input - The bulk download input containing bucket name, connection ID, and object keys
 * @returns Promise resolving to bulk download response with tracking info
 */
export async function downloadObjectsBulk(input: DownloadObjectsBulkInput): Promise<DownloadObjectsBulkResponse> {
    return await invoke<DownloadObjectsBulkResponse>('download_objects_bulk', { input });
}

/**
 * Cancel an active bulk download
 *
 * @param bulkDownloadId - The bulk download ID to cancel
 * @returns Promise resolving to cancellation result
 */
export async function cancelBulkDownload(bulkDownloadId: string): Promise<CancelBulkDownloadResponse> {
    return await invoke<CancelBulkDownloadResponse>('cancel_bulk_download', {
        input: { bulkDownloadId },
    });
}

/**
 * Get list of active bulk download IDs
 *
 * @returns Promise resolving to array of active bulk download IDs
 */
export async function getActiveBulkDownloads(): Promise<string[]> {
    return await invoke<string[]>('get_active_bulk_downloads');
}

/**
 * Subscribe to bulk download progress events
 *
 * @param callback - Function to call with each progress update
 * @returns Promise resolving to unlisten function
 */
export async function onBulkDownloadProgress(callback: (progress: BulkDownloadProgress) => void): Promise<UnlistenFn> {
    return await listen<BulkDownloadProgress>('bulk-download-progress', (event) => {
        callback(event.payload);
    });
}

// ============================================================================
// Folder Download Types
// ============================================================================

/**
 * Download mode for folder downloads
 */
export type FolderDownloadMode = 'hierarchical' | 'flat';

/**
 * Input for scanning a folder before download
 */
export interface ScanFolderInput {
    /** The bucket name containing the folder */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The folder prefix (must end with /, e.g., "documents/reports/") */
    folderPrefix: string;
}

/**
 * Response from scanning a folder
 */
export interface ScanFolderResponse {
    /** Total number of files in the folder */
    totalFiles: number;
    /** Total bytes across all files */
    totalBytes: number;
    /** Human-readable total size string */
    formattedSize: string;
    /** List of file keys that will be downloaded */
    fileKeys: string[];
}

/**
 * Input for downloading an entire folder recursively
 */
export interface DownloadFolderInput {
    /** The bucket name containing the folder */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The folder prefix (must end with /, e.g., "documents/reports/") */
    folderPrefix: string;
    /** Optional custom download directory */
    downloadPath?: string;
    /** Download mode: hierarchical (preserve structure) or flat (all files in one folder) */
    downloadMode?: FolderDownloadMode;
    /** Strategy for handling naming conflicts */
    conflictStrategy?: ConflictStrategy;
}

/**
 * Response from starting a folder download
 */
export interface DownloadFolderResponse {
    /** Unique identifier for tracking this folder download */
    folderDownloadId: string;
    /** Total number of files to download */
    totalFiles: number;
    /** Total bytes across all files */
    totalBytes: number;
    /** Base download directory */
    downloadPath: string;
    /** The folder prefix being downloaded */
    folderPrefix: string;
}

/**
 * Input for cancelling a folder download
 */
export interface CancelFolderDownloadInput {
    /** The folder download ID to cancel */
    folderDownloadId: string;
}

/**
 * Response from cancelling a folder download
 */
export interface CancelFolderDownloadResponse {
    /** The folder download ID that was cancelled */
    folderDownloadId: string;
    /** Whether the cancellation was successful */
    success: boolean;
}

// ============================================================================
// Folder Download API Functions
// ============================================================================

/**
 * Scan a folder to get file count and total size before downloading
 *
 * @param input - The scan input containing bucket name, connection ID, and folder prefix
 * @returns Promise resolving to scan response with file count and size
 */
export async function scanFolder(input: ScanFolderInput): Promise<ScanFolderResponse> {
    return await invoke<ScanFolderResponse>('scan_folder', { input });
}

/**
 * Start downloading an entire folder from S3 with progress tracking
 *
 * Progress is reported via the existing "bulk-download-progress" event.
 *
 * @param input - The folder download input containing bucket name, connection ID, and folder prefix
 * @returns Promise resolving to folder download response with tracking info
 */
export async function downloadFolder(input: DownloadFolderInput): Promise<DownloadFolderResponse> {
    return await invoke<DownloadFolderResponse>('download_folder', { input });
}

/**
 * Cancel an active folder download
 *
 * @param folderDownloadId - The folder download ID to cancel
 * @returns Promise resolving to cancellation result
 */
export async function cancelFolderDownload(folderDownloadId: string): Promise<CancelFolderDownloadResponse> {
    return await invoke<CancelFolderDownloadResponse>('cancel_folder_download', {
        input: { folderDownloadId },
    });
}
