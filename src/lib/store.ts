/**
 * Tauri Store Module
 *
 * Provides a centralized interface for Tauri Store plugin with:
 * - Auto-persist on state changes (configurable debounce)
 * - State loading on app startup
 * - Error handling with retry logic
 * - Store file location in app data directory
 */

import { load, type Store } from '@tauri-apps/plugin-store';

/**
 * Store configuration options
 */
export interface StoreConfig {
    /** Enable auto-save on changes. Set to false to disable, or a number for custom debounce delay in ms */
    autoSave?: boolean | number;
    /** Maximum retry attempts for failed operations */
    maxRetries?: number;
    /** Delay between retry attempts in ms */
    retryDelay?: number;
}

/**
 * Default store configuration
 */
const DEFAULT_CONFIG: Required<StoreConfig> = {
    autoSave: 100, // Auto-save with 100ms debounce (Tauri Store default)
    maxRetries: 3,
    retryDelay: 500,
};

/**
 * Store file names for the application
 * All store files are automatically saved to the app data directory by Tauri
 */
export const STORE_FILES = {
    /** Application settings and preferences */
    SETTINGS: 'obj-settings.json',
    /** Application state (active connection, view preferences, etc.) */
    APP_STATE: 'obj-app-state.json',
} as const;

/**
 * Keys for app state store
 */
export const APP_STATE_KEYS = {
    /** ID of the currently active connection */
    ACTIVE_CONNECTION_ID: 'active-connection-id',
    /** Current view (connections or buckets) */
    CURRENT_VIEW: 'current-view',
    /** User preferences */
    PREFERENCES: 'preferences',
    /** Navigation state for session restoration */
    NAVIGATION_STATE: 'navigation-state',
    /** Scroll positions per route */
    SCROLL_POSITIONS: 'scroll-positions',
    /** Per-bucket view preferences (filters, sort, etc.) */
    BUCKET_VIEW_PREFERENCES: 'bucket-view-preferences',
} as const;

/**
 * Keys for settings store
 */
export const SETTINGS_KEYS = {
    /** Vault password for Stronghold */
    VAULT_PASSWORD: 'vault-password',
    /** Theme preference */
    THEME: 'theme',
} as const;

/**
 * User preferences stored in app state
 */
export interface UserPreferences {
    /** Preferred theme */
    theme?: 'light' | 'dark' | 'system';
    /** Show hidden files in bucket view */
    showHiddenFiles?: boolean;
    /** Default region for new buckets */
    defaultRegion?: string;
}

/**
 * Navigation state for session restoration
 */
export interface NavigationState {
    /** The last visited route path */
    path: string;
    /** Connection ID if in bucket view */
    connectionId?: string;
    /** Bucket name if viewing a bucket */
    bucketName?: string;
    /** Current prefix/folder path in bucket */
    prefix?: string;
    /** Timestamp of last navigation */
    timestamp: number;
}

/**
 * Scroll positions per route (keyed by route path)
 */
export interface ScrollPositions {
    [routePath: string]: number;
}

/**
 * Sort state for bucket view
 */
export interface BucketSortState {
    column: 'name' | 'size' | 'lastModified' | 'storageClass';
    direction: 'asc' | 'desc';
}

/**
 * View preferences for a specific bucket
 */
export interface BucketViewPreference {
    /** Sort preferences */
    sort?: BucketSortState;
    /** Page size preference */
    pageSize?: number;
    /** Active filter preset ID */
    activeFilterPresetId?: string;
    /** Last visited prefix/folder */
    lastPrefix?: string;
    /** Scroll position */
    scrollPosition?: number;
}

/**
 * Per-bucket view preferences (keyed by connectionId:bucketName)
 */
export interface BucketViewPreferences {
    [bucketKey: string]: BucketViewPreference;
}

/**
 * Error types for store operations
 */
export type StoreErrorType = 'LOAD_FAILED' | 'SAVE_FAILED' | 'GET_FAILED' | 'SET_FAILED' | 'DELETE_FAILED' | 'RETRY_EXHAUSTED';

/**
 * Store operation error
 */
export class StoreError extends Error {
    constructor(
        public readonly type: StoreErrorType,
        message: string,
        public readonly cause?: unknown,
    ) {
        super(message);
        this.name = 'StoreError';
    }
}

/**
 * Sleep utility for retry delays
 */
