/**
 * S3 Bucket Types
 * TypeScript interfaces for S3 bucket data and operations
 */

/**
 * S3 Bucket metadata
 */
export interface S3Bucket {
    /** Bucket name */
    name: string;
    /** Creation date (ISO string) */
    createdAt: string;
    /** AWS region where the bucket is located */
    region?: string;
    /** Bucket size in bytes (if available) */
    sizeBytes?: number;
    /** Number of objects in the bucket (if available) */
    objectCount?: number;
}

/**
 * Sorting options for bucket list
 */
export type BucketSortField = 'name' | 'createdAt' | 'sizeBytes';
export type SortDirection = 'asc' | 'desc';

export interface BucketSortConfig {
    field: BucketSortField;
    direction: SortDirection;
}

/**
 * View mode for bucket list display
 */
export type BucketViewMode = 'list' | 'grid';

/**
 * Filter configuration for bucket list
 */
export interface BucketFilterConfig {
    /** Search text to filter bucket names */
    searchText: string;
    /** Filter by region (optional) */
    region?: string;
}

/**
 * Bucket list state
 */
export interface BucketListState {
    buckets: S3Bucket[];
    loading: boolean;
    error: string | null;
}

/**
 * Bucket action types
 */
export type BucketAction = 'open' | 'delete' | 'properties' | 'copy-name' | 'encryption' | 'tagging' | 'versioning';

/**
 * S3 Bucket Access Control List (ACL) options
 * Maps to AWS S3 canned ACLs for bucket creation
 */
export type BucketAcl = 'private' | 'public-read' | 'public-read-write' | 'authenticated-read';

/**
 * Input for creating a new S3 bucket via Tauri command
 */
export interface CreateBucketInput {
    /** The bucket name (must follow S3 naming rules) */
    bucketName: string;
    /** The AWS region where the bucket should be created */
    region: string;
    /** Access control setting for the bucket (defaults to 'private') */
    acl?: BucketAcl;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
}

/**
 * Input for creating a bucket with explicit credentials (without stored connection)
 */
export interface CreateBucketWithCredentialsInput {
    /** The bucket name (must follow S3 naming rules) */
    bucketName: string;
    /** The AWS region where the bucket should be created */
    region: string;
    /** Access control setting for the bucket (defaults to 'private') */
    acl?: BucketAcl;
    /** S3 endpoint URL */
    endpoint: string;
    /** S3 access key */
    accessKey: string;
    /** S3 secret key */
    secretKey: string;
    /** Whether to use path-style URLs (required for MinIO/Custom) */
    pathStyle?: boolean;
}

/**
 * Response from bucket creation
 */
export interface CreateBucketResponse {
    /** The name of the created bucket */
    bucketName: string;
    /** The region where the bucket was created */
    region: string;
    /** The ACL applied to the bucket */
    acl: BucketAcl;
    /** The location path returned by S3 (usually the bucket path) */
    location?: string;
}

/**
 * S3 bucket naming validation rules
 */
export const BUCKET_NAME_RULES = {
    minLength: 3,
    maxLength: 63,
    /** Valid characters: lowercase letters, numbers, hyphens, periods */
    validCharsPattern: /^[a-z0-9.-]+$/,
    /** Must start and end with letter or number */
    startEndPattern: /^[a-z0-9].*[a-z0-9]$|^[a-z0-9]$/,
    /** Cannot be IP address format */
    ipAddressPattern: /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
    /** Reserved prefixes */
    reservedPrefixes: ['xn--', 'sthree-', 'sthree-configurator'],
    /** Reserved suffixes */
    reservedSuffixes: ['-s3alias', '--ol-s3'],
};

/**
 * Validate a bucket name according to S3 naming rules
 * @param name The bucket name to validate
 * @returns An error message if invalid, or null if valid
 */
