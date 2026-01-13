/**
 * Saved Search Types
 * TypeScript interfaces for saved search queries and filter presets
 */

import type { ObjectFilterConfig } from './filter';

/**
 * A saved search preset combining search query and filters
 */
export interface SavedSearch {
    /** Unique identifier (UUID) */
    id: string;
    /** User-friendly name for the saved search */
    name: string;
    /** Optional description */
    description?: string;
    /** The search query string */
    query: string;
    /** Optional filter configuration to apply with the search */
    filters?: ObjectFilterConfig;
    /** Optional bucket filter (specific buckets to search) */
    bucketFilter?: string[];
    /** Case-sensitive search option */
    caseSensitive: boolean;
    /** Maximum results per bucket */
    maxResultsPerBucket: number;
    /** Maximum total results */
    maxTotalResults: number;
    /** Optional connection ID this search is scoped to (if undefined, available globally) */
    connectionId?: string;
    /** Creation timestamp (ISO 8601) */
    createdAt: string;
    /** Last update timestamp (ISO 8601) */
    updatedAt: string;
    /** Last used timestamp (ISO 8601), for sorting by recency */
    lastUsedAt?: string;
    /** Usage count for popularity sorting */
    usageCount: number;
}

/**
 * Input for creating a new saved search
 */
export interface CreateSavedSearchInput {
    /** User-friendly name for the saved search */
    name: string;
    /** Optional description */
    description?: string;
    /** The search query string */
    query: string;
    /** Optional filter configuration */
    filters?: ObjectFilterConfig;
    /** Optional bucket filter */
    bucketFilter?: string[];
    /** Case-sensitive search option */
    caseSensitive?: boolean;
    /** Maximum results per bucket (default: 100) */
    maxResultsPerBucket?: number;
    /** Maximum total results (default: 500) */
    maxTotalResults?: number;
    /** Optional connection ID to scope the search */
    connectionId?: string;
}

/**
 * Input for updating a saved search
 */
export interface UpdateSavedSearchInput {
    /** The ID of the saved search to update */
    id: string;
    /** Updated name */
    name?: string;
    /** Updated description */
    description?: string;
    /** Updated search query */
    query?: string;
    /** Updated filter configuration */
    filters?: ObjectFilterConfig;
    /** Updated bucket filter */
    bucketFilter?: string[];
    /** Updated case sensitivity */
    caseSensitive?: boolean;
    /** Updated max results per bucket */
    maxResultsPerBucket?: number;
    /** Updated max total results */
    maxTotalResults?: number;
    /** Updated connection ID scope */
    connectionId?: string;
}

/**
 * Response from listing saved searches
 */
export interface SavedSearchListResponse {
    /** List of saved searches */
    searches: SavedSearch[];
    /** Total count (for pagination) */
    totalCount: number;
}

/**
 * Options for listing saved searches
 */
export interface ListSavedSearchesOptions {
    /** Filter by connection ID (undefined = all connections) */
    connectionId?: string;
    /** Sort order */
    sortBy?: 'name' | 'createdAt' | 'updatedAt' | 'lastUsedAt' | 'usageCount';
    /** Sort direction */
    sortDirection?: 'asc' | 'desc';
    /** Offset for pagination */
    offset?: number;
    /** Limit for pagination */
    limit?: number;
    /** Search query to filter saved searches by name */
    searchQuery?: string;
}

/**
 * Export format for saved searches (for sharing)
 */
export interface SavedSearchExport {
    /** Export format version */
    version: string;
    /** Export timestamp */
    exportedAt: string;
    /** Saved searches (without id, createdAt, etc. for portability) */
    searches: SavedSearchExportItem[];
}

/**
 * Single saved search in export format
 */
export interface SavedSearchExportItem {
    /** Name of the saved search */
    name: string;
    /** Description */
    description?: string;
    /** Search query */
    query: string;
    /** Filter configuration */
    filters?: ObjectFilterConfig;
    /** Bucket filter */
    bucketFilter?: string[];
    /** Case sensitive */
    caseSensitive: boolean;
    /** Max results per bucket */
    maxResultsPerBucket: number;
    /** Max total results */
    maxTotalResults: number;
}

