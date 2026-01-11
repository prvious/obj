/**
 * S3 Connection Types
 * TypeScript interfaces matching the Rust structs for S3 connection configuration
 */

/**
 * Supported S3-compatible storage providers
 */
export type S3Provider = 'AWS_S3' | 'MINIO' | 'WASABI' | 'DIGITALOCEAN_SPACES' | 'BACKBLAZE' | 'CLOUDFLARE_R2' | 'CUSTOM';

/**
 * S3 connection credentials
 */
export interface S3Credentials {
    accessKey: string;
    secretKey: string;
}

/**
 * Full S3 connection configuration
 */
export interface S3ConnectionConfig {
    /** Unique identifier for the connection */
    id: string;
    /** User-friendly name for the connection */
    name: string;
    /** S3 endpoint URL (e.g., "https://s3.amazonaws.com" or custom endpoint) */
    endpoint: string;
    /** AWS region (e.g., "us-east-1") */
    region: string;
    /** Connection credentials */
    credentials: S3Credentials;
    /** Storage provider type */
    provider: S3Provider;
    /** Whether to use path-style URLs (required for some providers like MinIO) */
    pathStyle: boolean;
}

/**
 * Sanitized version of S3ConnectionConfig (without secret key)
 * Used for displaying connection info to users
 */
export interface S3ConnectionSanitized {
    id: string;
    name: string;
    endpoint: string;
    region: string;
    accessKey: string;
    provider: S3Provider;
    pathStyle: boolean;
}

/**
 * Input for creating a new S3 connection
 */
export interface CreateConnectionInput {
    name: string;
    endpoint: string;
    region: string;
    accessKey: string;
    secretKey: string;
    provider: S3Provider;
    pathStyle?: boolean;
}

/**
 * Provider display information
 */
export interface ProviderInfo {
    value: S3Provider;
    label: string;
    defaultEndpoint?: string;
    defaultRegion?: string;
    requiresPathStyle: boolean;
}

/**
 * Provider configurations with default values
 */
export const PROVIDER_CONFIGS: Record<S3Provider, ProviderInfo> = {
    AWS_S3: {
        value: 'AWS_S3',
        label: 'Amazon S3',
        defaultEndpoint: 'https://s3.amazonaws.com',
        defaultRegion: 'us-east-1',
        requiresPathStyle: false,
    },
    MINIO: {
        value: 'MINIO',
        label: 'MinIO',
        defaultEndpoint: '',
        defaultRegion: 'us-east-1',
        requiresPathStyle: true,
    },
    WASABI: {
        value: 'WASABI',
        label: 'Wasabi',
        defaultEndpoint: 'https://s3.wasabisys.com',
        defaultRegion: 'us-east-1',
        requiresPathStyle: false,
    },
    DIGITALOCEAN_SPACES: {
        value: 'DIGITALOCEAN_SPACES',
        label: 'DigitalOcean Spaces',
        defaultEndpoint: '',
        defaultRegion: 'nyc3',
        requiresPathStyle: false,
    },
    BACKBLAZE: {
        value: 'BACKBLAZE',
        label: 'Backblaze B2',
        defaultEndpoint: '',
        defaultRegion: 'us-west-002',
        requiresPathStyle: false,
    },
    CLOUDFLARE_R2: {
        value: 'CLOUDFLARE_R2',
        label: 'Cloudflare R2',
        defaultEndpoint: '',
        defaultRegion: 'auto',
        requiresPathStyle: false,
    },
    CUSTOM: {
        value: 'CUSTOM',
        label: 'Custom S3-Compatible',
        defaultEndpoint: '',
        defaultRegion: '',
        requiresPathStyle: true,
    },
};

/**
 * Get all available providers
 */
export function getAvailableProviders(): ProviderInfo[] {
    return Object.values(PROVIDER_CONFIGS);
}

/**
 * Get provider info by value
 */
export function getProviderInfo(provider: S3Provider): ProviderInfo {
    return PROVIDER_CONFIGS[provider];
}
