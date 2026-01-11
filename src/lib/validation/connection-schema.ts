/**
 * Connection Form Validation Schema
 * Uses Zod for type-safe validation of S3 connection inputs
 */

import { z } from 'zod';

import type { S3Provider } from '@/types/connection';

/**
 * Valid S3 providers enum for Zod
 */
const s3ProviderSchema = z.enum(['AWS_S3', 'MINIO', 'WASABI', 'DIGITALOCEAN_SPACES', 'BACKBLAZE', 'CLOUDFLARE_R2', 'CUSTOM']);

/**
 * Connection form validation schema
 */
export const connectionFormSchema = z.object({
    name: z
        .string()
        .min(1, 'Connection name is required')
        .max(100, 'Connection name must be less than 100 characters')
        .regex(/^[a-zA-Z0-9\s\-_]+$/, 'Connection name can only contain letters, numbers, spaces, hyphens, and underscores'),

    provider: s3ProviderSchema,

    endpoint: z
        .string()
        .min(1, 'Endpoint URL is required')
        .url('Endpoint must be a valid URL')
        .refine((url) => url.startsWith('http://') || url.startsWith('https://'), {
            message: 'Endpoint must start with http:// or https://',
        }),

    region: z
        .string()
        .min(1, 'Region is required')
        .max(50, 'Region must be less than 50 characters')
        .regex(/^[a-z0-9-]+$/, 'Region must contain only lowercase letters, numbers, and hyphens'),

    accessKey: z
        .string()
        .min(1, 'Access key is required')
        .max(128, 'Access key must be less than 128 characters')
        .regex(/^[A-Za-z0-9+/=]+$/, 'Access key contains invalid characters'),

    secretKey: z
        .string()
        .min(1, 'Secret key is required')
        .max(128, 'Secret key must be less than 128 characters')
        .regex(/^[A-Za-z0-9+/=]+$/, 'Secret key contains invalid characters'),

    pathStyle: z.boolean(),
});

/**
 * Inferred TypeScript type from schema
 */
export type ConnectionFormData = z.infer<typeof connectionFormSchema>;

/**
 * Validate connection form data
 */
export function validateConnectionForm(data: unknown): ConnectionFormData {
    return connectionFormSchema.parse(data);
}

/**
 * Safe validation that returns result object instead of throwing
 */
export function safeValidateConnectionForm(data: unknown) {
    return connectionFormSchema.safeParse(data);
}

/**
 * Get default values for a provider
 */
export function getDefaultFormValues(provider?: S3Provider): Partial<ConnectionFormData> {
    const defaults: Partial<ConnectionFormData> = {
        provider: provider || 'AWS_S3',
        name: '',
        endpoint: '',
        region: '',
        accessKey: '',
        secretKey: '',
        pathStyle: false,
    };

    // Set provider-specific defaults
    switch (provider) {
        case 'AWS_S3':
            defaults.endpoint = 'https://s3.amazonaws.com';
            defaults.region = 'us-east-1';
            defaults.pathStyle = false;
            break;
        case 'MINIO':
            defaults.region = 'us-east-1';
            defaults.pathStyle = true;
            break;
        case 'WASABI':
            defaults.endpoint = 'https://s3.wasabisys.com';
            defaults.region = 'us-east-1';
            defaults.pathStyle = false;
            break;
        case 'DIGITALOCEAN_SPACES':
            defaults.region = 'nyc3';
            defaults.pathStyle = false;
            break;
        case 'BACKBLAZE':
            defaults.region = 'us-west-002';
            defaults.pathStyle = false;
            break;
        case 'CLOUDFLARE_R2':
            defaults.region = 'auto';
            defaults.pathStyle = false;
            break;
        case 'CUSTOM':
            defaults.pathStyle = true;
            break;
    }

    return defaults;
}
