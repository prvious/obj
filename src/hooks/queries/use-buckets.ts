/**
 * TanStack Query hooks for S3 bucket operations
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { invoke } from '@tauri-apps/api/core';

import type { CreateBucketInput } from '@/types';

/** Response from list_buckets Tauri command */
export interface S3BucketInfo {
    name: string;
    createdAt: string;
    region?: string;
}

// Query keys
export const bucketKeys = {
    all: ['buckets'] as const,
    lists: () => [...bucketKeys.all, 'list'] as const,
    list: (connectionId: string) => [...bucketKeys.lists(), connectionId] as const,
    details: () => [...bucketKeys.all, 'detail'] as const,
    detail: (connectionId: string, bucketName: string) => [...bucketKeys.details(), connectionId, bucketName] as const,
};

/**
 * Hook to fetch all buckets for a connection
 */
export function useBuckets(connectionId: string | undefined) {
    return useQuery({
        queryKey: bucketKeys.list(connectionId!),
        queryFn: async () => {
            if (!connectionId) throw new Error('Connection ID is required');
            return await invoke<S3BucketInfo[]>('list_buckets', { connectionId });
        },
        enabled: !!connectionId,
    });
}

/**
 * Hook to create a new bucket
 */
export function useCreateBucket() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (input: CreateBucketInput) => {
            await invoke('create_bucket', { input });
            return input;
        },
        onSuccess: (input) => {
            // Invalidate and refetch buckets for this connection
            queryClient.invalidateQueries({ queryKey: bucketKeys.list(input.connectionId) });
        },
    });
}

/**
 * Hook to delete a bucket
 */
export function useDeleteBucket() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({ connectionId, bucketName }: { connectionId: string; bucketName: string }) => {
            await invoke('delete_bucket', { connectionId, bucketName });
            return { connectionId, bucketName };
        },
        onSuccess: ({ connectionId, bucketName }) => {
            // Optimistically remove bucket from cache
            queryClient.setQueryData<S3BucketInfo[]>(bucketKeys.list(connectionId), (old = []) => old.filter((bucket) => bucket.name !== bucketName));

            // Invalidate to refetch
            queryClient.invalidateQueries({ queryKey: bucketKeys.list(connectionId) });
        },
    });
}
