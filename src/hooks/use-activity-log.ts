/**
 * Activity Log Hooks
 *
 * React hooks for interacting with the activity log feature.
 */

import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type { ActivityLogEntry, ActivityLogQuery, ActivityLogResponse, ActivityLogSettings, ActivityLogStats } from '@/types/activity-log';

/**
 * Initialize the activity log manager
 */
export async function initActivityLog(): Promise<void> {
    await invoke('init_activity_log');
}

/**
 * Add a new activity log entry
 */
export async function addActivityLogEntry(entry: ActivityLogEntry): Promise<string> {
    return await invoke<string>('add_activity_log_entry', { entry });
}

/**
 * Query activity log entries
 */
export async function queryActivityLog(query: ActivityLogQuery): Promise<ActivityLogResponse> {
    return await invoke<ActivityLogResponse>('query_activity_log', { query });
}

/**
 * Get activity log statistics
 */
export async function getActivityLogStats(): Promise<ActivityLogStats> {
    return await invoke<ActivityLogStats>('get_activity_log_stats');
}

/**
 * Get activity log settings
 */
export async function getActivityLogSettings(): Promise<ActivityLogSettings> {
    return await invoke<ActivityLogSettings>('get_activity_log_settings');
}

/**
 * Update activity log settings
 */
export async function updateActivityLogSettings(settings: ActivityLogSettings): Promise<void> {
    await invoke('update_activity_log_settings', { settings });
}

/**
 * Clear all activity log entries
 */
export async function clearActivityLog(): Promise<void> {
    await invoke('clear_activity_log');
}

/**
 * Clear activity log entries before a specific date
 */
export async function clearActivityLogBefore(beforeDate: string): Promise<number> {
    return await invoke<number>('clear_activity_log_before', { beforeDate });
}

/**
 * Export activity log entries as JSON
 */
export async function exportActivityLog(): Promise<string> {
    return await invoke<string>('export_activity_log');
}

/**
 * Complete an activity log entry
 */
export async function completeActivityLogEntry(entryId: string): Promise<void> {
    await invoke('complete_activity_log_entry', { entryId });
}

/**
 * Fail an activity log entry
 */
export async function failActivityLogEntry(entryId: string, errorMessage: string, errorCode?: string): Promise<void> {
    await invoke('fail_activity_log_entry', { entryId, errorMessage, errorCode });
}

/**
 * Subscribe to activity log updates
 */
export async function onActivityLogUpdate(callback: (stats: ActivityLogStats) => void): Promise<UnlistenFn> {
    return await listen<ActivityLogStats>('activity-log-update', (event) => {
        callback(event.payload);
    });
}

/**
 * Hook for managing activity log state
 */
export function useActivityLog(query?: ActivityLogQuery) {
    const [entries, setEntries] = useState<ActivityLogEntry[]>([]);
    const [totalCount, setTotalCount] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);

    const fetchEntries = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            const response = await queryActivityLog(query || {});
            setEntries(response.entries);
            setTotalCount(response.totalCount);
            setHasMore(response.hasMore);
        } catch (err) {
            setError(err instanceof Error ? err : new Error(String(err)));
        } finally {
            setLoading(false);
        }
    }, [query]);

    const loadMore = useCallback(async () => {
        if (!hasMore || loading) return;

        try {
            const response = await queryActivityLog({
                ...query,
                offset: entries.length,
            });
            setEntries((prev) => [...prev, ...response.entries]);
            setHasMore(response.hasMore);
        } catch (err) {
            setError(err instanceof Error ? err : new Error(String(err)));
        }
    }, [query, entries.length, hasMore, loading]);

    useEffect(() => {
        fetchEntries();
    }, [fetchEntries]);

    // Listen for updates
    useEffect(() => {
        let unsubscribe: UnlistenFn | undefined;

        const setupListener = async () => {
            unsubscribe = await onActivityLogUpdate(() => {
                fetchEntries();
            });
        };

        setupListener();

        return () => {
            unsubscribe?.();
        };
    }, [fetchEntries]);

    return {
        entries,
        totalCount,
        hasMore,
        loading,
        error,
        refresh: fetchEntries,
        loadMore,
    };
}

/**
 * Hook for activity log statistics
 */
export function useActivityLogStats() {
    const [stats, setStats] = useState<ActivityLogStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);

    const fetchStats = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            const data = await getActivityLogStats();
            setStats(data);
        } catch (err) {
            setError(err instanceof Error ? err : new Error(String(err)));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchStats();
    }, [fetchStats]);

    // Listen for updates
    useEffect(() => {
        let unsubscribe: UnlistenFn | undefined;

        const setupListener = async () => {
            unsubscribe = await onActivityLogUpdate((newStats) => {
                setStats(newStats);
            });
        };

        setupListener();

        return () => {
            unsubscribe?.();
        };
    }, []);

    return {
        stats,
        loading,
        error,
        refresh: fetchStats,
    };
}

/**
 * Hook for activity log settings
 */
export function useActivityLogSettings() {
    const [settings, setSettings] = useState<ActivityLogSettings | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);
    const [saving, setSaving] = useState(false);

    const fetchSettings = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            const data = await getActivityLogSettings();
            setSettings(data);
        } catch (err) {
            setError(err instanceof Error ? err : new Error(String(err)));
        } finally {
            setLoading(false);
        }
    }, []);

    const saveSettings = useCallback(async (newSettings: ActivityLogSettings) => {
        setSaving(true);
        setError(null);

        try {
            await updateActivityLogSettings(newSettings);
            setSettings(newSettings);
        } catch (err) {
            setError(err instanceof Error ? err : new Error(String(err)));
            throw err;
        } finally {
            setSaving(false);
        }
    }, []);

    useEffect(() => {
        fetchSettings();
    }, [fetchSettings]);

    return {
        settings,
        loading,
        error,
        saving,
        refresh: fetchSettings,
        saveSettings,
    };
}
