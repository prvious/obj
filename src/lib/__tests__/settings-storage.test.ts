/**
 * Settings Storage Tests
 *
 * Unit tests for the settings storage utilities.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { loadSettings, saveSettings, saveSettingsSection, resetSettings, exportSettings, importSettings } from '../settings-storage';
import { DEFAULT_SETTINGS, SETTINGS_VERSION } from '@/types/settings';
import type { AppSettings } from '@/types/settings';

// Mock localStorage
const localStorageMock = (() => {
    let store: Record<string, string> = {};
    return {
        getItem: vi.fn((key: string) => store[key] || null),
        setItem: vi.fn((key: string, value: string) => {
            store[key] = value;
        }),
        removeItem: vi.fn((key: string) => {
            delete store[key];
        }),
        clear: vi.fn(() => {
            store = {};
        }),
    };
})();

Object.defineProperty(global, 'localStorage', { value: localStorageMock });

describe('Settings Storage', () => {
    beforeEach(() => {
        localStorageMock.clear();
        vi.clearAllMocks();
    });

    describe('loadSettings', () => {
        it('should return default settings when nothing is stored', () => {
            const settings = loadSettings();
            expect(settings).toEqual(DEFAULT_SETTINGS);
        });

        it('should merge stored settings with defaults', () => {
            const partialSettings = {
                appearance: {
                    theme: 'dark' as const,
                },
            };
            localStorageMock.setItem('obj-app-settings', JSON.stringify(partialSettings));

            const settings = loadSettings();

            expect(settings.appearance.theme).toBe('dark');
            // Other settings should be defaults
            expect(settings.appearance.humanReadableSizes).toBe(DEFAULT_SETTINGS.appearance.humanReadableSizes);
            expect(settings.transfers).toEqual(DEFAULT_SETTINGS.transfers);
        });

        it('should handle invalid JSON gracefully', () => {
            localStorageMock.setItem('obj-app-settings', 'invalid json');

            const settings = loadSettings();

            expect(settings).toEqual(DEFAULT_SETTINGS);
        });
    });

    describe('saveSettings', () => {
        it('should save settings to localStorage', () => {
            const customSettings: AppSettings = {
                ...DEFAULT_SETTINGS,
                appearance: {
                    ...DEFAULT_SETTINGS.appearance,
                    theme: 'dark',
                },
            };

            saveSettings(customSettings);

            expect(localStorageMock.setItem).toHaveBeenCalledWith('obj-app-settings', JSON.stringify(customSettings));
        });
    });

    describe('saveSettingsSection', () => {
        it('should update only the specified section', () => {
            const newAppearance = {
                ...DEFAULT_SETTINGS.appearance,
                theme: 'dark' as const,
                compactMode: true,
            };

            saveSettingsSection('appearance', newAppearance);

            const savedValue = JSON.parse(localStorageMock.setItem.mock.calls[0][1]);
            expect(savedValue.appearance.theme).toBe('dark');
            expect(savedValue.appearance.compactMode).toBe(true);
            expect(savedValue.transfers).toEqual(DEFAULT_SETTINGS.transfers);
        });
    });

    describe('resetSettings', () => {
        it('should remove settings from localStorage', () => {
            resetSettings();

            expect(localStorageMock.removeItem).toHaveBeenCalledWith('obj-app-settings');
        });
    });

    describe('exportSettings', () => {
        it('should return settings with version and timestamp', () => {
            const exported = exportSettings();

            expect(exported.version).toBe(SETTINGS_VERSION);
            expect(exported.exportedAt).toBeDefined();
            expect(typeof exported.exportedAt).toBe('string');
            expect(exported.settings).toEqual(DEFAULT_SETTINGS);
        });
    });

    describe('importSettings', () => {
        it('should import valid settings export', () => {
            const validExport = {
                version: '1.0.0',
                exportedAt: new Date().toISOString(),
                settings: {
                    ...DEFAULT_SETTINGS,
                    appearance: {
                        ...DEFAULT_SETTINGS.appearance,
                        theme: 'dark' as const,
                    },
                },
            };

            const imported = importSettings(validExport);

            expect(imported.appearance.theme).toBe('dark');
        });

        it('should merge imported settings with defaults', () => {
            const partialExport = {
                version: '1.0.0',
                exportedAt: new Date().toISOString(),
                settings: {
                    appearance: { theme: 'dark' as const },
                    transfers: {},
                    security: {},
                    advanced: {},
                },
            };

            const imported = importSettings(partialExport);

            expect(imported.appearance.theme).toBe('dark');
            expect(imported.appearance.humanReadableSizes).toBe(DEFAULT_SETTINGS.appearance.humanReadableSizes);
        });

        it('should throw error for invalid export format', () => {
            expect(() => importSettings(null)).toThrow('Invalid settings file format');
            expect(() => importSettings({})).toThrow('Invalid settings file format');
            expect(() => importSettings({ version: '1.0.0' })).toThrow('Invalid settings file format');
        });
    });
});
