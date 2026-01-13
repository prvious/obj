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

/**
 * Input for getting object metadata
 */
export interface GetObjectMetadataInput {
    /** The bucket name containing the object */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The key (path/name) of the object */
    objectKey: string;
}

/**
 * System metadata for an S3 object
 */
export interface ObjectSystemMetadata {
    /** Content type (MIME type) of the object */
    contentType?: string;
    /** Content encoding (e.g., gzip) */
    contentEncoding?: string;
    /** Content language */
    contentLanguage?: string;
    /** Cache-Control directive */
    cacheControl?: string;
    /** Content-Disposition (e.g., attachment; filename="file.txt") */
    contentDisposition?: string;
    /** Size of the object in bytes */
    contentLength: number;
    /** ETag of the object */
    etag?: string;
    /** Last modified date (ISO 8601 string) */
    lastModified?: string;
    /** Storage class of the object */
    storageClass?: string;
}

/**
 * Response from getting object metadata
 */
export interface GetObjectMetadataResponse {
    /** The bucket name */
    bucketName: string;
    /** The object key */
    objectKey: string;
    /** System metadata (content-type, cache-control, etc.) */
    systemMetadata: ObjectSystemMetadata;
    /** User-defined custom metadata (x-amz-meta-*) */
    userMetadata: Record<string, string>;
}

/**
 * Input for updating object metadata
 *
 * S3 requires copying the object to itself to update metadata.
 * When updating metadata, the entire metadata set is replaced.
 */
export interface UpdateObjectMetadataInput {
    /** The bucket name containing the object */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The key (path/name) of the object */
    objectKey: string;
    /** New content type (MIME type) */
    contentType?: string;
    /** New content encoding */
    contentEncoding?: string;
    /** New content language */
    contentLanguage?: string;
    /** New cache-control directive */
    cacheControl?: string;
    /** New content-disposition */
    contentDisposition?: string;
    /** User-defined custom metadata (x-amz-meta-*) */
    userMetadata?: Record<string, string>;
}

/**
 * Response from updating object metadata
 */
export interface UpdateObjectMetadataResponse {
    /** The bucket name */
    bucketName: string;
    /** The object key */
    objectKey: string;
    /** ETag of the updated object */
    etag?: string;
    /** Last modified timestamp (ISO 8601) */
    lastModified?: string;
}

/**
 * Input for generating a presigned URL for an S3 object
 */
export interface GetPresignedUrlInput {
    /** The bucket name containing the object */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The key (path/name) of the object */
    objectKey: string;
    /** URL expiration time in seconds (default: 3600 = 1 hour, max: 604800 = 7 days) */
    expiresIn?: number;
}

/**
 * Response from generating a presigned URL
 */
export interface GetPresignedUrlResponse {
    /** The presigned URL for accessing the object */
    url: string;
    /** URL expiration time in seconds */
    expiresIn: number;
    /** The bucket name */
    bucketName: string;
    /** The object key */
    objectKey: string;
}

/**
 * Input for getting object content (for text preview)
 */
export interface GetObjectContentInput {
    /** The bucket name containing the object */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The key (path/name) of the object */
    objectKey: string;
    /** Maximum size in bytes to retrieve (default: 1MB = 1048576) */
    maxSize?: number;
}

/**
 * Response from getting object content
 */
export interface GetObjectContentResponse {
    /** The bucket name */
    bucketName: string;
    /** The object key */
    objectKey: string;
    /** The text content of the object (UTF-8 decoded) */
    content: string;
    /** Content type (MIME type) of the object */
    contentType?: string;
    /** Size of the object in bytes */
    contentLength: number;
    /** Whether the content was truncated due to size limit */
    truncated: boolean;
    /** Detected encoding (if available) */
    encoding?: string;
}

// ============================================================================
// Global Search Types
// ============================================================================

/**
 * Input for global search across all buckets in a connection
 */
export interface GlobalSearchInput {
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** Search query (matched against object keys) */
    query: string;
    /** Maximum number of results to return per bucket (default: 100) */
    maxResultsPerBucket?: number;
    /** Maximum total results to return across all buckets (default: 500) */
    maxTotalResults?: number;
    /** Optional list of bucket names to search (if empty, searches all buckets) */
    bucketFilter?: string[];
    /** Case-sensitive search (default: false) */
    caseSensitive?: boolean;
}

/**
 * A single search result with bucket context
 */
