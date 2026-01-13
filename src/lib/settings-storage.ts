/**
 * Settings Storage Module
 *
 * Handles persistence of application settings using localStorage.
 * Provides utilities for loading, saving, exporting, and importing settings.
 */

import type { AppSettings, SettingsExport } from '@/types/settings';
import { DEFAULT_SETTINGS, SETTINGS_VERSION } from '@/types/settings';

const SETTINGS_STORAGE_KEY = 'obj-app-settings';

/**
 * Deep merge utility for settings objects
 */
function deepMerge(target: AppSettings, source: Partial<AppSettings>): AppSettings {
    return {
        appearance: { ...target.appearance, ...source.appearance },
        transfers: { ...target.transfers, ...source.transfers },
        security: { ...target.security, ...source.security },
        advanced: { ...target.advanced, ...source.advanced },
    };
}

/**
 * Load settings from localStorage
 *
 * @returns The loaded settings merged with defaults
 */
export function loadSettings(): AppSettings {
    try {
        const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (!stored) {
            return DEFAULT_SETTINGS;
        }

        const parsed = JSON.parse(stored) as Partial<AppSettings>;
        return deepMerge(DEFAULT_SETTINGS, parsed);
    } catch (error) {
        console.error('Failed to load settings:', error);
        return DEFAULT_SETTINGS;
    }
}

/**
 * Save settings to localStorage
 *
 * @param settings - The settings to save
 */
export function saveSettings(settings: AppSettings): void {
    try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch (error) {
        console.error('Failed to save settings:', error);
        throw new Error('Failed to save settings');
    }
}

/**
 * Save a specific section of settings
 *
 * @param section - The section key to update
 * @param value - The new value for the section
 */
export function saveSettingsSection<K extends keyof AppSettings>(section: K, value: AppSettings[K]): void {
    const currentSettings = loadSettings();
    const updatedSettings = {
        ...currentSettings,
        [section]: value,
    };
    saveSettings(updatedSettings);
}

/**
 * Reset settings to defaults
 */
export function resetSettings(): void {
    try {
        localStorage.removeItem(SETTINGS_STORAGE_KEY);
    } catch (error) {
        console.error('Failed to reset settings:', error);
        throw new Error('Failed to reset settings');
    }
}

/**
 * Export settings as a JSON object
 *
 * @returns The settings export object
 */
export function exportSettings(): SettingsExport {
    const settings = loadSettings();
    return {
        version: SETTINGS_VERSION,
        exportedAt: new Date().toISOString(),
        settings,
    };
}

/**
 * Export settings as a downloadable JSON file
 */
export function downloadSettingsAsFile(): void {
    const exportData = exportSettings();
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `obj-settings-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

/**
 * Validate imported settings structure
 *
 * @param data - The data to validate
 * @returns Whether the data is a valid settings export
 */
function isValidSettingsExport(data: unknown): data is SettingsExport {
    if (!data || typeof data !== 'object') {
        return false;
    }

    const obj = data as Record<string, unknown>;

    if (typeof obj.version !== 'string') {
        return false;
    }

    if (typeof obj.exportedAt !== 'string') {
        return false;
    }

    if (!obj.settings || typeof obj.settings !== 'object') {
        return false;
    }

    const settings = obj.settings as Record<string, unknown>;

    // Check for main sections
    const requiredSections = ['appearance', 'transfers', 'security', 'advanced'];
    for (const section of requiredSections) {
        if (!settings[section] || typeof settings[section] !== 'object') {
            return false;
        }
    }

    return true;
}

/**
 * Import settings from a JSON object
 *
 * @param data - The settings export object to import
 * @throws Error if the data is invalid
 */
export function importSettings(data: unknown): AppSettings {
    if (!isValidSettingsExport(data)) {
        throw new Error('Invalid settings file format');
    }

    // Merge with defaults to ensure all fields exist
    const mergedSettings = deepMerge(DEFAULT_SETTINGS, data.settings);
    saveSettings(mergedSettings);

    return mergedSettings;
}

/**
 * Import settings from a file
 *
 * @param file - The file to import from
 * @returns Promise resolving to the imported settings
 */
export async function importSettingsFromFile(file: File): Promise<AppSettings> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = (event) => {
            try {
                const content = event.target?.result as string;
                const data = JSON.parse(content);
                const settings = importSettings(data);
                resolve(settings);
            } catch (error) {
                reject(error instanceof Error ? error : new Error('Failed to parse settings file'));
            }
        };

        reader.onerror = () => {
            reject(new Error('Failed to read settings file'));
        };

        reader.readAsText(file);
    });
}
