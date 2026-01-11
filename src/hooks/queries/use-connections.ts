/**
 * TanStack Query hooks for connection operations
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { CreateConnectionInput, S3ConnectionConfig, S3ConnectionSanitized } from '@/types/connection';
import {
    createAndSaveConnection,
    deleteConnectionFromStorage,
    getStorageInfo,
    listConnectionsFromStorage,
    loadAllConnectionsToMemory,
    loadConnectionFromStorage,
    saveConnectionToStorage,
    updateConnectionInStorage,
} from '@/types/storage';

// Query keys
export const connectionKeys = {
    all: ['connections'] as const,
    lists: () => [...connectionKeys.all, 'list'] as const,
    list: () => [...connectionKeys.lists()] as const,
    details: () => [...connectionKeys.all, 'detail'] as const,
    detail: (id: string) => [...connectionKeys.details(), id] as const,
    storageInfo: () => [...connectionKeys.all, 'storage-info'] as const,
};

/**
 * Hook to fetch all connections from storage
 */
export function useConnections() {
    return useQuery({
        queryKey: connectionKeys.list(),
        queryFn: () => listConnectionsFromStorage(),
    });
}

/**
 * Hook to fetch a single connection by ID from storage
 */
export function useConnection(id: string) {
    return useQuery({
        queryKey: connectionKeys.detail(id),
        queryFn: () => loadConnectionFromStorage(id),
        enabled: !!id,
    });
}

/**
 * Hook to fetch storage information
 */
export function useStorageInfo() {
    return useQuery({
        queryKey: connectionKeys.storageInfo(),
        queryFn: () => getStorageInfo(),
    });
}

/**
 * Hook to load all connections into memory cache on app startup
 */
export function useLoadConnectionsToMemory() {
    return useQuery({
        queryKey: [...connectionKeys.all, 'memory-cache'] as const,
        queryFn: () => loadAllConnectionsToMemory(),
        staleTime: Infinity, // Only load once per session
    });
}

/**
 * Hook to create a new connection and save it to storage
 */
export function useCreateConnection() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (input: CreateConnectionInput) => createAndSaveConnection(input),
        onSuccess: (newConnection) => {
            // Update the connections list cache
            queryClient.setQueryData<S3ConnectionSanitized[]>(connectionKeys.list(), (old = []) => [...old, newConnection]);

            // Invalidate to refetch
            queryClient.invalidateQueries({ queryKey: connectionKeys.lists() });
            queryClient.invalidateQueries({ queryKey: connectionKeys.storageInfo() });
        },
    });
}

/**
 * Hook to save a connection to storage
 */
export function useSaveConnection() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (config: S3ConnectionConfig) => saveConnectionToStorage(config),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: connectionKeys.lists() });
            queryClient.invalidateQueries({ queryKey: connectionKeys.storageInfo() });
        },
    });
}

/**
 * Hook to update an existing connection in storage
 */
export function useUpdateConnection() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (config: S3ConnectionConfig) => updateConnectionInStorage(config),
        onSuccess: (_, variables) => {
            // Invalidate the specific connection and the list
            queryClient.invalidateQueries({ queryKey: connectionKeys.detail(variables.id) });
            queryClient.invalidateQueries({ queryKey: connectionKeys.lists() });
        },
    });
}

/**
 * Hook to delete a connection from storage
 */
export function useDeleteConnection() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: string) => deleteConnectionFromStorage(id),
        onSuccess: (_, deletedId) => {
            // Remove from cache
            queryClient.setQueryData<S3ConnectionSanitized[]>(connectionKeys.list(), (old = []) => old.filter((conn) => conn.id !== deletedId));

            // Invalidate queries
            queryClient.invalidateQueries({ queryKey: connectionKeys.lists() });
            queryClient.invalidateQueries({ queryKey: connectionKeys.storageInfo() });
            queryClient.removeQueries({ queryKey: connectionKeys.detail(deletedId) });
        },
    });
}
