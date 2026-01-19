/**
 * Saved Search Types Unit Tests
 *
 * Tests for saved search type definitions and helper functions.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { randomUUID } from 'crypto';

// Polyfill crypto.randomUUID for Node.js test environment
beforeAll(() => {
    Object.defineProperty(globalThis, 'crypto', {
        value: {
            randomUUID,
        },
        writable: true,
    });
});

import {
    createSavedSearch,
    savedSearchToExportItem,
    exportItemToCreateInput,
    createSavedSearchExport,
    validateSavedSearchExport,
    SAVED_SEARCH_DEFAULTS,
    SAVED_SEARCH_EXPORT_VERSION,
    type SavedSearch,
    type CreateSavedSearchInput,
    type SavedSearchExport,
    type SavedSearchExportItem,
} from '../saved-search';

describe('Saved Search Helper Functions', () => {
    describe('createSavedSearch', () => {
        it('should create a saved search with defaults', () => {
            const input: CreateSavedSearchInput = {
                name: 'Test Search',
                query: '*.log',
            };

            const search = createSavedSearch(input);

            expect(search.id).toBeTruthy();
            expect(search.name).toBe('Test Search');
            expect(search.query).toBe('*.log');
            expect(search.caseSensitive).toBe(SAVED_SEARCH_DEFAULTS.caseSensitive);
            expect(search.maxResultsPerBucket).toBe(SAVED_SEARCH_DEFAULTS.maxResultsPerBucket);
            expect(search.maxTotalResults).toBe(SAVED_SEARCH_DEFAULTS.maxTotalResults);
            expect(search.usageCount).toBe(SAVED_SEARCH_DEFAULTS.usageCount);
            expect(search.createdAt).toBeTruthy();
            expect(search.updatedAt).toBeTruthy();
        });

        it('should create a saved search with all options', () => {
            const input: CreateSavedSearchInput = {
                name: 'Full Search',
                description: 'A complete search',
                query: 'test*.json',
                bucketFilter: ['bucket1', 'bucket2'],
                caseSensitive: true,
                maxResultsPerBucket: 50,
                maxTotalResults: 200,
                connectionId: 'conn-123',
            };

            const search = createSavedSearch(input);

            expect(search.name).toBe('Full Search');
            expect(search.description).toBe('A complete search');
            expect(search.query).toBe('test*.json');
            expect(search.bucketFilter).toEqual(['bucket1', 'bucket2']);
            expect(search.caseSensitive).toBe(true);
            expect(search.maxResultsPerBucket).toBe(50);
            expect(search.maxTotalResults).toBe(200);
            expect(search.connectionId).toBe('conn-123');
        });

        it('should generate unique IDs', () => {
            const input: CreateSavedSearchInput = {
                name: 'Test',
                query: 'test',
            };

            const search1 = createSavedSearch(input);
            const search2 = createSavedSearch(input);

            expect(search1.id).not.toBe(search2.id);
        });
    });

    describe('savedSearchToExportItem', () => {
        it('should convert saved search to export format', () => {
            const search: SavedSearch = {
                id: 'search-123',
                name: 'Export Test',
                description: 'Test description',
                query: '*.txt',
                bucketFilter: ['bucket1'],
                caseSensitive: false,
                maxResultsPerBucket: 100,
                maxTotalResults: 500,
                connectionId: 'conn-1',
                createdAt: '2024-01-01T00:00:00Z',
                updatedAt: '2024-01-02T00:00:00Z',
                lastUsedAt: '2024-01-03T00:00:00Z',
                usageCount: 5,
            };

            const exportItem = savedSearchToExportItem(search);

            expect(exportItem.name).toBe('Export Test');
            expect(exportItem.description).toBe('Test description');
            expect(exportItem.query).toBe('*.txt');
            expect(exportItem.bucketFilter).toEqual(['bucket1']);
            expect(exportItem.caseSensitive).toBe(false);
            expect(exportItem.maxResultsPerBucket).toBe(100);
            expect(exportItem.maxTotalResults).toBe(500);
            // Should not include id, connectionId, timestamps, or usageCount
            expect((exportItem as unknown as Record<string, unknown>).id).toBeUndefined();
            expect((exportItem as unknown as Record<string, unknown>).connectionId).toBeUndefined();
            expect((exportItem as unknown as Record<string, unknown>).createdAt).toBeUndefined();
        });
    });

    describe('exportItemToCreateInput', () => {
        it('should convert export item to create input', () => {
            const exportItem: SavedSearchExportItem = {
                name: 'Imported Search',
                description: 'Imported',
                query: '*.log',
                caseSensitive: true,
                maxResultsPerBucket: 50,
                maxTotalResults: 200,
            };

            const input = exportItemToCreateInput(exportItem, 'new-conn');

            expect(input.name).toBe('Imported Search');
            expect(input.description).toBe('Imported');
            expect(input.query).toBe('*.log');
            expect(input.caseSensitive).toBe(true);
            expect(input.maxResultsPerBucket).toBe(50);
            expect(input.maxTotalResults).toBe(200);
            expect(input.connectionId).toBe('new-conn');
        });

        it('should work without connectionId', () => {
            const exportItem: SavedSearchExportItem = {
                name: 'Global Search',
                query: '*',
                caseSensitive: false,
                maxResultsPerBucket: 100,
                maxTotalResults: 500,
            };

            const input = exportItemToCreateInput(exportItem);

            expect(input.connectionId).toBeUndefined();
        });
    });

    describe('createSavedSearchExport', () => {
        it('should create valid export format', () => {
            const searches: SavedSearch[] = [
                {
                    id: '1',
                    name: 'Search 1',
                    query: 'query1',
                    caseSensitive: false,
                    maxResultsPerBucket: 100,
                    maxTotalResults: 500,
                    createdAt: '2024-01-01T00:00:00Z',
                    updatedAt: '2024-01-01T00:00:00Z',
                    usageCount: 0,
                },
                {
                    id: '2',
                    name: 'Search 2',
                    query: 'query2',
                    caseSensitive: true,
                    maxResultsPerBucket: 50,
                    maxTotalResults: 200,
                    createdAt: '2024-01-02T00:00:00Z',
                    updatedAt: '2024-01-02T00:00:00Z',
                    usageCount: 10,
                },
            ];

            const exportData = createSavedSearchExport(searches);

            expect(exportData.version).toBe(SAVED_SEARCH_EXPORT_VERSION);
            expect(exportData.exportedAt).toBeTruthy();
            expect(exportData.searches).toHaveLength(2);
            expect(exportData.searches[0].name).toBe('Search 1');
            expect(exportData.searches[1].name).toBe('Search 2');
        });

        it('should handle empty array', () => {
            const exportData = createSavedSearchExport([]);

            expect(exportData.version).toBe(SAVED_SEARCH_EXPORT_VERSION);
            expect(exportData.searches).toHaveLength(0);
        });
    });

    describe('validateSavedSearchExport', () => {
        it('should validate correct export data', () => {
            const validData: SavedSearchExport = {
                version: '1.0.0',
                exportedAt: '2024-01-01T00:00:00Z',
                searches: [
                    {
                        name: 'Test',
                        query: 'test',
                        caseSensitive: false,
                        maxResultsPerBucket: 100,
                        maxTotalResults: 500,
                    },
                ],
            };

            expect(validateSavedSearchExport(validData)).toBe(true);
        });

        it('should reject null', () => {
            expect(validateSavedSearchExport(null)).toBe(false);
        });

        it('should reject undefined', () => {
            expect(validateSavedSearchExport(undefined)).toBe(false);
        });

        it('should reject non-object', () => {
            expect(validateSavedSearchExport('string')).toBe(false);
            expect(validateSavedSearchExport(123)).toBe(false);
        });

        it('should reject missing version', () => {
            const data = {
                exportedAt: '2024-01-01T00:00:00Z',
                searches: [],
            };
            expect(validateSavedSearchExport(data)).toBe(false);
        });

        it('should reject missing exportedAt', () => {
            const data = {
                version: '1.0.0',
                searches: [],
            };
            expect(validateSavedSearchExport(data)).toBe(false);
        });

        it('should reject non-array searches', () => {
            const data = {
                version: '1.0.0',
                exportedAt: '2024-01-01T00:00:00Z',
                searches: 'not an array',
            };
            expect(validateSavedSearchExport(data)).toBe(false);
        });

        it('should reject invalid search items', () => {
            const data = {
                version: '1.0.0',
                exportedAt: '2024-01-01T00:00:00Z',
                searches: [
                    {
                        name: 'Valid',
                        query: 'test',
                        caseSensitive: false,
                    },
                    {
                        // Missing required fields
                        name: 'Invalid',
                    },
                ],
            };
            expect(validateSavedSearchExport(data)).toBe(false);
        });
    });
});

describe('Saved Search Types', () => {
    describe('SavedSearch interface', () => {
        it('should accept valid saved search', () => {
            const search: SavedSearch = {
                id: 'search-123',
                name: 'My Search',
                description: 'A saved search',
                query: '*.log',
                filters: {
                    nameFilter: 'test',
                    logic: 'AND',
                },
                bucketFilter: ['bucket1', 'bucket2'],
                caseSensitive: true,
                maxResultsPerBucket: 50,
                maxTotalResults: 200,
                connectionId: 'conn-1',
                createdAt: '2024-01-01T00:00:00Z',
                updatedAt: '2024-01-02T00:00:00Z',
                lastUsedAt: '2024-01-03T00:00:00Z',
                usageCount: 5,
            };

            expect(search.id).toBe('search-123');
            expect(search.name).toBe('My Search');
            expect(search.usageCount).toBe(5);
        });

        it('should accept minimal saved search', () => {
            const search: SavedSearch = {
                id: 'min-search',
                name: 'Minimal',
                query: '*',
                caseSensitive: false,
                maxResultsPerBucket: 100,
                maxTotalResults: 500,
                createdAt: '2024-01-01T00:00:00Z',
                updatedAt: '2024-01-01T00:00:00Z',
                usageCount: 0,
            };

            expect(search.description).toBeUndefined();
            expect(search.filters).toBeUndefined();
            expect(search.bucketFilter).toBeUndefined();
            expect(search.connectionId).toBeUndefined();
            expect(search.lastUsedAt).toBeUndefined();
        });
    });

    describe('CreateSavedSearchInput interface', () => {
        it('should accept minimal input', () => {
            const input: CreateSavedSearchInput = {
                name: 'New Search',
                query: 'test',
            };

            expect(input.name).toBe('New Search');
            expect(input.query).toBe('test');
        });

        it('should accept full input', () => {
            const input: CreateSavedSearchInput = {
                name: 'Full Input',
                description: 'Description',
                query: 'query',
                filters: { logic: 'OR' },
                bucketFilter: ['b1'],
                caseSensitive: true,
                maxResultsPerBucket: 25,
                maxTotalResults: 100,
                connectionId: 'conn',
            };

            expect(input.caseSensitive).toBe(true);
            expect(input.maxResultsPerBucket).toBe(25);
        });
    });
});

describe('Saved Search Constants', () => {
    describe('SAVED_SEARCH_DEFAULTS', () => {
        it('should have correct default values', () => {
            expect(SAVED_SEARCH_DEFAULTS.caseSensitive).toBe(false);
            expect(SAVED_SEARCH_DEFAULTS.maxResultsPerBucket).toBe(100);
            expect(SAVED_SEARCH_DEFAULTS.maxTotalResults).toBe(500);
            expect(SAVED_SEARCH_DEFAULTS.usageCount).toBe(0);
        });
    });

    describe('SAVED_SEARCH_EXPORT_VERSION', () => {
        it('should be a valid semver version', () => {
            expect(SAVED_SEARCH_EXPORT_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
        });
    });
});
