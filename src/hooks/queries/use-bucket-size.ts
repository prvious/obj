/**
 * TanStack Query hooks for bucket size and object count operations
 */

import { useQuery } from '@tanstack/react-query';
import { invoke } from '@tauri-apps/api/core';

import type { GetBucketSizeInput, GetBucketSizeResponse } from '@/types';

// Query keys
export const bucketSizeKeys = {
    all: ['bucketSize'] as const,
    sizes: () => [...bucketSizeKeys.all, 'size'] as const,
    size: (connectionId: string, bucketName: string, prefix?: string) => [...bucketSizeKeys.sizes(), connectionId, bucketName, prefix ?? ''] as const,
};

/**
 * Hook to fetch bucket size and total object count
 *
 * Uses the existing GetBucketSizeResponse which includes:
 * - totalSize: Total size of all objects in bytes
 * - objectCount: Total number of objects
 * - formattedSize: Human-readable size string
 *
 * @param connectionId - The connection ID to use for the S3 operation
 * @param bucketName - The bucket name to calculate size for
 * @param options - Optional configuration including prefix filter and enabled state
 */
export function useBucketSize(
    connectionId: string | undefined,
    bucketName: string | undefined,
    options?: {
        /** Optional prefix to filter objects (e.g., "folder/") */
        prefix?: string;
        /** Whether to enable the query (default: true when connectionId and bucketName are provided) */
        enabled?: boolean;
    },
) {
    const { prefix, enabled = true } = options || {};

    return useQuery({
        queryKey: bucketSizeKeys.size(connectionId!, bucketName!, prefix),
        queryFn: async () => {
            if (!connectionId) throw new Error('Connection ID is required');
            if (!bucketName) throw new Error('Bucket name is required');

            const input: GetBucketSizeInput = {
                connectionId,
                bucketName,
                prefix,
            };

            return await invoke<GetBucketSizeResponse>('get_bucket_size', { input });
        },
        enabled: !!connectionId && !!bucketName && enabled,
        staleTime: 60000, // Results are stale after 60 seconds
        gcTime: 5 * 60 * 1000, // Keep in cache for 5 minutes
    });
}

/**
 * Convenience hook to get just the total object count from a bucket
 *
 * @param connectionId - The connection ID to use for the S3 operation
 * @param bucketName - The bucket name to get object count for
 * @param options - Optional configuration including prefix filter and enabled state
 */
export function useTotalObjectCount(
    connectionId: string | undefined,
    bucketName: string | undefined,
    options?: {
        prefix?: string;
        enabled?: boolean;
    },
) {
    const query = useBucketSize(connectionId, bucketName, options);

    return {
        ...query,
        /** The total number of objects in the bucket (or matching the prefix) */
        objectCount: query.data?.objectCount,
    };
}
