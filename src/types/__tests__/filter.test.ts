/**
 * Filter Types Unit Tests
 *
 * Tests for the advanced filter type definitions and helper functions.
 */

import { describe, it, expect } from 'vitest';

import {
    sizeToBytes,
    bytesToSize,
    hasActiveFilters,
    countActiveFilters,
    DEFAULT_FILTER_CONFIG,
    STORAGE_CLASS_OPTIONS,
    COMMON_EXTENSIONS,
    type ObjectFilterConfig,
    type SizeUnit,
    type FilterLogic,
    type SizeRangeFilter,
    type DateRangeFilter,
    type FilterPreset,
} from '../filter';

describe('Filter Helper Functions', () => {
    describe('sizeToBytes', () => {
        it('should convert bytes correctly', () => {
            expect(sizeToBytes(100, 'B')).toBe(100);
            expect(sizeToBytes(0, 'B')).toBe(0);
        });

        it('should convert kilobytes correctly', () => {
            expect(sizeToBytes(1, 'KB')).toBe(1024);
            expect(sizeToBytes(1.5, 'KB')).toBe(1536);
            expect(sizeToBytes(10, 'KB')).toBe(10240);
        });

        it('should convert megabytes correctly', () => {
            expect(sizeToBytes(1, 'MB')).toBe(1024 * 1024);
            expect(sizeToBytes(2, 'MB')).toBe(2 * 1024 * 1024);
        });

        it('should convert gigabytes correctly', () => {
            expect(sizeToBytes(1, 'GB')).toBe(1024 * 1024 * 1024);
        });

        it('should convert terabytes correctly', () => {
            expect(sizeToBytes(1, 'TB')).toBe(1024 * 1024 * 1024 * 1024);
        });
    });

    describe('bytesToSize', () => {
        it('should return 0 B for 0 bytes', () => {
            const result = bytesToSize(0);
            expect(result.value).toBe(0);
            expect(result.unit).toBe('B');
        });

        it('should return bytes for small values', () => {
            const result = bytesToSize(500);
            expect(result.value).toBe(500);
            expect(result.unit).toBe('B');
        });

        it('should return kilobytes correctly', () => {
            const result = bytesToSize(1024);
            expect(result.value).toBe(1);
            expect(result.unit).toBe('KB');
        });

        it('should return megabytes correctly', () => {
            const result = bytesToSize(1024 * 1024);
            expect(result.value).toBe(1);
            expect(result.unit).toBe('MB');
        });

        it('should return gigabytes correctly', () => {
            const result = bytesToSize(1024 * 1024 * 1024);
            expect(result.value).toBe(1);
            expect(result.unit).toBe('GB');
        });
    });

    describe('hasActiveFilters', () => {
        it('should return false for default config', () => {
            expect(hasActiveFilters(DEFAULT_FILTER_CONFIG)).toBe(false);
        });

        it('should return true when name filter is set', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                nameFilter: 'test',
            };
            expect(hasActiveFilters(config)).toBe(true);
        });

        it('should return false when name filter is whitespace only', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                nameFilter: '   ',
            };
            expect(hasActiveFilters(config)).toBe(false);
        });

        it('should return true when size min is set', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                sizeRange: {
                    minValue: 100,
                    minUnit: 'KB',
                    maxUnit: 'MB',
                },
            };
            expect(hasActiveFilters(config)).toBe(true);
        });

        it('should return true when size max is set', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                sizeRange: {
                    maxValue: 1,
                    minUnit: 'KB',
                    maxUnit: 'GB',
                },
            };
            expect(hasActiveFilters(config)).toBe(true);
        });

        it('should return true when date range start is set', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                dateRange: {
                    startDate: '2024-01-01',
                },
            };
            expect(hasActiveFilters(config)).toBe(true);
        });

        it('should return true when date range end is set', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                dateRange: {
                    endDate: '2024-12-31',
                },
            };
            expect(hasActiveFilters(config)).toBe(true);
        });

        it('should return true when storage classes are selected', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                storageClasses: ['STANDARD', 'GLACIER'],
            };
            expect(hasActiveFilters(config)).toBe(true);
        });

        it('should return true when extensions are selected', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                extensions: ['jpg', 'png'],
            };
            expect(hasActiveFilters(config)).toBe(true);
        });

        it('should return true when content types are selected', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                contentTypes: ['image/jpeg'],
            };
            expect(hasActiveFilters(config)).toBe(true);
        });
    });

    describe('countActiveFilters', () => {
        it('should return 0 for default config', () => {
            expect(countActiveFilters(DEFAULT_FILTER_CONFIG)).toBe(0);
        });

        it('should count 1 for name filter', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                nameFilter: 'test',
            };
            expect(countActiveFilters(config)).toBe(1);
        });

        it('should count 1 for size range (min or max)', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                sizeRange: {
                    minValue: 100,
                    maxValue: 1000,
                    minUnit: 'KB',
                    maxUnit: 'KB',
                },
            };
            expect(countActiveFilters(config)).toBe(1);
        });

        it('should count 1 for date range', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                dateRange: {
                    startDate: '2024-01-01',
                    endDate: '2024-12-31',
                },
            };
            expect(countActiveFilters(config)).toBe(1);
        });

        it('should count multiple filters correctly', () => {
            const config: ObjectFilterConfig = {
                ...DEFAULT_FILTER_CONFIG,
                nameFilter: 'test',
                sizeRange: {
                    minValue: 100,
                    minUnit: 'KB',
                    maxUnit: 'MB',
                },
                dateRange: {
                    startDate: '2024-01-01',
                },
                storageClasses: ['STANDARD'],
                extensions: ['jpg'],
                contentTypes: ['image/jpeg'],
            };
            expect(countActiveFilters(config)).toBe(6);
        });
    });
});

