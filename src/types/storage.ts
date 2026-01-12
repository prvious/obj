/**
 * Storage Types
 * TypeScript interfaces for local storage operations
 */

import { invoke } from '@tauri-apps/api/core';

import { S3ConnectionConfig, S3ConnectionSanitized, CreateConnectionInput } from './connection';

/**
 * Storage information response
 */
export interface StorageInfo {
    /** Path to the storage directory */
    storagePath: string;
    /** Number of stored connections */
    connectionCount: number;
}

// ============================================================================
// Storage API Functions
// ============================================================================

/**
 * Save a connection to persistent local storage (encrypted)
 *
 * @param config - The full connection configuration to save
 */
export async function saveConnectionToStorage(config: S3ConnectionConfig): Promise<void> {
    await invoke('save_connection_to_storage', { config });
}

/**
 * Load a connection from persistent local storage (decrypted)
 * Also adds the connection to the in-memory cache for S3 operations.
 *
 * @param id - The unique identifier of the connection to load
 * @returns The sanitized connection (without secret key)
 */
export async function loadConnectionFromStorage(id: string): Promise<S3ConnectionSanitized> {
    return await invoke<S3ConnectionSanitized>('load_connection_from_storage', {
        id,
    });
}

/**
 * Load a connection with full credentials for editing
 * Also adds the connection to the in-memory cache for S3 operations.
 *
 * @param id - The unique identifier of the connection to load
 * @returns The full connection configuration including credentials
 */
export async function loadConnectionWithCredentials(id: string): Promise<S3ConnectionConfig> {
    return await invoke<S3ConnectionConfig>('load_connection_with_credentials', {
        id,
    });
}

/**
 * Delete a connection from persistent local storage
 *
 * @param id - The unique identifier of the connection to delete
 */
export async function deleteConnectionFromStorage(id: string): Promise<void> {
    await invoke('delete_connection_from_storage', { id });
}

/**
 * List all connections from persistent local storage
 *
 * @returns List of all stored connections (sanitized, without secret keys)
 */
export async function listConnectionsFromStorage(): Promise<S3ConnectionSanitized[]> {
    return await invoke<S3ConnectionSanitized[]>('list_connections_from_storage');
}

/**
 * Update an existing connection in persistent local storage
 *
 * @param config - The updated connection configuration
 */
export async function updateConnectionInStorage(config: S3ConnectionConfig): Promise<void> {
    await invoke('update_connection_in_storage', { config });
}

/**
 * Get storage information (path and connection count)
 *
 * @returns Storage path and number of stored connections
 */
export async function getStorageInfo(): Promise<StorageInfo> {
    return await invoke<StorageInfo>('get_storage_info');
}

/**
 * Create a connection and save it to persistent storage
 *
 * This is a convenience function that combines connection creation and storage.
 * It validates the input, creates the connection, stores it in memory, and persists it to disk.
 *
 * @param input - The connection input data
 * @returns The created connection (without secret key)
 */
export async function createAndSaveConnection(input: CreateConnectionInput): Promise<S3ConnectionSanitized> {
    return await invoke<S3ConnectionSanitized>('create_and_save_connection', {
        input,
    });
}

/**
 * Load all connections from storage into memory cache
 *
 * This should be called on application startup to populate the in-memory cache
 * with all stored connections, enabling S3 operations.
 *
 * @returns All loaded connections (sanitized)
 */
export async function loadAllConnectionsToMemory(): Promise<S3ConnectionSanitized[]> {
    return await invoke<S3ConnectionSanitized[]>('load_all_connections_to_memory');
}
