/**
 * Settings Hook
 *
 * React hook for managing application settings with real-time updates.
 */

import { invoke } from '@tauri-apps/api/core';
import { useState, useEffect, useCallback } from 'react';
import { useStore } from '@nanostores/react';
import { atom } from 'nanostores';

import type { AppSettings } from '@/types/settings';
import type { BandwidthSettings } from '@/types/bandwidth';
import { DEFAULT_SETTINGS } from '@/types/settings';
import {
    loadSettings,
    saveSettings,
    saveSettingsSection,
    resetSettings as resetStoredSettings,
    exportSettings,
    downloadSettingsAsFile,
    importSettingsFromFile,
} from '@/lib/settings-storage';

/**
 * Global settings store using nanostores for reactivity
 */
export const settingsStore = atom<AppSettings>(DEFAULT_SETTINGS);

/**
 * Initialize settings from storage
 */
let initialized = false;

function initializeSettings() {
    if (initialized) return;
    initialized = true;

    const stored = loadSettings();
    settingsStore.set(stored);

    // Sync bandwidth settings to Rust backend on init
    syncBandwidthToBackend(stored);
}

/**
 * Sync bandwidth settings from frontend to Rust backend
 */
async function syncBandwidthToBackend(settings: AppSettings) {
    try {
        // Convert frontend transfer settings to backend bandwidth settings
        const bandwidthSettings: BandwidthSettings = {
            enabled: settings.transfers.bandwidthThrottlingEnabled,
            uploadLimit: settings.transfers.uploadSpeedLimit,
            downloadLimit: settings.transfers.downloadSpeedLimit,
            burstEnabled: true, // Default
            burstMultiplier: 1.5, // Default
            schedule: {
                enabled: false, // Scheduling is controlled separately
                timeRange: { startHour: 9, startMinute: 0, endHour: 17, endMinute: 0 },
                days: {
                    monday: true,
                    tuesday: true,
                    wednesday: true,
                    thursday: true,
                    friday: true,
                    saturday: false,
                    sunday: false,
                },
                uploadLimit: 5 * 1024 * 1024,
                downloadLimit: 5 * 1024 * 1024,
            },
        };

        await invoke('update_bandwidth_settings', {
            input: { settings: bandwidthSettings },
        });
    } catch (error) {
        console.error('Failed to sync bandwidth settings to backend:', error);
    }
}

/**
 * Hook to access and modify application settings
 */
export function useSettings() {
    const settings = useStore(settingsStore);
    const [isLoading, setIsLoading] = useState(!initialized);

    // Initialize on first use
    useEffect(() => {
        if (!initialized) {
            initializeSettings();
            setIsLoading(false);
        }
    }, []);

    /**
     * Update the entire settings object
     */
    const updateSettings = useCallback((newSettings: AppSettings) => {
        settingsStore.set(newSettings);
        saveSettings(newSettings);
        // Sync bandwidth settings to backend
        syncBandwidthToBackend(newSettings);
    }, []);

    /**
     * Update a specific section of settings
     */
    const updateSection = useCallback(<K extends keyof AppSettings>(section: K, value: AppSettings[K]) => {
        const newSettings = {
            ...settingsStore.get(),
            [section]: value,
        };
        settingsStore.set(newSettings);
        saveSettingsSection(section, value);
        // Sync bandwidth settings to backend when transfer settings change
        if (section === 'transfers') {
            syncBandwidthToBackend(newSettings);
        }
    }, []);

    /**
     * Update a single setting within a section
     */
    const updateSetting = useCallback(<K extends keyof AppSettings, S extends keyof AppSettings[K]>(section: K, key: S, value: AppSettings[K][S]) => {
        const currentSettings = settingsStore.get();
        const newSectionValue = {
            ...currentSettings[section],
            [key]: value,
        };
        const newSettings = {
            ...currentSettings,
            [section]: newSectionValue,
        };
        settingsStore.set(newSettings);
        saveSettings(newSettings);
        // Sync bandwidth settings to backend when transfer settings change
        if (section === 'transfers') {
            syncBandwidthToBackend(newSettings);
        }
    }, []);

    /**
     * Reset all settings to defaults
     */
    const resetAllSettings = useCallback(() => {
        resetStoredSettings();
        settingsStore.set(DEFAULT_SETTINGS);
    }, []);

    /**
     * Export current settings
     */
    const exportCurrentSettings = useCallback(() => {
        return exportSettings();
    }, []);

    /**
     * Download settings as a file
     */
    const downloadSettings = useCallback(() => {
        downloadSettingsAsFile();
    }, []);

    /**
     * Import settings from a file
     */
    const importFromFile = useCallback(async (file: File) => {
        const imported = await importSettingsFromFile(file);
        settingsStore.set(imported);
        return imported;
    }, []);

    return {
        settings,
        isLoading,
        updateSettings,
        updateSection,
        updateSetting,
        resetAllSettings,
        exportCurrentSettings,
        downloadSettings,
        importFromFile,
    };
}