describe('Filter Types', () => {
    describe('ObjectFilterConfig interface', () => {
        it('should accept valid filter config', () => {
            const config: ObjectFilterConfig = {
                nameFilter: 'test',
                nameMatchMode: 'contains',
                sizeRange: {
                    minValue: 100,
                    minUnit: 'KB',
                    maxValue: 1,
                    maxUnit: 'GB',
                },
                dateRange: {
                    startDate: '2024-01-01',
                    endDate: '2024-12-31',
                },
                contentTypes: ['image/jpeg', 'image/png'],
                storageClasses: ['STANDARD', 'GLACIER'],
                extensions: ['jpg', 'png', 'gif'],
                logic: 'AND',
            };

            expect(config.nameFilter).toBe('test');
            expect(config.nameMatchMode).toBe('contains');
            expect(config.logic).toBe('AND');
        });

        it('should accept all name match modes', () => {
            const modes: ObjectFilterConfig['nameMatchMode'][] = ['starts-with', 'contains', 'ends-with', 'exact'];
            expect(modes).toHaveLength(4);
        });

        it('should accept both logic operators', () => {
            const andConfig: ObjectFilterConfig = { ...DEFAULT_FILTER_CONFIG, logic: 'AND' };
            const orConfig: ObjectFilterConfig = { ...DEFAULT_FILTER_CONFIG, logic: 'OR' };

            expect(andConfig.logic).toBe('AND');
            expect(orConfig.logic).toBe('OR');
        });
    });

    describe('SizeRangeFilter interface', () => {
        it('should accept valid size range filter', () => {
            const filter: SizeRangeFilter = {
                minValue: 100,
                minUnit: 'KB',
                maxValue: 1,
                maxUnit: 'GB',
            };

            expect(filter.minValue).toBe(100);
            expect(filter.minUnit).toBe('KB');
            expect(filter.maxValue).toBe(1);
            expect(filter.maxUnit).toBe('GB');
        });

        it('should accept all size units', () => {
            const units: SizeUnit[] = ['B', 'KB', 'MB', 'GB', 'TB'];
            expect(units).toHaveLength(5);
        });
    });

    describe('DateRangeFilter interface', () => {
        it('should accept valid date range filter', () => {
            const filter: DateRangeFilter = {
                startDate: '2024-01-01',
                endDate: '2024-12-31',
            };

            expect(filter.startDate).toBe('2024-01-01');
            expect(filter.endDate).toBe('2024-12-31');
        });

        it('should accept partial date ranges', () => {
            const startOnly: DateRangeFilter = { startDate: '2024-01-01' };
            const endOnly: DateRangeFilter = { endDate: '2024-12-31' };

            expect(startOnly.startDate).toBe('2024-01-01');
            expect(startOnly.endDate).toBeUndefined();
            expect(endOnly.startDate).toBeUndefined();
            expect(endOnly.endDate).toBe('2024-12-31');
        });
    });

    describe('FilterPreset interface', () => {
        it('should accept valid filter preset', () => {
            const preset: FilterPreset = {
                id: 'preset-123',
                name: 'Large Images',
                description: 'Filter for large image files',
                config: {
                    ...DEFAULT_FILTER_CONFIG,
                    extensions: ['jpg', 'png'],
                    sizeRange: {
                        minValue: 1,
                        minUnit: 'MB',
                        maxUnit: 'GB',
                    },
                },
                createdAt: '2024-01-01T00:00:00Z',
                updatedAt: '2024-01-15T00:00:00Z',
            };

            expect(preset.id).toBe('preset-123');
            expect(preset.name).toBe('Large Images');
            expect(preset.config.extensions).toContain('jpg');
        });
    });

    describe('FilterLogic type', () => {
        it('should accept both AND and OR', () => {
            const logics: FilterLogic[] = ['AND', 'OR'];
            expect(logics).toHaveLength(2);
        });
    });
});

