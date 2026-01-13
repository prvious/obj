/**
 * Hook for managing saved searches
 * Provides CRUD operations for saved search presets
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { invoke } from '@tauri-apps/api/core';

import type {
    SavedSearch,
    CreateSavedSearchInput,
    UpdateSavedSearchInput,
    SavedSearchListResponse,
    ListSavedSearchesOptions,
    SavedSearchExport,
    SavedSearchImportResult,
} from '@/types/saved-search';

// Query keys
const SAVED_SEARCHES_KEY = ['saved-searches'] as const;

/**
 * Hook to list saved searches
 */
export function useSavedSearches(options?: ListSavedSearchesOptions) {
    return useQuery({
        queryKey: [...SAVED_SEARCHES_KEY, 'list', options],
        queryFn: async () => {
            const response = await invoke<SavedSearchListResponse>('list_saved_searches', {
                options: options ?? null,
            });
            return response;
        },
        staleTime: 30_000, // 30 seconds
    });
}

/**
 * Hook to get saved searches count
 */
export function useSavedSearchesCount(connectionId?: string) {
    return useQuery({
        queryKey: [...SAVED_SEARCHES_KEY, 'count', connectionId],
        queryFn: async () => {
            const count = await invoke<number>('get_saved_searches_count', {
                connectionId: connectionId ?? null,
            });
            return count;
        },
        staleTime: 30_000,
    });
}

/**
 * Hook to get a single saved search by ID
 */
export function useSavedSearch(id: string | undefined) {
    return useQuery({
        queryKey: [...SAVED_SEARCHES_KEY, 'detail', id],
        queryFn: async () => {
            if (!id) throw new Error('Saved search ID is required');
            const search = await invoke<SavedSearch>('get_saved_search', { id });
            return search;
        },
        enabled: !!id,
        staleTime: 30_000,
    });
}

/**
 * Hook to create a new saved search
 */
export function useCreateSavedSearch() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (input: CreateSavedSearchInput) => {
            const search = await invoke<SavedSearch>('create_saved_search', { input });
            return search;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: SAVED_SEARCHES_KEY });
        },
    });
}

/**
 * Hook to update a saved search
 */
export function useUpdateSavedSearch() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (input: UpdateSavedSearchInput) => {
            const search = await invoke<SavedSearch>('update_saved_search', { input });
            return search;
        },
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: SAVED_SEARCHES_KEY });
            queryClient.invalidateQueries({ queryKey: [...SAVED_SEARCHES_KEY, 'detail', variables.id] });
        },
    });
}

/**
 * Hook to delete a saved search
 */
export function useDeleteSavedSearch() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (id: string) => {
            await invoke<void>('delete_saved_search', { id });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: SAVED_SEARCHES_KEY });
        },
    });
}

/**
 * Hook to mark a saved search as used (updates usage count and last used timestamp)
 */
export function useMarkSavedSearchUsed() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (id: string) => {
            const search = await invoke<SavedSearch>('use_saved_search', { id });
            return search;
        },
        onSuccess: (_, id) => {
            queryClient.invalidateQueries({ queryKey: SAVED_SEARCHES_KEY });
            queryClient.invalidateQueries({ queryKey: [...SAVED_SEARCHES_KEY, 'detail', id] });
        },
    });
}

/**
 * Hook to export saved searches
 */
export function useExportSavedSearches() {
    return useMutation({
        mutationFn: async (ids?: string[]) => {
            const exportData = await invoke<SavedSearchExport>('export_saved_searches', {
                ids: ids ?? null,
            });
            return exportData;
        },
    });
}

/**
 * Hook to import saved searches
 */
export function useImportSavedSearches() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (params: { exportData: SavedSearchExport; connectionId?: string; skipDuplicates?: boolean }) => {
            const result = await invoke<SavedSearchImportResult>('import_saved_searches', {
                input: {
                    exportData: params.exportData,
                    connectionId: params.connectionId ?? null,
                    skipDuplicates: params.skipDuplicates ?? true,
                },
            });
            return result;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: SAVED_SEARCHES_KEY });
        },
    });
}

/**
 * Hook to clear saved searches
 */
export function useClearSavedSearches() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (connectionId?: string) => {
            const count = await invoke<number>('clear_saved_searches', {
                connectionId: connectionId ?? null,
            });
            return count;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: SAVED_SEARCHES_KEY });
        },
    });
}

/**
 * Initialize saved searches on app startup
 */
export async function initSavedSearches(): Promise<void> {
    await invoke<void>('init_saved_searches');
}

/**
 * Helper function to download export data as a file
 */
export function downloadSavedSearchesExport(exportData: SavedSearchExport, filename?: string): void {
    const json = JSON.stringify(exportData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename ?? `saved-searches-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * Helper function to read import file
 */
export async function readSavedSearchesImportFile(file: File): Promise<SavedSearchExport> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target?.result as string) as SavedSearchExport;
                // Basic validation
                if (!data.version || !Array.isArray(data.searches)) {
                    reject(new Error('Invalid saved searches export file format'));
                    return;
                }
                resolve(data);
            } catch {
                reject(new Error('Failed to parse saved searches export file'));
            }
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsText(file);
    });
}
