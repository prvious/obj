/**
 * Stronghold Types and API
 * TypeScript interfaces and functions for secure credential storage using IOTA Stronghold
 */

import { invoke } from '@tauri-apps/api/core';
import { Stronghold, Client, Store } from '@tauri-apps/plugin-stronghold';

import { getSettingsStore, safeGet, safeSet, safeDelete, SETTINGS_KEYS } from '@/lib/store';

import { S3ConnectionConfig, S3ConnectionSanitized } from './connection';

/**
 * Stronghold vault information
 */
export interface StrongholdInfo {
    /** Path to the Stronghold vault file */
    vaultPath: string;
    /** Whether the vault file exists */
    vaultExists: boolean;
}

/**
 * Vault initialization status from the backend
 */
export interface VaultInitStatus {
    /** Whether this is the first time the app is launched (no vault exists) */
    isFirstLaunch: boolean;
    /** Whether the vault file exists on disk */
    vaultExists: boolean;
    /** Path to the vault file */
    vaultPath: string;
    /** Whether a password has been generated and stored */
    passwordStored: boolean;
}

// Note: Store keys and file names are now defined in @/lib/store

/**
 * Default client name for the Stronghold store
 */
const STRONGHOLD_CLIENT = 'obj-client';

/**
 * Singleton instance of the Stronghold
 */
let strongholdInstance: Stronghold | null = null;
let clientInstance: Client | null = null;
let storeInstance: Store | null = null;

// ============================================================================
// Stronghold Initialization
// ============================================================================

/**
 * Initialize the Stronghold vault with a password
 *
 * This must be called before any Stronghold operations.
 * The password is used to derive the encryption key for the vault.
 *
 * @param password - The password to use for vault encryption
 * @returns Promise that resolves when initialization is complete
 */
export async function initializeStronghold(password: string): Promise<void> {
    if (strongholdInstance) {
        return; // Already initialized
    }

    const vaultPath = await getStrongholdVaultPath();

    strongholdInstance = await Stronghold.load(vaultPath, password);

    // Get or create the client
    try {
        clientInstance = await strongholdInstance.loadClient(STRONGHOLD_CLIENT);
    } catch {
        // Client doesn't exist, create it
        clientInstance = await strongholdInstance.createClient(STRONGHOLD_CLIENT);
    }

    // Get the store for key-value operations
    storeInstance = clientInstance.getStore();
}

/**
 * Check if Stronghold is initialized
 *
 * @returns Whether Stronghold has been initialized
 */
export function isStrongholdInitialized(): boolean {
    return strongholdInstance !== null && clientInstance !== null;
}

/**
 * Close the Stronghold vault and save any pending changes
 *
 * @returns Promise that resolves when the vault is closed
 */
export async function closeStronghold(): Promise<void> {
    if (strongholdInstance) {
        await strongholdInstance.save();
        strongholdInstance = null;
        clientInstance = null;
        storeInstance = null;
    }
}

// ============================================================================
// Backend Integration
// ============================================================================

/**
 * Get Stronghold vault information from the backend
 *
 * @returns Vault path and status information
 */
export async function getStrongholdInfo(): Promise<StrongholdInfo> {
    return await invoke<StrongholdInfo>('get_stronghold_info');
}

/**
 * Get the Stronghold vault path from the backend
 *
 * @returns Path to the Stronghold vault file
 */
export async function getStrongholdVaultPath(): Promise<string> {
    return await invoke<string>('get_stronghold_vault_path');
}

/**
 * Get the record path for a connection ID
 *
 * @param connectionId - The unique identifier of the connection
 * @returns The record path for storing the connection
 */
export async function getStrongholdRecordPath(connectionId: string): Promise<string> {
    return await invoke<string>('get_stronghold_record_path', { connectionId });
}

// ============================================================================
// Connection Storage Operations
// ============================================================================

/**
 * Save a connection to the Stronghold vault
 *
 * @param config - The full connection configuration to save
 * @returns Promise that resolves when the connection is saved
 * @throws Error if Stronghold is not initialized
 */