function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry wrapper for async operations
 *
 * @param operation - The async operation to retry
 * @param maxRetries - Maximum number of retry attempts
 * @param delay - Delay between retries in ms
 * @param _errorType - Error type to use if all retries fail (used for context)
 * @returns The result of the operation
 * @throws StoreError if all retries are exhausted
 */
async function withRetry<T>(operation: () => Promise<T>, maxRetries: number, delay: number, _errorType: StoreErrorType): Promise<T> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            return await operation();
        } catch (error) {
            lastError = error;
            console.warn(`Store operation failed (attempt ${attempt}/${maxRetries}):`, error);

            if (attempt < maxRetries) {
                await sleep(delay);
            }
        }
    }

    throw new StoreError('RETRY_EXHAUSTED', `Operation failed after ${maxRetries} attempts`, lastError);
}

/**
 * Store manager singleton instances
 */
const storeInstances: Map<string, Store> = new Map();

/**
 * Get or create a store instance with the specified configuration
 *
 * @param filename - Store filename (automatically saved to app data directory)
 * @param config - Store configuration options
 * @returns The store instance
 */
export async function getStore(filename: string, config: StoreConfig = {}): Promise<Store> {
    // Check if we already have an instance
    const existing = storeInstances.get(filename);
    if (existing) {
        return existing;
    }

    const mergedConfig = { ...DEFAULT_CONFIG, ...config };

    try {
        // Load or create the store with auto-save configuration
        // The `defaults` property is required by StoreOptions
        const store = await withRetry(
            () =>
                load(filename, {
                    defaults: {},
                    autoSave: mergedConfig.autoSave,
                }),
            mergedConfig.maxRetries,
            mergedConfig.retryDelay,
            'LOAD_FAILED',
        );

        storeInstances.set(filename, store);
        return store;
    } catch (error) {
        if (error instanceof StoreError) {
            throw error;
        }
        throw new StoreError('LOAD_FAILED', `Failed to load store: ${filename}`, error);
    }
}

/**
 * Get the settings store (used for vault password, theme, etc.)
 *
 * @param config - Optional configuration overrides
 * @returns The settings store instance
 */
export async function getSettingsStore(config?: StoreConfig): Promise<Store> {
    return getStore(STORE_FILES.SETTINGS, config);
}

/**
 * Get the app state store (used for active connection, view state, etc.)
 *
 * @param config - Optional configuration overrides
 * @returns The app state store instance
 */
export async function getAppStateStore(config?: StoreConfig): Promise<Store> {
    return getStore(STORE_FILES.APP_STATE, config);
}

/**
 * Safe get operation with retry logic
 *
 * @param store - The store instance
 * @param key - The key to get
 * @param config - Optional configuration for retry behavior
 * @returns The value or undefined if not found
 */
export async function safeGet<T>(store: Store, key: string, config: Pick<StoreConfig, 'maxRetries' | 'retryDelay'> = {}): Promise<T | undefined> {
    const mergedConfig = { ...DEFAULT_CONFIG, ...config };

    return withRetry(() => store.get<T>(key), mergedConfig.maxRetries, mergedConfig.retryDelay, 'GET_FAILED');
}

/**
 * Safe set operation with retry logic
 * Note: If autoSave is enabled, changes are automatically persisted
 *
 * @param store - The store instance
 * @param key - The key to set
 * @param value - The value to store
 * @param config - Optional configuration for retry behavior
 */
export async function safeSet<T>(store: Store, key: string, value: T, config: Pick<StoreConfig, 'maxRetries' | 'retryDelay'> = {}): Promise<void> {
    const mergedConfig = { ...DEFAULT_CONFIG, ...config };

    await withRetry(() => store.set(key, value), mergedConfig.maxRetries, mergedConfig.retryDelay, 'SET_FAILED');
}

/**
 * Safe delete operation with retry logic
 *
 * @param store - The store instance
 * @param key - The key to delete
 * @param config - Optional configuration for retry behavior
 * @returns True if the key was deleted, false if it didn't exist
 */
export async function safeDelete(store: Store, key: string, config: Pick<StoreConfig, 'maxRetries' | 'retryDelay'> = {}): Promise<boolean> {
    const mergedConfig = { ...DEFAULT_CONFIG, ...config };

    return withRetry(() => store.delete(key), mergedConfig.maxRetries, mergedConfig.retryDelay, 'DELETE_FAILED');
}

/**
 * Safe save operation with retry logic
 * Use this when autoSave is disabled and you need manual persistence
 *
 * @param store - The store instance
 * @param config - Optional configuration for retry behavior
 */