describe('Filter Constants', () => {
    describe('STORAGE_CLASS_OPTIONS', () => {
        it('should contain all common S3 storage classes', () => {
            expect(STORAGE_CLASS_OPTIONS).toContain('STANDARD');
            expect(STORAGE_CLASS_OPTIONS).toContain('STANDARD_IA');
            expect(STORAGE_CLASS_OPTIONS).toContain('GLACIER');
            expect(STORAGE_CLASS_OPTIONS).toContain('DEEP_ARCHIVE');
            expect(STORAGE_CLASS_OPTIONS).toContain('INTELLIGENT_TIERING');
        });

        it('should have 8 storage class options', () => {
            expect(STORAGE_CLASS_OPTIONS).toHaveLength(8);
        });
    });

    describe('COMMON_EXTENSIONS', () => {
        it('should have image extensions', () => {
            expect(COMMON_EXTENSIONS.images).toContain('jpg');
            expect(COMMON_EXTENSIONS.images).toContain('png');
            expect(COMMON_EXTENSIONS.images).toContain('gif');
            expect(COMMON_EXTENSIONS.images).toContain('webp');
        });

        it('should have document extensions', () => {
            expect(COMMON_EXTENSIONS.documents).toContain('pdf');
            expect(COMMON_EXTENSIONS.documents).toContain('doc');
            expect(COMMON_EXTENSIONS.documents).toContain('docx');
            expect(COMMON_EXTENSIONS.documents).toContain('xlsx');
        });

        it('should have text extensions', () => {
            expect(COMMON_EXTENSIONS.text).toContain('txt');
            expect(COMMON_EXTENSIONS.text).toContain('json');
            expect(COMMON_EXTENSIONS.text).toContain('md');
            expect(COMMON_EXTENSIONS.text).toContain('csv');
        });

        it('should have archive extensions', () => {
            expect(COMMON_EXTENSIONS.archives).toContain('zip');
            expect(COMMON_EXTENSIONS.archives).toContain('tar');
            expect(COMMON_EXTENSIONS.archives).toContain('gz');
        });

        it('should have video extensions', () => {
            expect(COMMON_EXTENSIONS.video).toContain('mp4');
            expect(COMMON_EXTENSIONS.video).toContain('webm');
            expect(COMMON_EXTENSIONS.video).toContain('mov');
        });

        it('should have audio extensions', () => {
            expect(COMMON_EXTENSIONS.audio).toContain('mp3');
            expect(COMMON_EXTENSIONS.audio).toContain('wav');
            expect(COMMON_EXTENSIONS.audio).toContain('flac');
        });
    });

    describe('DEFAULT_FILTER_CONFIG', () => {
        it('should have empty name filter', () => {
            expect(DEFAULT_FILTER_CONFIG.nameFilter).toBe('');
        });

        it('should have starts-with as default match mode', () => {
            expect(DEFAULT_FILTER_CONFIG.nameMatchMode).toBe('starts-with');
        });

        it('should have AND as default logic', () => {
            expect(DEFAULT_FILTER_CONFIG.logic).toBe('AND');
        });

        it('should have empty arrays for multi-select filters', () => {
            expect(DEFAULT_FILTER_CONFIG.contentTypes).toEqual([]);
            expect(DEFAULT_FILTER_CONFIG.storageClasses).toEqual([]);
            expect(DEFAULT_FILTER_CONFIG.extensions).toEqual([]);
        });
    });
});

describe('Filter Logic Behavior', () => {
    it('should demonstrate AND logic behavior', () => {
        // AND logic: all conditions must be true
        const conditions = [true, true, true];
        const result = conditions.every((c) => c);
        expect(result).toBe(true);

        const conditionsWithFalse = [true, false, true];
        const resultWithFalse = conditionsWithFalse.every((c) => c);
        expect(resultWithFalse).toBe(false);
    });

    it('should demonstrate OR logic behavior', () => {
        // OR logic: at least one condition must be true
        const conditions = [false, true, false];
        const result = conditions.some((c) => c);
        expect(result).toBe(true);

        const allFalse = [false, false, false];
        const resultAllFalse = allFalse.some((c) => c);
        expect(resultAllFalse).toBe(false);
    });
});