export function validateBucketName(name: string): string | null {
    if (name.length < BUCKET_NAME_RULES.minLength) {
        return `Bucket name must be at least ${BUCKET_NAME_RULES.minLength} characters long`;
    }
    if (name.length > BUCKET_NAME_RULES.maxLength) {
        return `Bucket name must be no more than ${BUCKET_NAME_RULES.maxLength} characters long`;
    }
    if (name !== name.toLowerCase()) {
        return 'Bucket name must contain only lowercase letters';
    }
    if (!BUCKET_NAME_RULES.validCharsPattern.test(name)) {
        return 'Bucket name can only contain lowercase letters, numbers, hyphens, and periods';
    }
    if (!BUCKET_NAME_RULES.startEndPattern.test(name)) {
        return 'Bucket name must start and end with a letter or number';
    }
    if (name.includes('..')) {
        return 'Bucket name cannot contain consecutive periods';
    }
    if (name.includes('.-') || name.includes('-.')) {
        return 'Bucket name cannot contain adjacent periods and hyphens';
    }
    if (BUCKET_NAME_RULES.ipAddressPattern.test(name)) {
        return 'Bucket name cannot be formatted as an IP address';
    }
    for (const prefix of BUCKET_NAME_RULES.reservedPrefixes) {
        if (name.startsWith(prefix)) {
            return `Bucket name cannot start with '${prefix}' (reserved prefix)`;
        }
    }
    for (const suffix of BUCKET_NAME_RULES.reservedSuffixes) {
        if (name.endsWith(suffix)) {
            return `Bucket name cannot end with '${suffix}' (reserved suffix)`;
        }
    }
    return null;
}

/**
 * Input for getting bucket properties
 */
export interface GetBucketPropertiesInput {
    /** The bucket name */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
}

/**
 * Bucket versioning status
 */
export type VersioningStatus = 'enabled' | 'suspended' | 'disabled';

/**
 * Bucket encryption configuration
 */
export interface BucketEncryption {
    /** Whether encryption is enabled */
    enabled: boolean;
    /** Encryption algorithm (e.g., "AES256", "aws:kms") */
    algorithm?: string;
    /** KMS key ID if using KMS encryption */
    kmsKeyId?: string;
}

/**
 * A single bucket tag
 */
export interface BucketTag {
    /** Tag key */
    key: string;
    /** Tag value */
    value: string;
}

/**
 * Response from getting bucket properties
 */
export interface GetBucketPropertiesResponse {
    /** The bucket name */
    bucketName: string;
    /** Bucket region/location */
    region?: string;
    /** Creation date (if available) */
    createdAt?: string;
    /** Versioning status */
    versioning: VersioningStatus;
    /** Encryption configuration */
    encryption: BucketEncryption;
    /** Bucket tags */
    tags: BucketTag[];
}

/**
 * Server-Side Encryption algorithm types
 */
export type EncryptionAlgorithm = 'AES256' | 'aws:kms' | 'aws:kms:dsse';

/**
 * Input for getting bucket encryption configuration
 */
export interface GetBucketEncryptionInput {
    /** The bucket name */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
}

/**
 * Detailed bucket encryption configuration response
 */
export interface GetBucketEncryptionResponse {
    /** The bucket name */
    bucketName: string;
    /** Whether encryption is enabled */
    enabled: boolean;
    /** Encryption algorithm (e.g., "AES256", "aws:kms") */
    algorithm?: string;
    /** KMS key ID if using KMS encryption */
    kmsKeyId?: string;
    /** Whether bucket key is enabled (reduces KMS costs) */
    bucketKeyEnabled: boolean;
}

/**
 * Input for setting bucket encryption configuration
 */
export interface PutBucketEncryptionInput {
    /** The bucket name */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** Encryption algorithm to use */
    algorithm: EncryptionAlgorithm;
    /** KMS key ID (required for SSE-KMS, optional for DSSE-KMS) */
    kmsKeyId?: string;
    /** Enable bucket key to reduce KMS costs */
    bucketKeyEnabled?: boolean;
}