export async function saveConnectionToStronghold(config: S3ConnectionConfig): Promise<void> {
    if (!storeInstance || !strongholdInstance) {
        throw new Error('Stronghold not initialized. Call initializeStronghold first.');
    }

    const recordPath = await getStrongholdRecordPath(config.id);

    // Serialize the connection to bytes
    const data = await invoke<number[]>('serialize_connection_for_stronghold', {
        config,
    });

    // Store in Stronghold
    await storeInstance.insert(recordPath, data);

    // Also save a list of connection IDs for listing
    await updateConnectionIndex(config.id, 'add');

    // Save changes to disk
    await strongholdInstance.save();
}

/**
 * Load a connection from the Stronghold vault
 *
 * @param connectionId - The unique identifier of the connection to load
 * @returns The full connection configuration
 * @throws Error if Stronghold is not initialized or connection not found
 */
export async function loadConnectionFromStronghold(connectionId: string): Promise<S3ConnectionConfig> {
    if (!storeInstance) {
        throw new Error('Stronghold not initialized. Call initializeStronghold first.');
    }

    const recordPath = await getStrongholdRecordPath(connectionId);

    // Get the data from Stronghold
    const data = await storeInstance.get(recordPath);

    if (!data) {
        throw new Error(`Connection '${connectionId}' not found in Stronghold`);
    }

    // Deserialize the connection
    const config = await invoke<S3ConnectionConfig>('deserialize_connection_from_stronghold', {
        data: Array.from(data),
    });

    return config;
}

/**
 * Delete a connection from the Stronghold vault
 *
 * @param connectionId - The unique identifier of the connection to delete
 * @returns Promise that resolves when the connection is deleted
 * @throws Error if Stronghold is not initialized
 */
export async function deleteConnectionFromStronghold(connectionId: string): Promise<void> {
    if (!storeInstance || !strongholdInstance) {
        throw new Error('Stronghold not initialized. Call initializeStronghold first.');
    }

    const recordPath = await getStrongholdRecordPath(connectionId);

    // Remove from Stronghold
    await storeInstance.remove(recordPath);

    // Update the connection index
    await updateConnectionIndex(connectionId, 'remove');

    // Save changes to disk
    await strongholdInstance.save();
}

/**
 * List all connection IDs stored in Stronghold
 *
 * @returns List of connection IDs
 * @throws Error if Stronghold is not initialized
 */
export async function listConnectionIdsFromStronghold(): Promise<string[]> {
    if (!storeInstance) {
        throw new Error('Stronghold not initialized. Call initializeStronghold first.');
    }

    const indexPath = 'connection-index';
    const data = await storeInstance.get(indexPath);

    if (!data) {
        return [];
    }

    // Decode the index
    const decoder = new TextDecoder();
    const json = decoder.decode(data);
    return JSON.parse(json) as string[];
}

/**
 * Load all connections from Stronghold and add them to memory
 *
 * @returns List of sanitized connections (without secret keys)
 * @throws Error if Stronghold is not initialized
 */
export async function loadAllConnectionsFromStronghold(): Promise<S3ConnectionSanitized[]> {
    const connectionIds = await listConnectionIdsFromStronghold();
    const connections: S3ConnectionSanitized[] = [];

    for (const id of connectionIds) {
        try {
            const config = await loadConnectionFromStronghold(id);
            // Load into memory and get sanitized version
            const sanitized = await invoke<S3ConnectionSanitized>('load_connection_to_memory', {
                config,
            });
            connections.push(sanitized);
        } catch (error) {
            console.error(`Failed to load connection '${id}' from Stronghold:`, error);
        }
    }

    return connections;
}

// ============================================================================
// Internal Helpers
// ============================================================================

/**
 * Update the connection index (list of connection IDs)
 *
 * @param connectionId - The connection ID to add or remove
 * @param action - Whether to add or remove the ID
 */
async function updateConnectionIndex(connectionId: string, action: 'add' | 'remove'): Promise<void> {
    if (!storeInstance) {
        return;
    }

    const indexPath = 'connection-index';
    let connectionIds: string[] = [];

    // Try to load existing index
    try {
        const data = await storeInstance.get(indexPath);
        if (data) {
            const decoder = new TextDecoder();
            const json = decoder.decode(data);
            connectionIds = JSON.parse(json) as string[];
        }
    } catch {
        // Index doesn't exist yet
    }

    if (action === 'add') {
        if (!connectionIds.includes(connectionId)) {
            connectionIds.push(connectionId);
        }
    } else {
        connectionIds = connectionIds.filter((id) => id !== connectionId);
    }

    // Save updated index
    const encoder = new TextEncoder();
    const data = encoder.encode(JSON.stringify(connectionIds));
    await storeInstance.insert(indexPath, Array.from(data));
}

