/**
 * Bandwidth Settings Hook
 *
 * React hook for managing bandwidth throttling settings via Tauri IPC.
 */

import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useState } from 'react';

import type { BandwidthSettings, BandwidthSettingsResponse, EffectiveLimitsResponse } from '@/types/bandwidth';
import { DEFAULT_BANDWIDTH_SETTINGS } from '@/types/bandwidth';

interface UseBandwidthSettingsReturn {
    /** Current bandwidth settings */
    settings: BandwidthSettings;
    /** Whether settings are loading */
    isLoading: boolean;
    /** Error message if any */
    error: string | null;
    /** Update bandwidth settings */
    updateSettings: (settings: BandwidthSettings) => Promise<void>;
    /** Get effective limits (considering schedule) */
    getEffectiveLimits: () => Promise<EffectiveLimitsResponse>;
    /** Reload settings from backend */
    refresh: () => Promise<void>;
}

/**
 * Hook for managing bandwidth throttling settings
 */
export function useBandwidthSettings(): UseBandwidthSettingsReturn {
    const [settings, setSettings] = useState<BandwidthSettings>(DEFAULT_BANDWIDTH_SETTINGS);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadSettings = useCallback(async () => {
        try {
            setIsLoading(true);
            setError(null);
            const response = await invoke<BandwidthSettingsResponse>('get_bandwidth_settings');
            setSettings(response.settings);
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to load bandwidth settings';
            setError(message);
            console.error('Failed to load bandwidth settings:', err);
        } finally {
            setIsLoading(false);
        }
    }, []);

    const updateSettings = useCallback(async (newSettings: BandwidthSettings) => {
        try {
            setError(null);
            const response = await invoke<BandwidthSettingsResponse>('update_bandwidth_settings', {
                input: { settings: newSettings },
            });
            setSettings(response.settings);
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to update bandwidth settings';
            setError(message);
            console.error('Failed to update bandwidth settings:', err);
            throw err;
        }
    }, []);

    const getEffectiveLimits = useCallback(async (): Promise<EffectiveLimitsResponse> => {
        return invoke<EffectiveLimitsResponse>('get_effective_bandwidth_limits');
    }, []);

    const refresh = useCallback(async () => {
        await loadSettings();
    }, [loadSettings]);

    useEffect(() => {
        loadSettings();
    }, [loadSettings]);

    return {
        settings,
        isLoading,
        error,
        updateSettings,
        getEffectiveLimits,
        refresh,
    };
}
