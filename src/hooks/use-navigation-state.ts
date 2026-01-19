/**
 * useNavigationState Hook
 *
 * React hook for persisting and restoring navigation state including:
 * - Current route/path
 * - Bucket view with specific prefix
 * - Scroll positions
 * - Per-bucket view preferences (sort, filters, page size)
 */

import { useEffect, useCallback, useRef } from 'react';
import { useLocation } from '@tanstack/react-router';
import {
    saveNavigationState,
    getNavigationState,
    clearNavigationState,
    saveScrollPosition,
    getScrollPosition,
    saveBucketViewPreferences,
    getBucketViewPreferences,
    type NavigationState,
    type BucketViewPreference,
    type BucketSortState,
} from '@/lib/store';

// Debounce delay for scroll position saves (ms)
const SCROLL_SAVE_DEBOUNCE = 150;

// Debounce delay for navigation state saves (ms)
const NAVIGATION_SAVE_DEBOUNCE = 100;

/**
 * Generate a unique route key for scroll position storage
 */
function getRouteKey(connectionId?: string, bucketName?: string, prefix?: string): string {
    if (!connectionId) return '/';
    if (!bucketName) return `/${connectionId}/buckets`;
    const prefixPart = prefix ? `?prefix=${encodeURIComponent(prefix)}` : '';
    return `/${connectionId}/buckets/${bucketName}${prefixPart}`;
}

/**
 * Convert search params object to query string
 */
function searchToString(search: Record<string, unknown>): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(search)) {
        if (value !== undefined && value !== null && value !== '') {
            params.set(key, String(value));
        }
    }
    const str = params.toString();
    return str ? `?${str}` : '';
}

/**
 * Parse route information from current location
 */
function parseRouteInfo(pathname: string, search: Record<string, unknown>): Partial<NavigationState> {
    const searchString = searchToString(search);

    // Match bucket view pattern: /{connectionId}/buckets/{bucketName}
    const bucketViewMatch = pathname.match(/^\/([^/]+)\/buckets\/([^/]+)$/);

    if (bucketViewMatch) {
        return {
            path: pathname + searchString,
            connectionId: bucketViewMatch[1],
            bucketName: bucketViewMatch[2],
            prefix: (search.prefix as string) || undefined,
        };
    }

    // Match bucket list pattern: /{connectionId}/buckets
    const bucketListMatch = pathname.match(/^\/([^/]+)\/buckets$/);
    if (bucketListMatch) {
        return {
            path: pathname,
            connectionId: bucketListMatch[1],
        };
    }

    // Default: just the path
    return {
        path: pathname + searchString,
    };
}

/**
 * Hook options
 */
export interface UseNavigationStateOptions {
    /** Whether to enable navigation state persistence */
    enabled?: boolean;
    /** Scroll container element ref for tracking scroll position */
    scrollContainerRef?: React.RefObject<HTMLElement | null>;
}

/**
 * Hook return type
 */
export interface UseNavigationStateReturn {
    /** Get the saved navigation state */
    getState: () => Promise<NavigationState | null>;
    /** Clear the saved navigation state */
    clearState: () => Promise<void>;
    /** Manually save current scroll position */
    saveCurrentScrollPosition: () => Promise<void>;
    /** Restore scroll position for current route */
    restoreScrollPosition: () => Promise<void>;
    /** Get bucket view preferences */
    getBucketPreferences: (connectionId: string, bucketName: string) => Promise<BucketViewPreference | undefined>;
    /** Save bucket view preferences */
    saveBucketPreferences: (connectionId: string, bucketName: string, preferences: Partial<BucketViewPreference>) => Promise<void>;
}

/**
 * React hook for managing navigation state persistence
 *
 * Features:
 * - Automatically saves navigation state on route changes
 * - Tracks and restores scroll positions per route
 * - Persists bucket view preferences (sort, filter, page size)
 *
 * @param options - Hook options
 * @returns Navigation state management functions
 */