export interface SearchResult {
    /** The bucket name where the object was found */
    bucketName: string;
    /** The object key (path/name) */
    key: string;
    /** Size of the object in bytes */
    size: number;
    /** Last modified date (ISO 8601 string) */
    lastModified: string;
    /** Storage class of the object */
    storageClass?: string;
    /** The start index of the matched portion (for highlighting) */
    matchStart: number;
    /** The end index of the matched portion */
    matchEnd: number;
}

/**
 * Results for a single bucket in the global search
 */
export interface BucketSearchResults {
    /** The bucket name */
    bucketName: string;
    /** Number of results found in this bucket */
    resultCount: number;
    /** Whether there are more results in this bucket that weren't returned */
    hasMore: boolean;
    /** The search results for this bucket */
    results: SearchResult[];
    /** Error message if search failed for this bucket */
    error?: string;
}

/**
 * Response from global search across all buckets
 */
export interface GlobalSearchResponse {
    /** Total number of results across all buckets */
    totalCount: number;
    /** Number of buckets searched */
    bucketsSearched: number;
    /** Number of buckets with errors */
    bucketsWithErrors: number;
    /** Results grouped by bucket */
    buckets: BucketSearchResults[];
    /** The query that was searched */
    query: string;
    /** Whether the search was truncated due to max results limit */
    truncated: boolean;
    /** Search duration in milliseconds */
    durationMs: number;
}

/**
 * Search history entry for suggestions
 */
export interface SearchHistoryEntry {
    /** The search query */
    query: string;
    /** Timestamp when the search was performed (ISO 8601) */
    timestamp: string;
    /** Number of results found */
    resultCount: number;
    /** Connection ID where the search was performed */
    connectionId: string;
}

// ============================================================================
// Object ACL Types
// ============================================================================

/**
 * Input for getting an object's ACL
 */
export interface GetObjectAclInput {
    /** The bucket name containing the object */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The key (path/name) of the object */
    objectKey: string;
}

/**
 * Represents an ACL grantee (who gets permissions)
 */
export interface AclGrantee {
    /** Type of grantee: "CanonicalUser", "AmazonCustomerByEmail", or "Group" */
    granteeType: string;
    /** Display name of the grantee (for canonical users) */
    displayName?: string;
    /** Email address (for email grantees) */
    emailAddress?: string;
    /** Canonical user ID (for canonical users) */
    id?: string;
    /** URI for group grantees (e.g., "http://acs.amazonaws.com/groups/global/AllUsers") */
    uri?: string;
}

/**
 * Represents a single ACL grant (grantee + permission)
 */
export interface AclGrant {
    /** The grantee receiving the permission */
    grantee: AclGrantee;
    /** Permission being granted: "FULL_CONTROL", "WRITE", "WRITE_ACP", "READ", "READ_ACP" */
    permission: string;
}

/**
 * Response from getting an object's ACL
 */
export interface GetObjectAclResponse {
    /** The bucket name */
    bucketName: string;
    /** The object key */
    objectKey: string;
    /** Owner of the object */
    owner?: AclGrantee;
    /** List of ACL grants */
    grants: AclGrant[];
    /** Whether the object is publicly readable (convenience flag) */
    isPublicRead: boolean;
    /** Whether the object is publicly writable (convenience flag) */
    isPublicReadWrite: boolean;
}

/**
 * Input for setting an object's ACL using a canned ACL
 */
export interface PutObjectAclInput {
    /** The bucket name containing the object */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The key (path/name) of the object */
    objectKey: string;
    /** The canned ACL to apply */
    acl: ObjectAcl;
}

/**
 * Response from setting an object's ACL
 */
export interface PutObjectAclResponse {
    /** The bucket name */
    bucketName: string;
    /** The object key */
    objectKey: string;
    /** The ACL that was applied */
    acl: ObjectAcl;
}

/**
 * Description of what each canned ACL does
 */
export interface ObjectAclInfo {
    /** The ACL value */
    acl: ObjectAcl;
    /** Human-readable name */
    displayName: string;
    /** Description of what this ACL does */
    description: string;
    /** Whether this ACL grants public access (for warning) */
    isPublic: boolean;
}

// ============================================================================
// Object Tagging Types
// ============================================================================

/**
 * A single tag (key-value pair) for an S3 object
 */
export interface ObjectTag {
    /** Tag key (up to 128 Unicode characters) */
    key: string;
    /** Tag value (up to 256 Unicode characters) */
    value: string;
}

/**
 * Input for getting an object's tags
 */
export interface GetObjectTaggingInput {
    /** The bucket name containing the object */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The key (path/name) of the object */
    objectKey: string;
}

/**
 * Response from getting an object's tags
 */
