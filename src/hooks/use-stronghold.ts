/**
 * useStronghold Hook
 *
 * React hook for managing Stronghold vault state and automatic initialization
 */

import { useState, useEffect, useCallback } from 'react';

import { initializeVaultWithStatus, isStrongholdInitialized, closeStronghold, type VaultInitResult } from '@/types/stronghold';

/**
 * Stronghold state
 */
export interface StrongholdState {
    /** Whether the vault is currently being initialized */
    isInitializing: boolean;
    /** Whether the vault is ready for use */
    isReady: boolean;
    /** Whether this was a first-time initialization */
    isFirstLaunch: boolean;
    /** Error message if initialization failed */
    error: string | null;
}

/**
 * Stronghold hook return type
 */
export interface UseStrongholdReturn extends StrongholdState {
    /** Manually retry initialization if it failed */
    retry: () => Promise<void>;
    /** Check if Stronghold is currently initialized */
    checkInitialized: () => boolean;
}

/**
 * React hook for automatic Stronghold vault initialization
 *
 * This hook automatically initializes the Stronghold vault when the component mounts.
 * It handles both first-time initialization (generating a new password) and
 * subsequent launches (unlocking with the stored password).
 *
 * @returns Stronghold state and control functions
 *
 * @example
 * ```tsx
 * function App() {
 *   const { isInitializing, isReady, error, retry } = useStronghold();
 *
 *   if (isInitializing) {
 *     return <LoadingScreen message="Initializing secure storage..." />;
 *   }
 *
 *   if (error) {
 *     return <ErrorScreen message={error} onRetry={retry} />;
 *   }
 *
 *   if (!isReady) {
 *     return <LoadingScreen message="Preparing..." />;
 *   }
 *
 *   return <MainApp />;
 * }
 * ```
 */
export function useStronghold(): UseStrongholdReturn {
    const [state, setState] = useState<StrongholdState>({
        isInitializing: true,
        isReady: false,
        isFirstLaunch: false,
        error: null,
    });

    const initialize = useCallback(async () => {
        setState((prev) => ({
            ...prev,
            isInitializing: true,
            error: null,
        }));

        const result: VaultInitResult = await initializeVaultWithStatus();

        if (result.success) {
            setState({
                isInitializing: false,
                isReady: true,
                isFirstLaunch: result.isFirstLaunch,
                error: null,
            });
        } else {
            setState({
                isInitializing: false,
                isReady: false,
                isFirstLaunch: false,
                error: result.error ?? 'Unknown initialization error',
            });
        }
    }, []);

    const retry = useCallback(async () => {
        // Close any existing Stronghold connection before retrying
        await closeStronghold();
        await initialize();
    }, [initialize]);

    const checkInitialized = useCallback(() => {
        return isStrongholdInitialized();
    }, []);

    // Auto-initialize on mount
    useEffect(() => {
        initialize();

        // Cleanup on unmount
        return () => {
            // Note: We don't close Stronghold on unmount to allow it to persist
            // across component re-renders. The vault will be closed when the app exits.
        };
    }, [initialize]);

    return {
        ...state,
        retry,
        checkInitialized,
    };
}

/**
 * Simplified hook for just checking if Stronghold is ready
 *
 * Use this when you only need to check the ready state without
 * the full initialization logic (e.g., in child components).
 *
 * @returns Whether Stronghold is currently initialized
 */
export function useStrongholdReady(): boolean {
    const [isReady, setIsReady] = useState(isStrongholdInitialized);

    useEffect(() => {
        // Check periodically in case initialization completes
        const interval = setInterval(() => {
            setIsReady(isStrongholdInitialized());
        }, 100);

        return () => clearInterval(interval);
    }, []);

    return isReady;
}

export default useStronghold;
