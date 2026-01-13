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
export type BucketAction = 'open' | 'delete' | 'properties' | 'copy-name';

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
