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
    /** Optional continuation token for pagination */
    continuationToken?: string;
    /** Maximum number of keys to return (default: 1000) */
    maxKeys?: number;
}

/**
 * Response from listing objects in an S3 bucket
 */
export interface ListObjectsResponse {
    /** List of objects in the bucket */
    objects: S3ObjectInfo[];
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
