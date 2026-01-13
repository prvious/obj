/**
 * TanStack Query hooks for global search operations
 */

import { useQuery } from '@tanstack/react-query';
import { invoke } from '@tauri-apps/api/core';

import type { GlobalSearchInput, GlobalSearchResponse } from '@/types';

// Query keys
export const searchKeys = {
    all: ['search'] as const,
    queries: () => [...searchKeys.all, 'query'] as const,
    query: (connectionId: string, query: string) => [...searchKeys.queries(), connectionId, query] as const,
};

/**
 * Hook to perform global search across all buckets
 *
 * @param connectionId - The connection ID to search in
 * @param query - The search query string
 * @param options - Optional search configuration
 */
export function useGlobalSearch(
    connectionId: string | undefined,
    query: string,
    options?: {
        maxResultsPerBucket?: number;
        maxTotalResults?: number;
        bucketFilter?: string[];
        caseSensitive?: boolean;
        enabled?: boolean;
    },
) {
    const { enabled = true, ...searchOptions } = options || {};

    return useQuery({
        queryKey: searchKeys.query(connectionId!, query),
        queryFn: async () => {
            if (!connectionId) throw new Error('Connection ID is required');
            if (!query.trim()) throw new Error('Search query is required');

            const input: GlobalSearchInput = {
                connectionId,
                query: query.trim(),
                ...searchOptions,
            };

            return await invoke<GlobalSearchResponse>('global_search', { input });
        },
        enabled: !!connectionId && query.trim().length > 0 && enabled,
        staleTime: 30000, // Results are stale after 30 seconds
        gcTime: 5 * 60 * 1000, // Keep in cache for 5 minutes
    });
}