/**
 * Import result for saved searches
 */
export interface SavedSearchImportResult {
    /** Number of searches imported */
    importedCount: number;
    /** Number of searches skipped (duplicates) */
    skippedCount: number;
    /** Names of imported searches */
    importedNames: string[];
    /** Names of skipped searches with reason */
    skippedNames: { name: string; reason: string }[];
}

/**
 * Default values for saved search options
 */
export const SAVED_SEARCH_DEFAULTS = {
    caseSensitive: false,
    maxResultsPerBucket: 100,
    maxTotalResults: 500,
    usageCount: 0,
} as const;

/**
 * Local storage key for saved searches (fallback if backend unavailable)
 */
export const SAVED_SEARCHES_STORAGE_KEY = 'obj-saved-searches';

/**
 * Export format version
 */
export const SAVED_SEARCH_EXPORT_VERSION = '1.0.0';

/**
 * Create a new SavedSearch with defaults and generated fields
 */
export function createSavedSearch(input: CreateSavedSearchInput): SavedSearch {
    const now = new Date().toISOString();
    return {
        id: crypto.randomUUID(),
        name: input.name,
        description: input.description,
        query: input.query,
        filters: input.filters,
        bucketFilter: input.bucketFilter,
        caseSensitive: input.caseSensitive ?? SAVED_SEARCH_DEFAULTS.caseSensitive,
        maxResultsPerBucket: input.maxResultsPerBucket ?? SAVED_SEARCH_DEFAULTS.maxResultsPerBucket,
        maxTotalResults: input.maxTotalResults ?? SAVED_SEARCH_DEFAULTS.maxTotalResults,
        connectionId: input.connectionId,
        createdAt: now,
        updatedAt: now,
        usageCount: SAVED_SEARCH_DEFAULTS.usageCount,
    };
}

/**
 * Convert SavedSearch to export format
 */
export function savedSearchToExportItem(search: SavedSearch): SavedSearchExportItem {
    return {
        name: search.name,
        description: search.description,
        query: search.query,
        filters: search.filters,
        bucketFilter: search.bucketFilter,
        caseSensitive: search.caseSensitive,
        maxResultsPerBucket: search.maxResultsPerBucket,
        maxTotalResults: search.maxTotalResults,
    };
}

/**
 * Convert export item to CreateSavedSearchInput
 */
export function exportItemToCreateInput(item: SavedSearchExportItem, connectionId?: string): CreateSavedSearchInput {
    return {
        name: item.name,
        description: item.description,
        query: item.query,
        filters: item.filters,
        bucketFilter: item.bucketFilter,
        caseSensitive: item.caseSensitive,
        maxResultsPerBucket: item.maxResultsPerBucket,
        maxTotalResults: item.maxTotalResults,
        connectionId,
    };
}

/**
 * Create export data from saved searches
 */
export function createSavedSearchExport(searches: SavedSearch[]): SavedSearchExport {
    return {
        version: SAVED_SEARCH_EXPORT_VERSION,
        exportedAt: new Date().toISOString(),
        searches: searches.map(savedSearchToExportItem),
    };
}

/**
 * Validate export data structure
 */
export function validateSavedSearchExport(data: unknown): data is SavedSearchExport {
    if (typeof data !== 'object' || data === null) return false;
    const obj = data as Record<string, unknown>;

    if (typeof obj.version !== 'string') return false;
    if (typeof obj.exportedAt !== 'string') return false;
    if (!Array.isArray(obj.searches)) return false;

    // Validate each search item
    return obj.searches.every((item) => {
        if (typeof item !== 'object' || item === null) return false;
        const search = item as Record<string, unknown>;
        return typeof search.name === 'string' && typeof search.query === 'string' && typeof search.caseSensitive === 'boolean';
    });
}