/**
 * Response from setting bucket encryption
 */
export interface PutBucketEncryptionResponse {
    /** The bucket name */
    bucketName: string;
    /** The encryption algorithm that was set */
    algorithm: string;
    /** KMS key ID if using KMS encryption */
    kmsKeyId?: string;
    /** Whether bucket key is enabled */
    bucketKeyEnabled: boolean;
}

/**
 * Input for deleting bucket encryption configuration
 */
export interface DeleteBucketEncryptionInput {
    /** The bucket name */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
}

/**
 * Encryption algorithm display information
 */
export const ENCRYPTION_ALGORITHMS = {
    AES256: {
        value: 'AES256' as const,
        label: 'AES-256 (SSE-S3)',
        description: 'Server-side encryption with Amazon S3-managed keys',
        requiresKmsKey: false,
    },
    'aws:kms': {
        value: 'aws:kms' as const,
        label: 'AWS KMS (SSE-KMS)',
        description: 'Server-side encryption with AWS KMS-managed keys',
        requiresKmsKey: false, // Optional - uses aws/s3 default if not provided
    },
    'aws:kms:dsse': {
        value: 'aws:kms:dsse' as const,
        label: 'AWS KMS DSSE (DSSE-KMS)',
        description: 'Dual-layer server-side encryption with AWS KMS-managed keys',
        requiresKmsKey: false, // Optional
    },
} as const;

/**
 * Input for getting bucket tagging
 */
export interface GetBucketTaggingInput {
    /** The bucket name */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
}

/**
 * Response from getting bucket tagging
 */
export interface GetBucketTaggingResponse {
    /** The bucket name */
    bucketName: string;
    /** Bucket tags */
    tags: BucketTag[];
}

/**
 * Input for setting bucket tagging
 */
export interface PutBucketTaggingInput {
    /** The bucket name */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** Tags to set on the bucket */
    tags: BucketTag[];
}

/**
 * Response from setting bucket tagging
 */
export interface PutBucketTaggingResponse {
    /** The bucket name */
    bucketName: string;
    /** Number of tags that were set */
    tagsCount: number;
}

/**
 * Input for deleting bucket tagging
 */
export interface DeleteBucketTaggingInput {
    /** The bucket name */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
}

/**
 * Tag validation constants
 */
export const TAG_VALIDATION = {
    /** Maximum number of tags per bucket */
    maxTags: 50,
    /** Maximum key length in characters */
    maxKeyLength: 128,
    /** Maximum value length in characters */
    maxValueLength: 256,
} as const;

/**
 * Validate a bucket tag
 * @param tag The tag to validate
 * @returns An error message if invalid, or null if valid
 */
export function validateBucketTag(tag: BucketTag): string | null {
    if (!tag.key || tag.key.trim().length === 0) {
        return 'Tag key cannot be empty';
    }
    if (tag.key.length > TAG_VALIDATION.maxKeyLength) {
        return `Tag key exceeds maximum length of ${TAG_VALIDATION.maxKeyLength} characters`;
    }
    if (tag.value.length > TAG_VALIDATION.maxValueLength) {
        return `Tag value exceeds maximum length of ${TAG_VALIDATION.maxValueLength} characters`;
    }
    return null;
}

/**
 * Validate a set of bucket tags
 * @param tags The tags to validate
 * @returns An error message if invalid, or null if valid
 */
export function validateBucketTags(tags: BucketTag[]): string | null {
    if (tags.length > TAG_VALIDATION.maxTags) {
        return `Too many tags (${tags.length}). Maximum is ${TAG_VALIDATION.maxTags} tags per bucket`;
    }

    const seenKeys = new Set<string>();
    for (const tag of tags) {
        const error = validateBucketTag(tag);
        if (error) {
            return error;
        }
        if (seenKeys.has(tag.key)) {
            return `Duplicate tag key: '${tag.key}'`;
        }
        seenKeys.add(tag.key);
    }

    return null;
}

