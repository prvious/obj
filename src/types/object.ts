/**
 * S3 Object Types
 * TypeScript interfaces for S3 object data and operations
 */

/**
 * S3 Object metadata
 */
export interface S3ObjectInfo {
    /** The object key (path/name) */
    key: string;
    /** Size of the object in bytes */
    size: number;
    /** Last modified date (ISO 8601 string) */
    lastModified: string;
    /** Storage class of the object (e.g., STANDARD, GLACIER) */
    storageClass?: string;
}

/**
 * Input for listing objects in an S3 bucket
 */
export interface ListObjectsInput {
    /** The bucket name to list objects from */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** Optional prefix to filter objects (e.g., "folder/") */
    prefix?: string;
    /** Optional delimiter for grouping objects (typically "/" for folder-like listing) */
    delimiter?: string;
    /** Optional continuation token for pagination */
    continuationToken?: string;
    /** Maximum number of keys to return (default: 1000) */
    maxKeys?: number;
}

/**
 * Response from listing objects in an S3 bucket
 */
export interface ListObjectsResponse {
    /** List of objects in the bucket (files at this level) */
    objects: S3ObjectInfo[];
    /** Common prefixes (folders) at this level when using delimiter */
    commonPrefixes: string[];
    /** Continuation token for fetching the next page (if any) */
    nextContinuationToken?: string;
    /** Whether there are more objects to fetch */
    isTruncated: boolean;
}

/**
 * Input for deleting a single object from an S3 bucket
 */
export interface DeleteObjectInput {
    /** The bucket name containing the object */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The key (path/name) of the object to delete */
    objectKey: string;
}

/**
 * Response from deleting an object from an S3 bucket
 */
export interface DeleteObjectResponse {
    /** The key of the deleted object */
    objectKey: string;
    /** Whether a delete marker was created (for versioned buckets) */
    deleteMarker: boolean;
    /** Version ID of the delete marker (for versioned buckets) */
    versionId?: string;
}

/**
 * Input for deleting multiple objects from an S3 bucket
 */
export interface DeleteObjectsInput {
    /** The bucket name containing the objects */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The keys (paths/names) of the objects to delete */
    objectKeys: string[];
}

/**
 * Result of a single object deletion attempt within a batch operation
 */
export interface DeleteObjectResult {
    /** The key of the object */
    objectKey: string;
    /** Whether the deletion was successful */
    success: boolean;
    /** Whether a delete marker was created (for versioned buckets) */
    deleteMarker: boolean;
    /** Version ID of the delete marker (for versioned buckets) */
    versionId?: string;
    /** Error message if the deletion failed */
    error?: string;
    /** Error code if the deletion failed (e.g., "AccessDenied", "NoSuchKey") */
    errorCode?: string;
}

/**
 * Response from deleting multiple objects from an S3 bucket
 */
export interface DeleteObjectsResponse {
    /** Results for each object deletion attempt */
    results: DeleteObjectResult[];
    /** Total number of objects that were successfully deleted */
    deletedCount: number;
    /** Total number of objects that failed to delete */
    failedCount: number;
}

/**
 * Input for calculating bucket size
 */
export interface GetBucketSizeInput {
    /** The bucket name to calculate size for */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** Optional prefix to filter objects (e.g., "folder/") */
    prefix?: string;
}

/**
 * Response containing bucket size information
 */
export interface GetBucketSizeResponse {
    /** The bucket name */
    bucketName: string;
    /** Total size of all objects in bytes */
    totalSize: number;
    /** Total number of objects */
    objectCount: number;
    /** Human-readable size string (e.g., "1.5 GB") */
    formattedSize: string;
}

/**
 * Metadata directive for copy operations
 */
export type MetadataDirective = 'COPY' | 'REPLACE';

/**
 * Storage class for S3 objects
 */
export type StorageClass = 'STANDARD' | 'REDUCED_REDUNDANCY' | 'STANDARD_IA' | 'ONEZONE_IA' | 'INTELLIGENT_TIERING' | 'GLACIER' | 'DEEP_ARCHIVE' | 'GLACIER_IR';

/**
 * ACL for objects
 */
export type ObjectAcl =
    | 'private'
    | 'public-read'
    | 'public-read-write'
    | 'authenticated-read'
    | 'aws-exec-read'
    | 'bucket-owner-read'
    | 'bucket-owner-full-control';

/**
 * Input for copying an S3 object within the same bucket or across buckets
 *
 * Supports:
 * - Copying within the same bucket (rename/move)
 * - Copying across buckets
 * - Preserving or replacing metadata
 * - Setting storage class and ACL
 *
 * Note: For objects larger than 5GB, S3 requires multipart copy.
 * This implementation handles the standard copy API (up to 5GB).
 */
export interface CopyObjectInput {
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** Source bucket name */
    sourceBucket: string;
    /** Source object key (path/name) */
    sourceKey: string;
    /** Destination bucket name (can be same as source for rename) */
    destinationBucket: string;
    /** Destination object key (path/name) */
    destinationKey: string;
    /** Whether to copy or replace metadata (default: COPY) */
    metadataDirective?: MetadataDirective;
    /** Custom metadata to set when metadataDirective is REPLACE */
    metadata?: Record<string, string>;
    /** Storage class for the destination object */
    storageClass?: StorageClass;
    /** ACL for the destination object */
    acl?: ObjectAcl;
    /** Content type override (requires metadataDirective: REPLACE) */
    contentType?: string;
}

/**
 * Response from copying an S3 object
 */
export interface CopyObjectResponse {
    /** Source bucket name */
    sourceBucket: string;
    /** Source object key */
    sourceKey: string;
    /** Destination bucket name */
    destinationBucket: string;
    /** Destination object key */
    destinationKey: string;
    /** ETag of the copied object */
    etag?: string;
    /** Last modified timestamp of the copied object (ISO 8601) */
    lastModified?: string;
    /** Version ID of the source object (if versioning enabled) */
    sourceVersionId?: string;
    /** Version ID of the destination object (if versioning enabled) */
    versionId?: string;
}

/**
 * Input for creating a folder (zero-byte object with trailing slash)
 */
export interface CreateFolderInput {
    /** The bucket name to create the folder in */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The folder key (must end with "/", e.g., "documents/" or "2024/reports/") */
    folderKey: string;
}

/**
 * Response from creating a folder
 */
export interface CreateFolderResponse {
    /** The bucket name */
    bucketName: string;
    /** The created folder key */
    folderKey: string;
}