export async function safeSave(store: Store, config: Pick<StoreConfig, 'maxRetries' | 'retryDelay'> = {}): Promise<void> {
    const mergedConfig = { ...DEFAULT_CONFIG, ...config };

    await withRetry(() => store.save(), mergedConfig.maxRetries, mergedConfig.retryDelay, 'SAVE_FAILED');
}

/**
 * Close and remove a store instance
 *
 * @param filename - Store filename to close
 */
export async function closeStore(filename: string): Promise<void> {
    const store = storeInstances.get(filename);
    if (store) {
        try {
            await store.close();
        } catch (error) {
            console.warn(`Error closing store ${filename}:`, error);
        }
        storeInstances.delete(filename);
    }
}

/**
 * Close all store instances
 */
export async function closeAllStores(): Promise<void> {
    const filenames = Array.from(storeInstances.keys());
    await Promise.all(filenames.map(closeStore));
}

// ============================================================================
// High-level App State API
// ============================================================================

/**
 * Load app state on startup
 *
 * @returns The loaded app state with defaults for missing values
 */
export async function loadAppState(): Promise<{
    activeConnectionId: string | null;
    currentView: 'connections' | 'buckets';
    preferences: UserPreferences;
}> {
    const store = await getAppStateStore();

    const [activeConnectionId, currentView, preferences] = await Promise.all([
        safeGet<string>(store, APP_STATE_KEYS.ACTIVE_CONNECTION_ID),
        safeGet<'connections' | 'buckets'>(store, APP_STATE_KEYS.CURRENT_VIEW),
        safeGet<UserPreferences>(store, APP_STATE_KEYS.PREFERENCES),
    ]);

    return {
        activeConnectionId: activeConnectionId ?? null,
        currentView: currentView ?? 'connections',
        preferences: preferences ?? {},
    };
}

/**
 * Save active connection ID
 *
 * @param connectionId - The connection ID to save, or null to clear
 */
export async function saveActiveConnectionId(connectionId: string | null): Promise<void> {
    const store = await getAppStateStore();

    if (connectionId === null) {
        await safeDelete(store, APP_STATE_KEYS.ACTIVE_CONNECTION_ID);
    } else {
        await safeSet(store, APP_STATE_KEYS.ACTIVE_CONNECTION_ID, connectionId);
    }
}

/**
 * Save current view
 *
 * @param view - The current view to save
 */
export async function saveCurrentView(view: 'connections' | 'buckets'): Promise<void> {
    const store = await getAppStateStore();
    await safeSet(store, APP_STATE_KEYS.CURRENT_VIEW, view);
}

/**
 * Save user preferences
 *
 * @param preferences - The preferences to save
 */
export async function savePreferences(preferences: UserPreferences): Promise<void> {
    const store = await getAppStateStore();
    await safeSet(store, APP_STATE_KEYS.PREFERENCES, preferences);
}

/**
 * Subscribe to changes on a specific key in the app state store
 *
 * @param key - The key to watch
 * @param callback - Callback when the value changes
 * @returns Unsubscribe function
 */
export async function onAppStateChange<T>(key: string, callback: (key: string, value: T | null) => void): Promise<() => void> {
    const store = await getAppStateStore();
    return store.onKeyChange<T>(key, (value) => callback(key, value ?? null));
}

/**
 * Subscribe to all changes in the app state store
 *
 * @param callback - Callback when any value changes
 * @returns Unsubscribe function
 */
export async function onAnyAppStateChange(callback: (key: string, value: unknown) => void): Promise<() => void> {
    const store = await getAppStateStore();
    return store.onChange((key, value) => callback(key, value));
}

// ============================================================================
// Navigation State API
// ============================================================================

/**
 * Save navigation state for session restoration
 *
 * @param state - The navigation state to save
 */
export async function saveNavigationState(state: NavigationState): Promise<void> {
    const store = await getAppStateStore();
    await safeSet(store, APP_STATE_KEYS.NAVIGATION_STATE, state);
}

/**
 * Get saved navigation state
 *
 * @returns The saved navigation state or null
 */
export async function getNavigationState(): Promise<NavigationState | null> {
    try {
        const store = await getAppStateStore();
        const state = await safeGet<NavigationState>(store, APP_STATE_KEYS.NAVIGATION_STATE);
        return state ?? null;
    } catch (error) {
        console.error('Failed to get navigation state:', error);
        return null;
    }
}

/**
 * Clear saved navigation state
 */
