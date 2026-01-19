/**
 * Utilities for persisting the active connection ID using Tauri Store
 */

import { getAppStateStore, APP_STATE_KEYS, safeSet, safeGet, safeDelete } from './store';

/**
 * Save the active connection ID to Tauri Store
 * Uses auto-save, so no manual save() call needed
 */
export async function saveActiveConnection(connectionId: string): Promise<void> {
    const store = await getAppStateStore();
    await safeSet(store, APP_STATE_KEYS.ACTIVE_CONNECTION_ID, connectionId);
}

/**
 * Get the saved active connection ID from Tauri Store
 */
export async function getActiveConnection(): Promise<string | null> {
    try {
        const store = await getAppStateStore();
        const value = await safeGet<string>(store, APP_STATE_KEYS.ACTIVE_CONNECTION_ID);
        return value ?? null;
    } catch (error) {
        console.error('Failed to get active connection:', error);
        return null;
    }
}

/**
 * Clear the saved active connection ID
 */
export async function clearActiveConnection(): Promise<void> {
    try {
        const store = await getAppStateStore();
        await safeDelete(store, APP_STATE_KEYS.ACTIVE_CONNECTION_ID);
    } catch (error) {
        console.error('Failed to clear active connection:', error);
        // Don't throw on clear failures - just log
    }
}
