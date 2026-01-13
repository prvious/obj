/**
 * Upload Types
 * TypeScript interfaces for S3 upload operations with progress tracking
 */

import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';

/**
 * Progress update received during upload
 */
export interface UploadProgress {
    /** Unique identifier for this upload */
    uploadId: string;
    /** Name of the file being uploaded */
    fileName: string;
    /** Full object key (destination path in S3) */
    objectKey: string;
    /** Bytes uploaded so far */
    uploadedBytes: number;
    /** Total bytes to upload */
    totalBytes: number;
    /** Upload percentage (0-100) */
    percentage: number;
    /** Human-readable transfer speed (e.g., "1.5 MB/s") */
    speed: string;
    /** Human-readable estimated time remaining (e.g., "2m 30s") */
    eta: string;
    /** Upload status: "uploading", "completed", "cancelled", "error" */
    status: 'uploading' | 'completed' | 'cancelled' | 'error';
    /** Error message if status is "error" */
    errorMessage?: string;
}

/**
 * Input for uploading a file
 */
export interface UploadObjectInput {
    /** The bucket name to upload to */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The local file path to upload */
    filePath: string;
    /** Optional custom object key (destination path in S3) */
    objectKey?: string;
    /** Optional prefix to add to the object key (e.g., "folder/subfolder/") */
    prefix?: string;
}

/**
 * Response from starting an upload
 */
export interface UploadObjectResponse {
    /** Unique identifier for tracking this upload */
    uploadId: string;
    /** The object key where the file was uploaded */
    objectKey: string;
    /** Total size of the file in bytes */
    totalBytes: number;
}

/**
 * Input for cancelling an upload
 */
export interface CancelUploadInput {
    /** The upload ID to cancel */
    uploadId: string;
}

/**
 * Response from cancelling an upload
 */
export interface CancelUploadResponse {
    /** The upload ID that was cancelled */
    uploadId: string;
    /** Whether the cancellation was successful */
    success: boolean;
}

// ============================================================================
// Upload API Functions
// ============================================================================

/**
 * Start uploading a file to S3 with progress tracking
 *
 * @param input - The upload input containing bucket name, connection ID, and file path
 * @returns Promise resolving to upload response with tracking info
 */
export async function uploadObject(input: UploadObjectInput): Promise<UploadObjectResponse> {
    return await invoke<UploadObjectResponse>('upload_object', { input });
}

/**
 * Cancel an active upload
 *
 * @param uploadId - The upload ID to cancel
 * @returns Promise resolving to cancellation result
 */
export async function cancelUpload(uploadId: string): Promise<CancelUploadResponse> {
    return await invoke<CancelUploadResponse>('cancel_upload', {
        input: { uploadId },
    });
}

/**
 * Get list of active upload IDs
 *
 * @returns Promise resolving to array of active upload IDs
 */
export async function getActiveUploads(): Promise<string[]> {
    return await invoke<string[]>('get_active_uploads');
}

/**
 * Subscribe to upload progress events
 *
 * @param callback - Function to call with each progress update
 * @returns Promise resolving to unlisten function
 */