export async function clearNavigationState(): Promise<void> {
    try {
        const store = await getAppStateStore();
        await safeDelete(store, APP_STATE_KEYS.NAVIGATION_STATE);
    } catch (error) {
        console.error('Failed to clear navigation state:', error);
    }
}

// ============================================================================
// Scroll Position API
// ============================================================================

/**
 * Save scroll position for a specific route
 *
 * @param routePath - The route path (e.g., "/conn123/buckets/my-bucket?prefix=folder/")
 * @param position - The scroll position in pixels
 */
export async function saveScrollPosition(routePath: string, position: number): Promise<void> {
    const store = await getAppStateStore();
    const positions = (await safeGet<ScrollPositions>(store, APP_STATE_KEYS.SCROLL_POSITIONS)) ?? {};
    positions[routePath] = position;
    await safeSet(store, APP_STATE_KEYS.SCROLL_POSITIONS, positions);
}

/**
 * Get saved scroll position for a specific route
 *
 * @param routePath - The route path
 * @returns The saved scroll position or 0
 */
export async function getScrollPosition(routePath: string): Promise<number> {
    try {
        const store = await getAppStateStore();
        const positions = await safeGet<ScrollPositions>(store, APP_STATE_KEYS.SCROLL_POSITIONS);
        return positions?.[routePath] ?? 0;
    } catch (error) {
        console.error('Failed to get scroll position:', error);
        return 0;
    }
}

/**
 * Clear all scroll positions
 */
export async function clearScrollPositions(): Promise<void> {
    try {
        const store = await getAppStateStore();
        await safeDelete(store, APP_STATE_KEYS.SCROLL_POSITIONS);
    } catch (error) {
        console.error('Failed to clear scroll positions:', error);
    }
}

// ============================================================================
// Bucket View Preferences API
// ============================================================================

/**
 * Generate a unique key for bucket view preferences
 */
export function getBucketKey(connectionId: string, bucketName: string): string {
    return `${connectionId}:${bucketName}`;
}

/**
 * Save view preferences for a specific bucket
 *
 * @param connectionId - The connection ID
 * @param bucketName - The bucket name
 * @param preferences - The view preferences to save
 */
export async function saveBucketViewPreferences(connectionId: string, bucketName: string, preferences: BucketViewPreference): Promise<void> {
    const store = await getAppStateStore();
    const allPreferences = (await safeGet<BucketViewPreferences>(store, APP_STATE_KEYS.BUCKET_VIEW_PREFERENCES)) ?? {};
    const key = getBucketKey(connectionId, bucketName);
    allPreferences[key] = { ...allPreferences[key], ...preferences };
    await safeSet(store, APP_STATE_KEYS.BUCKET_VIEW_PREFERENCES, allPreferences);
}

/**
 * Get view preferences for a specific bucket
 *
 * @param connectionId - The connection ID
 * @param bucketName - The bucket name
 * @returns The saved view preferences or undefined
 */
export async function getBucketViewPreferences(connectionId: string, bucketName: string): Promise<BucketViewPreference | undefined> {
    try {
        const store = await getAppStateStore();
        const allPreferences = await safeGet<BucketViewPreferences>(store, APP_STATE_KEYS.BUCKET_VIEW_PREFERENCES);
        const key = getBucketKey(connectionId, bucketName);
        return allPreferences?.[key];
    } catch (error) {
        console.error('Failed to get bucket view preferences:', error);
        return undefined;
    }
}

/**
 * Clear view preferences for a specific bucket
 *
 * @param connectionId - The connection ID
 * @param bucketName - The bucket name
 */
export async function clearBucketViewPreferences(connectionId: string, bucketName: string): Promise<void> {
    try {
        const store = await getAppStateStore();
        const allPreferences = (await safeGet<BucketViewPreferences>(store, APP_STATE_KEYS.BUCKET_VIEW_PREFERENCES)) ?? {};
        const key = getBucketKey(connectionId, bucketName);
        delete allPreferences[key];
        await safeSet(store, APP_STATE_KEYS.BUCKET_VIEW_PREFERENCES, allPreferences);
    } catch (error) {
        console.error('Failed to clear bucket view preferences:', error);
    }
}

/**
 * Clear all bucket view preferences
 */
export async function clearAllBucketViewPreferences(): Promise<void> {
    try {
        const store = await getAppStateStore();
        await safeDelete(store, APP_STATE_KEYS.BUCKET_VIEW_PREFERENCES);
    } catch (error) {
        console.error('Failed to clear all bucket view preferences:', error);
    }
}
