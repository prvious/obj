/**
 * Filter Types
 * TypeScript interfaces for advanced object filtering
 */

import type { StorageClass } from './object';

/**
 * Size filter unit options
 */
export type SizeUnit = 'B' | 'KB' | 'MB' | 'GB' | 'TB';

/**
 * Size range filter configuration
 */
export interface SizeRangeFilter {
    /** Minimum size value */
    minValue?: number;
    /** Minimum size unit */
    minUnit: SizeUnit;
    /** Maximum size value */
    maxValue?: number;
    /** Maximum size unit */
    maxUnit: SizeUnit;
}

/**
 * Date range filter configuration
 */
export interface DateRangeFilter {
    /** Start date (ISO string or Date) */
    startDate?: string;
    /** End date (ISO string or Date) */
    endDate?: string;
}

/**
 * Filter logic operator for combining filters
 */
export type FilterLogic = 'AND' | 'OR';

/**
 * Complete filter configuration for objects
 */
export interface ObjectFilterConfig {
    /** Name/prefix search filter */
    nameFilter?: string;
    /** Name filter matching mode */
    nameMatchMode?: 'starts-with' | 'contains' | 'ends-with' | 'exact';
    /** File size range filter */
    sizeRange?: SizeRangeFilter;
    /** Last modified date range filter */
    dateRange?: DateRangeFilter;
    /** Content type / MIME type filter (multiple allowed) */
    contentTypes?: string[];
    /** Storage class filter (multiple allowed) */
    storageClasses?: StorageClass[];
    /** File extension filter (multiple allowed, without dot) */
    extensions?: string[];
    /** Logic operator for combining filters */
    logic: FilterLogic;
}

/**
 * Saved filter preset
 */
export interface FilterPreset {
    /** Unique identifier */
    id: string;
    /** User-friendly name */
    name: string;
    /** Description of what the preset filters */
    description?: string;
    /** Filter configuration */
    config: ObjectFilterConfig;
    /** Creation timestamp (ISO string) */
    createdAt: string;
    /** Last update timestamp (ISO string) */
    updatedAt: string;
}

/**
 * Default filter configuration
 */
export const DEFAULT_FILTER_CONFIG: ObjectFilterConfig = {
    nameFilter: '',
    nameMatchMode: 'starts-with',
    sizeRange: {
        minUnit: 'KB',
        maxUnit: 'MB',
    },
    dateRange: {},
    contentTypes: [],
    storageClasses: [],
    extensions: [],
    logic: 'AND',
};

/**
 * Predefined storage classes for selection
 */
export const STORAGE_CLASS_OPTIONS: StorageClass[] = [
    'STANDARD',
    'STANDARD_IA',
    'ONEZONE_IA',
    'INTELLIGENT_TIERING',
    'GLACIER',
    'GLACIER_IR',
    'DEEP_ARCHIVE',
    'REDUCED_REDUNDANCY',
];

/**
 * Common content type categories for filtering
 */
export const CONTENT_TYPE_CATEGORIES = {
    images: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml', 'image/bmp', 'image/tiff'],
    documents: [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ],
    text: ['text/plain', 'text/csv', 'text/html', 'text/css', 'text/javascript', 'application/json', 'application/xml'],
    archives: ['application/zip', 'application/x-tar', 'application/gzip', 'application/x-7z-compressed', 'application/x-rar-compressed'],
    video: ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime', 'video/x-msvideo'],
    audio: ['audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/webm', 'audio/aac'],
} as const;

/**
 * Common file extensions for filtering
 */
export const COMMON_EXTENSIONS = {
    images: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'tiff', 'ico'],
    documents: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp'],
    text: ['txt', 'csv', 'html', 'css', 'js', 'ts', 'json', 'xml', 'md', 'yaml', 'yml'],
    archives: ['zip', 'tar', 'gz', 'tgz', '7z', 'rar', 'bz2'],
    video: ['mp4', 'webm', 'ogg', 'mov', 'avi', 'mkv', 'flv', 'wmv'],
    audio: ['mp3', 'ogg', 'wav', 'aac', 'flac', 'm4a', 'wma'],
} as const;

/**
 * Local storage key for filter presets
 */
export const FILTER_PRESETS_KEY = 'obj-filter-presets';

/**
 * Convert size value and unit to bytes
 */
export function sizeToBytes(value: number, unit: SizeUnit): number {
    const multipliers: Record<SizeUnit, number> = {
        B: 1,
        KB: 1024,
        MB: 1024 ** 2,
        GB: 1024 ** 3,
        TB: 1024 ** 4,
    };
    return Math.round(value * multipliers[unit]);
}

/**
 * Format bytes to human-readable string with unit
 */
export function bytesToSize(bytes: number): { value: number; unit: SizeUnit } {
    if (bytes === 0) return { value: 0, unit: 'B' };

    const units: SizeUnit[] = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    const clampedIndex = Math.min(i, units.length - 1);
    const value = bytes / Math.pow(1024, clampedIndex);

    return {
        value: Math.round(value * 100) / 100,
        unit: units[clampedIndex],
    };
}

/**
 * Check if a filter configuration has any active filters
 */
export function hasActiveFilters(config: ObjectFilterConfig): boolean {
    const hasNameFilter = Boolean(config.nameFilter?.trim());
    const hasSizeFilter = config.sizeRange?.minValue !== undefined || config.sizeRange?.maxValue !== undefined;
    const hasDateFilter = Boolean(config.dateRange?.startDate || config.dateRange?.endDate);
    const hasContentTypes = (config.contentTypes?.length ?? 0) > 0;
    const hasStorageClasses = (config.storageClasses?.length ?? 0) > 0;
    const hasExtensions = (config.extensions?.length ?? 0) > 0;

    return hasNameFilter || hasSizeFilter || hasDateFilter || hasContentTypes || hasStorageClasses || hasExtensions;
}

/**
 * Count the number of active filter criteria
 */
export function countActiveFilters(config: ObjectFilterConfig): number {
    let count = 0;

    if (config.nameFilter?.trim()) count++;
    if (config.sizeRange?.minValue !== undefined || config.sizeRange?.maxValue !== undefined) count++;
    if (config.dateRange?.startDate || config.dateRange?.endDate) count++;
    if ((config.contentTypes?.length ?? 0) > 0) count++;
    if ((config.storageClasses?.length ?? 0) > 0) count++;
    if ((config.extensions?.length ?? 0) > 0) count++;

    return count;
}