// ============================================================================
// Bucket Versioning Types
// ============================================================================

/**
 * Input for getting bucket versioning status
 */
export interface GetBucketVersioningInput {
    /** The bucket name */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
}

/**
 * Response from getting bucket versioning
 */
export interface GetBucketVersioningResponse {
    /** The bucket name */
    bucketName: string;
    /** Versioning status */
    status: VersioningStatus;
    /** MFA Delete status (if enabled) */
    mfaDelete?: boolean;
}

/**
 * Input for setting bucket versioning status
 */
export interface PutBucketVersioningInput {
    /** The bucket name */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** Whether to enable or suspend versioning */
    enable: boolean;
}

/**
 * Response from setting bucket versioning
 */
export interface PutBucketVersioningResponse {
    /** The bucket name */
    bucketName: string;
    /** The new versioning status */
    status: VersioningStatus;
}

/**
 * Information about a specific object version
 */
export interface ObjectVersionInfo {
    /** Object key */
    key: string;
    /** Version ID */
    versionId: string;
    /** Whether this is the latest version */
    isLatest: boolean;
    /** Last modified date (ISO 8601 string) */
    lastModified: string;
    /** ETag of this version */
    etag?: string;
    /** Size of this version in bytes */
    size: number;
    /** Storage class */
    storageClass?: string;
    /** Owner information */
    owner?: string;
}

/**
 * Information about a delete marker
 */
export interface DeleteMarkerInfo {
    /** Object key */
    key: string;
    /** Version ID */
    versionId: string;
    /** Whether this is the latest version */
    isLatest: boolean;
    /** Last modified date (ISO 8601 string) */
    lastModified: string;
    /** Owner information */
    owner?: string;
}

/**
 * Input for listing object versions
 */
export interface ListObjectVersionsInput {
    /** The bucket name */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** Optional prefix to filter objects */
    prefix?: string;
    /** Optional delimiter for grouping */
    delimiter?: string;
    /** Optional key marker for pagination */
    keyMarker?: string;
    /** Optional version ID marker for pagination */
    versionIdMarker?: string;
    /** Maximum number of versions to return (default: 1000) */
    maxKeys?: number;
}

/**
 * Response from listing object versions
 */
export interface ListObjectVersionsResponse {
    /** The bucket name */
    bucketName: string;
    /** Object versions */
    versions: ObjectVersionInfo[];
    /** Delete markers */
    deleteMarkers: DeleteMarkerInfo[];
    /** Common prefixes (folders) */
    commonPrefixes: string[];
    /** Key marker for the next page */
    nextKeyMarker?: string;
    /** Version ID marker for the next page */
    nextVersionIdMarker?: string;
    /** Whether there are more results */
    isTruncated: boolean;
}

/**
 * Input for deleting a specific object version
 */
export interface DeleteObjectVersionInput {
    /** The bucket name */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The object key */
    objectKey: string;
    /** The version ID to delete */
    versionId: string;
}

/**
 * Response from deleting an object version
 */
export interface DeleteObjectVersionResponse {
    /** The object key */
    objectKey: string;
    /** The version ID that was deleted */
    versionId: string;
    /** Whether a delete marker was created */
    deleteMarker: boolean;
    /** Version ID of the delete marker (if created) */
    deleteMarkerVersionId?: string;
}

/**
 * Input for restoring a previous version
 */
export interface RestoreObjectVersionInput {
    /** The bucket name */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** The object key */
    objectKey: string;
    /** The version ID to restore */
    versionId: string;
}

/**
 * Response from restoring an object version
 */
export interface RestoreObjectVersionResponse {
    /** The object key */
    objectKey: string;
    /** The version ID that was restored */
    restoredVersionId: string;
    /** The new version ID (after copy) */
    newVersionId?: string;
    /** ETag of the restored object */
    etag?: string;
}