export interface GetObjectTaggingResponse {
    /** The bucket name */
    bucketName: string;
    /** The object key */
    objectKey: string;
    /** List of tags on the object */
    tags: ObjectTag[];
}

/**
 * Input for setting an object's tags
 */
export interface PutObjectTaggingInput {
    /** The bucket name containing the object */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The key (path/name) of the object */
    objectKey: string;
    /** Tags to set on the object (replaces existing tags) */
    tags: ObjectTag[];
}

/**
 * Response from setting an object's tags
 */
export interface PutObjectTaggingResponse {
    /** The bucket name */
    bucketName: string;
    /** The object key */
    objectKey: string;
    /** Number of tags that were set */
    tagsCount: number;
}

/**
 * Input for deleting all tags from an object
 */
export interface DeleteObjectTaggingInput {
    /** The bucket name containing the object */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The key (path/name) of the object */
    objectKey: string;
}

/**
 * Response from deleting an object's tags
 */
export interface DeleteObjectTaggingResponse {
    /** The bucket name */
    bucketName: string;
    /** The object key */
    objectKey: string;
}

/**
 * Input for bulk tagging multiple objects with the same tags
 */
export interface BulkPutObjectTaggingInput {
    /** The bucket name containing the objects */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The keys (paths/names) of the objects to tag */
    objectKeys: string[];
    /** Tags to set on all objects (replaces existing tags) */
    tags: ObjectTag[];
}

/**
 * Result of tagging a single object within a bulk operation
 */
export interface BulkTaggingResult {
    /** The key of the object */
    objectKey: string;
    /** Whether the tagging was successful */
    success: boolean;
    /** Error message if the tagging failed */
    error?: string;
}

/**
 * Response from bulk tagging multiple objects
 */
export interface BulkPutObjectTaggingResponse {
    /** The bucket name */
    bucketName: string;
    /** Results for each object tagging attempt */
    results: BulkTaggingResult[];
    /** Total number of objects that were successfully tagged */
    successCount: number;
    /** Total number of objects that failed to tag */
    failedCount: number;
}

/**
 * Validation result for object tags
 */
export interface TagValidationResult {
    /** Whether the tags are valid */
    isValid: boolean;
    /** Error message if validation failed */
    error?: string;
}

// ============================================================================
// Object Rename Types
// ============================================================================

/**
 * Input for renaming an S3 object
 *
 * S3 does not have a native rename operation. This is implemented as:
 * 1. Copy the object to the new key
 * 2. Delete the original object
 */
export interface RenameObjectInput {
    /** The bucket name containing the object */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The current key (path/name) of the object */
    oldKey: string;
    /** The new key (path/name) for the object */
    newKey: string;
}

/**
 * Response from renaming an S3 object
 */
export interface RenameObjectResponse {
    /** The bucket name */
    bucketName: string;
    /** The old key (path/name) of the object */
    oldKey: string;
    /** The new key (path/name) of the object */
    newKey: string;
    /** ETag of the renamed object */
    etag?: string;
    /** Last modified timestamp of the renamed object (ISO 8601) */
    lastModified?: string;
}

/**
 * Validate object tags according to S3 tagging rules
 *
 * S3 object tag rules:
 * - Maximum of 10 tags per object
 * - Tag keys can be up to 128 Unicode characters
 * - Tag values can be up to 256 Unicode characters
 * - Tag keys must be unique
 * - Tag keys cannot be empty
 */
export function validateObjectTags(tags: ObjectTag[]): TagValidationResult {
    // Check maximum number of tags (10 for objects)
    if (tags.length > 10) {
        return {
            isValid: false,
            error: `Too many tags (${tags.length}). Maximum is 10 tags per object.`,
        };
    }

    // Track keys to check for duplicates
    const seenKeys = new Set<string>();

    for (const tag of tags) {
        // Check key is not empty
        if (!tag.key.trim()) {
            return {
                isValid: false,
                error: 'Tag key cannot be empty',
            };
        }

        // Check key length (128 characters max)
        if (tag.key.length > 128) {
            return {
                isValid: false,
                error: `Tag key '${tag.key.substring(0, 20)}...' exceeds maximum length of 128 characters`,
            };
        }

        // Check value length (256 characters max)
        if (tag.value.length > 256) {
            return {
                isValid: false,
                error: `Tag value for key '${tag.key}' exceeds maximum length of 256 characters`,
            };
        }

        // Check for duplicate keys
        if (seenKeys.has(tag.key)) {
            return {
                isValid: false,
                error: `Duplicate tag key: '${tag.key}'`,
            };
        }
        seenKeys.add(tag.key);
    }

    return { isValid: true };
}