export function useNavigationState(options: UseNavigationStateOptions = {}): UseNavigationStateReturn {
    const { enabled = true, scrollContainerRef } = options;

    const location = useLocation();

    // Refs for debouncing
    const scrollSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const navigationSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const lastSavedPathRef = useRef<string>('');

    // Save navigation state with debouncing
    const saveCurrentNavigationState = useCallback(async () => {
        if (!enabled) return;

        const searchObj = location.search as Record<string, unknown>;
        const routeInfo = parseRouteInfo(location.pathname, searchObj);
        const fullPath = routeInfo.path || location.pathname;

        // Skip if path hasn't changed
        if (fullPath === lastSavedPathRef.current) return;
        lastSavedPathRef.current = fullPath;

        const state: NavigationState = {
            ...routeInfo,
            path: fullPath,
            timestamp: Date.now(),
        };

        await saveNavigationState(state);
    }, [enabled, location.pathname, location.search]);

    // Debounced navigation state save
    const debouncedSaveNavigationState = useCallback(() => {
        if (navigationSaveTimeoutRef.current) {
            clearTimeout(navigationSaveTimeoutRef.current);
        }
        navigationSaveTimeoutRef.current = setTimeout(() => {
            saveCurrentNavigationState();
        }, NAVIGATION_SAVE_DEBOUNCE);
    }, [saveCurrentNavigationState]);

    // Save current scroll position
    const saveCurrentScrollPosition = useCallback(async () => {
        if (!enabled) return;

        const scrollElement = scrollContainerRef?.current;
        if (!scrollElement) return;

        const searchObj = location.search as Record<string, unknown>;
        const routeInfo = parseRouteInfo(location.pathname, searchObj);
        const routeKey = getRouteKey(routeInfo.connectionId, routeInfo.bucketName, routeInfo.prefix);
        const scrollTop = scrollElement.scrollTop;

        await saveScrollPosition(routeKey, scrollTop);
    }, [enabled, location.pathname, location.search, scrollContainerRef]);

    // Debounced scroll position save
    const debouncedSaveScrollPosition = useCallback(() => {
        if (scrollSaveTimeoutRef.current) {
            clearTimeout(scrollSaveTimeoutRef.current);
        }
        scrollSaveTimeoutRef.current = setTimeout(() => {
            saveCurrentScrollPosition();
        }, SCROLL_SAVE_DEBOUNCE);
    }, [saveCurrentScrollPosition]);

    // Restore scroll position for current route
    const restoreScrollPosition = useCallback(async () => {
        if (!enabled) return;

        const scrollElement = scrollContainerRef?.current;
        if (!scrollElement) return;

        const searchObj = location.search as Record<string, unknown>;
        const routeInfo = parseRouteInfo(location.pathname, searchObj);
        const routeKey = getRouteKey(routeInfo.connectionId, routeInfo.bucketName, routeInfo.prefix);
        const savedPosition = await getScrollPosition(routeKey);

        if (savedPosition > 0) {
            // Use requestAnimationFrame to ensure DOM is ready
            requestAnimationFrame(() => {
                scrollElement.scrollTop = savedPosition;
            });
        }
    }, [enabled, location.pathname, location.search, scrollContainerRef]);

    // Get bucket preferences
    const getBucketPreferences = useCallback(async (connectionId: string, bucketName: string): Promise<BucketViewPreference | undefined> => {
        return getBucketViewPreferences(connectionId, bucketName);
    }, []);

    // Save bucket preferences
    const saveBucketPreferences = useCallback(async (connectionId: string, bucketName: string, preferences: Partial<BucketViewPreference>): Promise<void> => {
        const existing = await getBucketViewPreferences(connectionId, bucketName);
        await saveBucketViewPreferences(connectionId, bucketName, {
            ...existing,
            ...preferences,
        });
    }, []);

    // Get navigation state
    const getState = useCallback(async (): Promise<NavigationState | null> => {
        return getNavigationState();
    }, []);

    // Clear navigation state
    const clearState = useCallback(async (): Promise<void> => {
        await clearNavigationState();
        lastSavedPathRef.current = '';
    }, []);

    // Save navigation state on route changes
    useEffect(() => {
        if (!enabled) return;
        debouncedSaveNavigationState();
    }, [enabled, debouncedSaveNavigationState, location.pathname, location.search]);

    // Set up scroll event listener
    useEffect(() => {
        if (!enabled) return;

        const scrollElement = scrollContainerRef?.current;
        if (!scrollElement) return;

        const handleScroll = () => {
            debouncedSaveScrollPosition();
        };

        scrollElement.addEventListener('scroll', handleScroll, { passive: true });

        return () => {
            scrollElement.removeEventListener('scroll', handleScroll);
            // Clear pending timeouts on cleanup
            if (scrollSaveTimeoutRef.current) {
                clearTimeout(scrollSaveTimeoutRef.current);
            }
        };
    }, [enabled, scrollContainerRef, debouncedSaveScrollPosition]);

    // Clean up navigation save timeout on unmount
    useEffect(() => {
        return () => {
            if (navigationSaveTimeoutRef.current) {
                clearTimeout(navigationSaveTimeoutRef.current);
            }
        };
    }, []);

    return {
        getState,
        clearState,
        saveCurrentScrollPosition,
        restoreScrollPosition,
        getBucketPreferences,
        saveBucketPreferences,
    };
}

/**
 * Hook for bucket-specific view preferences with auto-restore
 */
export interface UseBucketPreferencesOptions {
    connectionId: string;
    bucketName: string;
}

export interface UseBucketPreferencesReturn {
    /** Current sort state */
    sortState: BucketSortState | undefined;
    /** Save sort state */
    setSortState: (sort: BucketSortState) => Promise<void>;
    /** Current page size */
    pageSize: number | undefined;
    /** Save page size */
    setPageSize: (size: number) => Promise<void>;
    /** Whether preferences have been loaded */
    isLoaded: boolean;
    /** Load preferences (call on mount) */
    loadPreferences: () => Promise<BucketViewPreference | undefined>;
}
