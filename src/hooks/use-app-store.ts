/**
 * useAppStore Hook
 *
 * React hook for managing application state persistence with Tauri Store.
 * Provides automatic state loading on startup and persistence on changes.
 */

import { useState, useEffect, useCallback, useRef } from 'react';

import { loadAppState, saveActiveConnectionId, saveCurrentView, savePreferences, onAnyAppStateChange, type UserPreferences, StoreError } from '@/lib/store';

/**
 * App store state
 */
export interface AppStoreState {
    /** ID of the currently active connection */
    activeConnectionId: string | null;
    /** Current view */
    currentView: 'connections' | 'buckets';
    /** User preferences */
    preferences: UserPreferences;
}

/**
 * App store loading state
 */
export interface AppStoreStatus {
    /** Whether the store is currently loading */
    isLoading: boolean;
    /** Whether the store has been successfully loaded */
    isLoaded: boolean;
    /** Error that occurred during loading or saving */
    error: StoreError | null;
}

/**
 * App store actions
 */
export interface AppStoreActions {
    /** Set the active connection ID */
    setActiveConnectionId: (id: string | null) => Promise<void>;
    /** Set the current view */
    setCurrentView: (view: 'connections' | 'buckets') => Promise<void>;
    /** Update user preferences */
    updatePreferences: (preferences: Partial<UserPreferences>) => Promise<void>;
    /** Retry loading the store after an error */
    retry: () => Promise<void>;
}

/**
 * Hook return type
 */
export interface UseAppStoreReturn extends AppStoreState, AppStoreStatus, AppStoreActions {}

/**
 * React hook for managing app state with Tauri Store
 *
 * Features:
 * - Loads state from disk on mount
 * - Auto-saves state changes (via Tauri Store's autoSave)
 * - Provides error handling with retry capability
 * - Subscribes to external state changes
 *
 * @returns App store state, status, and actions
 *
 * @example
 * ```tsx
 * function App() {
 *   const {
 *     activeConnectionId,
 *     currentView,
 *     isLoading,
 *     error,
 *     setActiveConnectionId,
 *     setCurrentView,
 *   } = useAppStore();
 *
 *   if (isLoading) {
 *     return <LoadingScreen />;
 *   }
 *
 *   if (error) {
 *     return <ErrorScreen error={error} />;
 *   }
 *
 *   // Use state and actions...
 * }
 * ```
 */
export function useAppStore(): UseAppStoreReturn {
    const [state, setState] = useState<AppStoreState>({
        activeConnectionId: null,
        currentView: 'connections',
        preferences: {},
    });

    const [status, setStatus] = useState<AppStoreStatus>({
        isLoading: true,
        isLoaded: false,
        error: null,
    });

    // Track if we're currently saving to prevent loops
    const isSaving = useRef(false);

    // Load state from store
    const loadState = useCallback(async () => {
        setStatus((prev) => ({ ...prev, isLoading: true, error: null }));

        try {
            const loadedState = await loadAppState();
            setState({
                activeConnectionId: loadedState.activeConnectionId,
                currentView: loadedState.currentView,
                preferences: loadedState.preferences,
            });
            setStatus({ isLoading: false, isLoaded: true, error: null });
        } catch (error) {
            const storeError = error instanceof StoreError ? error : new StoreError('LOAD_FAILED', 'Failed to load app state', error);

            console.error('Failed to load app state:', error);
            setStatus({ isLoading: false, isLoaded: false, error: storeError });
        }
    }, []);

    // Set active connection ID with persistence
    const setActiveConnectionId = useCallback(async (id: string | null) => {
        isSaving.current = true;
        try {
            await saveActiveConnectionId(id);
            setState((prev) => ({ ...prev, activeConnectionId: id }));
        } catch (error) {
            console.error('Failed to save active connection ID:', error);
            throw error;
        } finally {
            isSaving.current = false;
        }
    }, []);

    // Set current view with persistence
    const setCurrentView = useCallback(async (view: 'connections' | 'buckets') => {
        isSaving.current = true;
        try {
            await saveCurrentView(view);
            setState((prev) => ({ ...prev, currentView: view }));
        } catch (error) {
            console.error('Failed to save current view:', error);
            throw error;
        } finally {
            isSaving.current = false;
        }
    }, []);

    // Update preferences with persistence
    const updatePreferences = useCallback(
        async (updates: Partial<UserPreferences>) => {
            isSaving.current = true;
            try {
                const newPreferences = { ...state.preferences, ...updates };
                await savePreferences(newPreferences);
                setState((prev) => ({ ...prev, preferences: newPreferences }));
            } catch (error) {
                console.error('Failed to save preferences:', error);
                throw error;
            } finally {
                isSaving.current = false;
            }
        },
        [state.preferences],
    );

    // Retry loading state
    const retry = useCallback(async () => {
        await loadState();
    }, [loadState]);

    // Load state on mount
    useEffect(() => {
        loadState();
    }, [loadState]);

    // Subscribe to external changes (e.g., from another window)
    useEffect(() => {
        let unsubscribe: (() => void) | undefined;

        const setupSubscription = async () => {
            try {
                unsubscribe = await onAnyAppStateChange((key, value) => {
                    // Only update if we're not the ones who made the change
                    if (!isSaving.current) {
                        setState((prev) => {
                            switch (key) {
                                case 'active-connection-id':
                                    return {
                                        ...prev,
                                        activeConnectionId: (value as string) ?? null,
                                    };
                                case 'current-view':
                                    return {
                                        ...prev,
                                        currentView: (value as 'connections' | 'buckets') ?? 'connections',
                                    };
                                case 'preferences':
                                    return {
                                        ...prev,
                                        preferences: (value as UserPreferences) ?? {},
                                    };
                                default:
                                    return prev;
                            }
                        });
                    }
                });
            } catch (error) {
                console.warn('Failed to subscribe to store changes:', error);
            }
        };

        setupSubscription();

        return () => {
            unsubscribe?.();
        };
    }, []);

    return {
        ...state,
        ...status,
        setActiveConnectionId,
        setCurrentView,
        updatePreferences,
        retry,
    };
}

export default useAppStore;
