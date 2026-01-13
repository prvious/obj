/**
 * Utilities for persisting the active connection ID using Tauri Store
 */

import { Store } from '@tauri-apps/plugin-store';

const ACTIVE_CONNECTION_KEY = 'active-connection-id';
let storeInstance: Store | null = null;

/**
 * Get or create the store instance
 */
async function getStore(): Promise<Store> {
    if (!storeInstance) {
        storeInstance = await Store.load('store.json');
    }
    return storeInstance;
}

/**
 * Save the active connection ID to Tauri Store
 */
export async function saveActiveConnection(connectionId: string): Promise<void> {
    try {
        const store = await getStore();
        await store.set(ACTIVE_CONNECTION_KEY, connectionId);
        await store.save();
    } catch (error) {
        console.error('Failed to save active connection:', error);
    }
}

/**
 * Get the saved active connection ID from Tauri Store
 */
export async function getActiveConnection(): Promise<string | null> {
    try {
        const store = await getStore();
        const value = await store.get<string>(ACTIVE_CONNECTION_KEY);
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
        const store = await getStore();
        await store.delete(ACTIVE_CONNECTION_KEY);
        await store.save();
    } catch (error) {
        console.error('Failed to clear active connection:', error);
    }
}