/**
 * Generate a secure password for the Stronghold vault
 *
 * This generates a random password and stores it securely.
 * In a production app, you might want to use a user-provided password
 * or derive it from system credentials.
 *
 * @returns A secure random password
 */
export function generateVaultPassword(): string {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// ============================================================================
// Automatic Vault Initialization
// ============================================================================

/**
 * Get the vault initialization status from the backend
 *
 * @param passwordStored - Whether a password exists in the Tauri store
 * @returns Vault initialization status
 */
export async function getVaultInitStatus(passwordStored: boolean): Promise<VaultInitStatus> {
    return await invoke<VaultInitStatus>('get_vault_init_status', {
        passwordStored,
    });
}

/**
 * Store the vault password in the Tauri store
 * Uses the centralized store module with auto-save and retry logic
 *
 * @param password - The password to store
 */
async function storeVaultPassword(password: string): Promise<void> {
    const store = await getSettingsStore();
    await safeSet(store, SETTINGS_KEYS.VAULT_PASSWORD, password);
    // Note: autoSave is enabled by default, so save() is called automatically
}

/**
 * Retrieve the vault password from the Tauri store
 * Uses the centralized store module with retry logic
 *
 * @returns The stored password or null if not found
 */
async function getStoredVaultPassword(): Promise<string | null> {
    const store = await getSettingsStore();
    const password = await safeGet<string>(store, SETTINGS_KEYS.VAULT_PASSWORD);
    return password ?? null;
}

/**
 * Check if a vault password is stored
 *
 * @returns Whether a password is stored
 */
export async function hasStoredVaultPassword(): Promise<boolean> {
    const password = await getStoredVaultPassword();
    return password !== null;
}

/**
 * Automatically initialize or unlock the Stronghold vault
 *
 * This function handles both first-time initialization and subsequent launches:
 * - First launch: Generates a secure password, creates the vault, and stores the password
 * - Subsequent launches: Retrieves the stored password and unlocks the vault
 *
 * @returns Promise that resolves when the vault is ready for use
 * @throws Error if initialization fails
 */
export async function autoInitializeVault(): Promise<void> {
    // Check if Stronghold is already initialized
    if (isStrongholdInitialized()) {
        return;
    }

    // Check if we have a stored password
    const storedPassword = await getStoredVaultPassword();

    if (storedPassword) {
        // Subsequent launch: unlock with stored password
        await initializeStronghold(storedPassword);
    } else {
        // First launch: generate password and create vault
        const password = generateVaultPassword();

        // Initialize Stronghold with the new password
        // This will create the vault file if it doesn't exist
        await initializeStronghold(password);

        // Store the password securely for future launches
        await storeVaultPassword(password);
    }
}

/**
 * Result of vault initialization
 */
export interface VaultInitResult {
    /** Whether initialization was successful */
    success: boolean;
    /** Whether this was a first-time initialization */
    isFirstLaunch: boolean;
    /** Error message if initialization failed */
    error?: string;
}

/**
 * Initialize the vault with detailed status reporting
 *
 * This is a higher-level wrapper around autoInitializeVault that provides
 * detailed status information for UI feedback.
 *
 * @returns Detailed initialization result
 */
export async function initializeVaultWithStatus(): Promise<VaultInitResult> {
    try {
        const passwordStored = await hasStoredVaultPassword();
        const status = await getVaultInitStatus(passwordStored);

        await autoInitializeVault();

        return {
            success: true,
            isFirstLaunch: status.isFirstLaunch,
        };
    } catch (error) {
        return {
            success: false,
            isFirstLaunch: false,
            error: error instanceof Error ? error.message : String(error),
        };
    }
}

/**
 * Reset the vault (for development/testing purposes)
 *
 * This clears the stored password. The vault file itself is not deleted,
 * but it will be inaccessible until the correct password is provided.
 * Use with caution - this can lead to data loss if the vault contains connections.
 */
export async function clearStoredVaultPassword(): Promise<void> {
    const store = await getSettingsStore();
    await safeDelete(store, SETTINGS_KEYS.VAULT_PASSWORD);
    // Note: autoSave is enabled by default, so save() is called automatically
}