export async function onUploadProgress(callback: (progress: UploadProgress) => void): Promise<UnlistenFn> {
    return await listen<UploadProgress>('upload-progress', (event) => {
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
// Bulk Upload Types
// ============================================================================

/**
 * Conflict resolution strategy for file naming conflicts
 */
export type UploadConflictStrategy = 'overwrite' | 'skip' | 'rename';

/**
 * Information about a file to be uploaded
 */
export interface FileToUpload {
    /** The local file path */
    filePath: string;
    /** The target object key (destination in S3) */
    objectKey: string;
}

/**
 * Input for uploading multiple files
 */
export interface UploadObjectsBulkInput {
    /** The bucket name to upload to */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** List of files to upload with their target keys */
    files: FileToUpload[];
    /** Strategy for handling naming conflicts */
    conflictStrategy?: UploadConflictStrategy;
}

/**
 * Response from starting a bulk upload
 */
export interface UploadObjectsBulkResponse {
    /** Unique identifier for tracking this bulk upload */
    bulkUploadId: string;
    /** Total number of files to upload */
    totalFiles: number;
    /** Total bytes across all files */
    totalBytes: number;
}

/**
 * Progress update for bulk upload operation
 */
export interface BulkUploadProgress {
    /** Unique identifier for this bulk upload */
    bulkUploadId: string;
    /** Index of current file being uploaded (1-based) */
    currentIndex: number;
    /** Total number of files to upload */
    totalFiles: number;
    /** Current file's object key */
    currentObjectKey: string;
    /** Current file name being displayed */
    currentFileName: string;
    /** Bytes uploaded for current file */
    currentUploadedBytes: number;
    /** Total bytes for current file */
    currentTotalBytes: number;
    /** Percentage for current file (0-100) */
    currentPercentage: number;
    /** Total bytes uploaded across all files */
    totalUploadedBytes: number;
    /** Total bytes across all files */
    totalBytes: number;
    /** Overall percentage (0-100) */
    overallPercentage: number;
    /** Human-readable transfer speed */
    speed: string;
    /** Human-readable estimated time remaining */
    eta: string;
    /** Status: "uploading", "completed", "completed_with_errors", "cancelled", "error" */
    status: 'uploading' | 'completed' | 'completed_with_errors' | 'cancelled' | 'error';
    /** Error message if status is "error" */
    errorMessage?: string;
    /** List of files that failed to upload */
    failedFiles: string[];
    /** List of files that were skipped (due to conflict strategy) */
    skippedFiles: string[];
}

/**
 * Input for cancelling a bulk upload
 */
export interface CancelBulkUploadInput {
    /** The bulk upload ID to cancel */
    bulkUploadId: string;
}

/**
 * Response from cancelling a bulk upload
 */
export interface CancelBulkUploadResponse {
    /** The bulk upload ID that was cancelled */
    bulkUploadId: string;
    /** Whether the cancellation was successful */
    success: boolean;
}

// ============================================================================
// Bulk Upload API Functions
// ============================================================================

/**
 * Start uploading multiple files to S3 with progress tracking
 *
 * @param input - The bulk upload input containing bucket name, connection ID, and files
 * @returns Promise resolving to bulk upload response with tracking info
 */
export async function uploadObjectsBulk(input: UploadObjectsBulkInput): Promise<UploadObjectsBulkResponse> {
    return await invoke<UploadObjectsBulkResponse>('upload_objects_bulk', { input });
}

/**
 * Cancel an active bulk upload
 *
 * @param bulkUploadId - The bulk upload ID to cancel
 * @returns Promise resolving to cancellation result
 */
export async function cancelBulkUpload(bulkUploadId: string): Promise<CancelBulkUploadResponse> {
    return await invoke<CancelBulkUploadResponse>('cancel_bulk_upload', {
        input: { bulkUploadId },
    });
}

/**
 * Get list of active bulk upload IDs
 *
 * @returns Promise resolving to array of active bulk upload IDs
 */
export async function getActiveBulkUploads(): Promise<string[]> {
    return await invoke<string[]>('get_active_bulk_uploads');
}

/**
 * Subscribe to bulk upload progress events
 *
 * @param callback - Function to call with each progress update
 * @returns Promise resolving to unlisten function
 */
export async function onBulkUploadProgress(callback: (progress: BulkUploadProgress) => void): Promise<UnlistenFn> {
    return await listen<BulkUploadProgress>('bulk-upload-progress', (event) => {
        callback(event.payload);
    });
}

// ============================================================================
// Folder Upload Types
// ============================================================================

/**
 * Upload mode for folder structure
 */
export type FolderUploadMode = 'hierarchical' | 'flat';

/**
 * Input for scanning a local folder for upload
 */
export interface ScanFolderForUploadInput {
    /** The local folder path to scan */
    folderPath: string;
    /** Optional prefix to add to all object keys (e.g., "destination/folder/") */
    destinationPrefix?: string;
}

/**
 * Response from scanning a local folder
 */
export interface ScanFolderForUploadResponse {
    /** Total number of files found */
    totalFiles: number;
    /** Total size in bytes */
    totalBytes: number;
    /** Human-readable formatted size */
    formattedSize: string;
    /** List of files with their relative paths (for display) */
    filePaths: string[];
    /** Whether any empty directories were found (will create placeholder objects) */
    hasEmptyDirectories: boolean;
    /** Number of empty directories found */
    emptyDirectoryCount: number;
}

/**
 * Input for uploading a folder
 */
export interface UploadFolderInput {
    /** The bucket name to upload to */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The local folder path to upload */
    folderPath: string;
    /** Optional prefix to add to all object keys (e.g., "destination/folder/") */
    destinationPrefix?: string;
    /** Upload mode (hierarchical or flat) */
    uploadMode?: FolderUploadMode;
    /** Strategy for handling naming conflicts */
    conflictStrategy?: UploadConflictStrategy;
    /** Whether to create placeholder objects for empty directories */
    includeEmptyDirectories?: boolean;
}

/**
 * Response from starting a folder upload
 */
export interface UploadFolderResponse {
    /** Unique identifier for tracking this folder upload */
    folderUploadId: string;
    /** Total number of files to upload */
    totalFiles: number;
    /** Total bytes across all files */
    totalBytes: number;
}

/**
 * Progress update for folder upload operation
 */
export interface FolderUploadProgress {
    /** Unique identifier for this folder upload */
    folderUploadId: string;
    /** Index of current file being uploaded (1-based) */
    currentIndex: number;
    /** Total number of files to upload */
    totalFiles: number;
    /** Current file's object key */
    currentObjectKey: string;
    /** Current file name being displayed */
    currentFileName: string;
    /** Bytes uploaded for current file */
    currentUploadedBytes: number;
    /** Total bytes for current file */
    currentTotalBytes: number;
    /** Percentage for current file (0-100) */
    currentPercentage: number;
    /** Total bytes uploaded across all files */
    totalUploadedBytes: number;
    /** Total bytes across all files */
    totalBytes: number;
    /** Overall percentage (0-100) */
    overallPercentage: number;
    /** Human-readable transfer speed */
    speed: string;
    /** Human-readable estimated time remaining */
    eta: string;
    /** Status: "uploading", "completed", "completed_with_errors", "cancelled", "error" */
    status: 'uploading' | 'completed' | 'completed_with_errors' | 'cancelled' | 'error';
    /** Error message if status is "error" */
    errorMessage?: string;
    /** List of files that failed to upload */
    failedFiles: string[];
    /** List of files that were skipped (due to conflict strategy) */
    skippedFiles: string[];
}

/**
 * Input for cancelling a folder upload
 */
export interface CancelFolderUploadInput {
    /** The folder upload ID to cancel */
    folderUploadId: string;
}

/**
 * Response from cancelling a folder upload
 */
export interface CancelFolderUploadResponse {
    /** The folder upload ID that was cancelled */
    folderUploadId: string;
    /** Whether the cancellation was successful */
    success: boolean;
}

// ============================================================================
// Folder Upload API Functions
// ============================================================================

/**
 * Scan a local folder to gather information for upload
 *
 * @param input - The scan input containing folder path
 * @returns Promise resolving to scan response with file count and size
 */
export async function scanFolderForUpload(input: ScanFolderForUploadInput): Promise<ScanFolderForUploadResponse> {
    return await invoke<ScanFolderForUploadResponse>('scan_folder_for_upload', { input });
}

/**
 * Start uploading a folder to S3 with progress tracking
 *
 * @param input - The folder upload input containing bucket name, connection ID, and folder path
 * @returns Promise resolving to folder upload response with tracking info
 */
export async function uploadFolder(input: UploadFolderInput): Promise<UploadFolderResponse> {
    return await invoke<UploadFolderResponse>('upload_folder', { input });
}

/**
 * Cancel an active folder upload
 *
 * @param folderUploadId - The folder upload ID to cancel
 * @returns Promise resolving to cancellation result
 */
export async function cancelFolderUpload(folderUploadId: string): Promise<CancelFolderUploadResponse> {
    return await invoke<CancelFolderUploadResponse>('cancel_folder_upload', {
        input: { folderUploadId },
    });
}

/**
 * Get list of active folder upload IDs
 *
 * @returns Promise resolving to array of active folder upload IDs
 */
export async function getActiveFolderUploads(): Promise<string[]> {
    return await invoke<string[]>('get_active_folder_uploads');
}

/**
 * Subscribe to folder upload progress events
 *
 * @param callback - Function to call with each progress update
 * @returns Promise resolving to unlisten function
 */
export async function onFolderUploadProgress(callback: (progress: FolderUploadProgress) => void): Promise<UnlistenFn> {
    return await listen<FolderUploadProgress>('folder-upload-progress', (event) => {
        callback(event.payload);
    });
}
