/**
 * S3 Provider Configuration
 * Maps providers to their logos and display names
 */

import type { S3Provider } from '@/types/connection';

import awsLogo from '@/assets/logos/aws-s3.svg';
import backblazeLogo from '@/assets/logos/backblaze.svg';
import cloudflareR2Logo from '@/assets/logos/cloudflare-r2.png';
import digitaloceanLogo from '@/assets/logos/digitalocean.svg';
import minioLogo from '@/assets/logos/minio.svg';
import wasabiLogo from '@/assets/logos/wasabi.png';

export interface ProviderConfig {
    label: string;
    logo?: string;
}

export const PROVIDER_CONFIG: Record<S3Provider, ProviderConfig> = {
    AWS_S3: {
        label: 'Amazon S3',
        logo: awsLogo,
    },
    MINIO: {
        label: 'MinIO',
        logo: minioLogo,
    },
    WASABI: {
        label: 'Wasabi',
        logo: wasabiLogo,
    },
    DIGITALOCEAN_SPACES: {
        label: 'DigitalOcean Spaces',
        logo: digitaloceanLogo,
    },
    BACKBLAZE: {
        label: 'Backblaze B2',
        logo: backblazeLogo,
    },
    CLOUDFLARE_R2: {
        label: 'Cloudflare R2',
        logo: cloudflareR2Logo,
    },
    CUSTOM: {
        label: 'Custom S3',
        // No logo - will use icon fallback
    },
};

/**
 * Get provider display label
 */
export function getProviderLabel(provider: S3Provider): string {
    return PROVIDER_CONFIG[provider].label;
}

/**
 * Get provider logo path
 */
export function getProviderLogo(provider: S3Provider): string | undefined {
    return PROVIDER_CONFIG[provider].logo;
}
