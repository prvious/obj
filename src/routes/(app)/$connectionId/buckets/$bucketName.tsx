import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import {
    FolderOpen,
    File,
    Upload,
    FolderPlus,
    Download,
    RefreshCw,
    Trash2,
    X,
    FolderUp,
    Search,
    Keyboard,
    ArrowUp,
    ArrowDown,
    MoreHorizontal,
    Copy,
    Link2,
    Files,
    Move,
    Pencil,
    Settings2,
    Eye,
    ImageIcon,
    FileCode,
    FileText,
    History,
    Shield,
    Tags,
    Database,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { toast } from 'sonner';

import { BucketBreadcrumb } from '@/components/bucket-breadcrumb';
import { EmptyState } from '@/components/empty-state';
import { BulkDownloadOptionsDialog, type BulkDownloadOptions } from '@/components/bulk-download-options-dialog';
import { BulkDownloadProgressDialog } from '@/components/bulk-download-progress-dialog';
import { BulkObjectTaggingDialog } from '@/components/bulk-object-tagging-dialog';
import { BulkUploadOptionsDialog, type BulkUploadOptions } from '@/components/bulk-upload-options-dialog';
import { BulkUploadProgressDialog } from '@/components/bulk-upload-progress-dialog';
import { CopyObjectsDialog } from '@/components/copy-objects-dialog';
import { DeleteObjectsDialog } from '@/components/delete-objects-dialog';
import { EditObjectMetadataDialog } from '@/components/edit-object-metadata-dialog';
import { FilePreviewDialog, useFilePreview } from '@/components/file-preview-dialog';
import { ImagePreviewDialog, hasImageExtension } from '@/components/image-preview-dialog';
import { PdfPreviewDialog, hasPdfExtension } from '@/components/pdf-preview-dialog';
import { ObjectAclDialog } from '@/components/object-acl-dialog';
import { ObjectFilterPanel } from '@/components/object-filter-panel';
import { ObjectTaggingDialog } from '@/components/object-tagging-dialog';
import { ObjectVersionsSheet } from '@/components/object-versions-sheet';
import { PresignedUrlDialog } from '@/components/presigned-url-dialog';
import { RenameObjectDialog } from '@/components/rename-object-dialog';
import { ChangeStorageClassDialog } from '@/components/change-storage-class-dialog';
import { TextPreviewDialog, hasTextExtension } from '@/components/text-preview-dialog';
import { DocumentPreviewDialog, hasDocumentExtension } from '@/components/document-preview-dialog';
import { ViewObjectMetadataDialog } from '@/components/view-object-metadata-dialog';
import { DownloadProgressDialog } from '@/components/download-progress-dialog';
import { DropZoneOverlay } from '@/components/drop-zone-overlay';
import { FolderDownloadOptionsDialog, type FolderDownloadOptions } from '@/components/folder-download-options-dialog';
import { FolderUploadOptionsDialog, type FolderUploadOptions } from '@/components/folder-upload-options-dialog';
import { FolderUploadProgressDialog } from '@/components/folder-upload-progress-dialog';
import { KeyboardShortcutsDialog } from '@/components/keyboard-shortcuts-dialog';
import { NewFolderDialog } from '@/components/new-folder-dialog';
import { ObjectContextMenu } from '@/components/object-context-menu';
import { PaginationControls, PAGE_SIZE_OPTIONS, type PageSize } from '@/components/pagination-controls';
import { UploadProgressDialog } from '@/components/upload-progress-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useKeyboardShortcuts, getModKey, type KeyboardShortcut } from '@/hooks';
import { validateConnection } from '@/lib/route-guards';
import { saveNavigationState, saveBucketViewPreferences, getBucketViewPreferences, type NavigationState, type BucketSortState } from '@/lib/store';
import { downloadObject, downloadObjectsBulk, downloadFolder } from '@/types/download';
import { uploadObject, uploadObjectsBulk, uploadFolder, type FileToUpload } from '@/types/upload';
import type { ListObjectsInput, ListObjectsResponse, S3ObjectInfo, DeleteObjectsInput, DeleteObjectsResponse } from '@/types/object';
import type { ObjectFilterConfig } from '@/types/filter';
import { DEFAULT_FILTER_CONFIG, sizeToBytes, hasActiveFilters } from '@/types/filter';

interface BucketSearchParams {
    prefix?: string;
}

export const Route = createFileRoute('/(app)/$connectionId/buckets/$bucketName')({
    validateSearch: (search: Record<string, unknown>): BucketSearchParams => {
        return {
            prefix: typeof search.prefix === 'string' ? search.prefix : undefined,
        };
    },
    beforeLoad: ({ params }) => {
        const connection = validateConnection(params.connectionId);
        if (!connection) {
            // Connection not found - redirect to connections page
            throw redirect({
                to: '/',
            });
        }
        return { connection };
    },
    component: BucketViewPage,
});

/** Represents a displayable item in the bucket view (file or folder) */
interface BucketItem {
    /** Full key/path of the item */
    key: string;
    /** Display name (without parent prefix) */
    displayName: string;
    /** Whether this is a folder or file */
    type: 'folder' | 'file';
    /** Formatted size string */
    size: string;
    /** Formatted last modified date */
    lastModified: string;
    /** Raw last modified ISO string for sorting */
    lastModifiedRaw: string;
    /** Size in bytes for sorting */
    sizeBytes: number;
    /** Storage class (e.g., STANDARD, GLACIER) */
    storageClass: string;
}

/** Sortable column identifiers */
type SortColumn = 'name' | 'size' | 'lastModified' | 'storageClass';

/** Sort direction */
type SortDirection = 'asc' | 'desc';

/** Sort state */
interface SortState {
    column: SortColumn;
    direction: SortDirection;
}

/** Local storage key for persisting sort preferences (fallback/global) */
const SORT_PREFERENCE_KEY = 'obj-bucket-sort-preference';

/** Default sort state */
const DEFAULT_SORT: SortState = { column: 'name', direction: 'asc' };

/** Load sort preference from localStorage (fallback for initial load) */
function loadSortPreference(): SortState {
    try {
        const stored = localStorage.getItem(SORT_PREFERENCE_KEY);
        if (stored) {
            const parsed = JSON.parse(stored) as SortState;
            // Validate the parsed values
            const validColumns: SortColumn[] = ['name', 'size', 'lastModified', 'storageClass'];
            const validDirections: SortDirection[] = ['asc', 'desc'];
            if (validColumns.includes(parsed.column) && validDirections.includes(parsed.direction)) {
                return parsed;
            }
        }
    } catch {
        // Ignore parsing errors
    }
    return DEFAULT_SORT;
}

/** Save sort preference to localStorage (global fallback) */
function saveSortPreference(sort: SortState): void {
    try {
        localStorage.setItem(SORT_PREFERENCE_KEY, JSON.stringify(sort));
    } catch {
        // Ignore storage errors
    }
}

/** Validate sort state */
function isValidSortState(sort: unknown): sort is SortState {
    if (!sort || typeof sort !== 'object') return false;
    const s = sort as Record<string, unknown>;
    const validColumns: SortColumn[] = ['name', 'size', 'lastModified', 'storageClass'];
    const validDirections: SortDirection[] = ['asc', 'desc'];
    return validColumns.includes(s.column as SortColumn) && validDirections.includes(s.direction as SortDirection);
}

/** Format bytes to human-readable string */
function formatSize(bytes: number): string {
    if (bytes === 0) return '-';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    const size = bytes / Math.pow(1024, i);
    return `${size.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/** Parse formatted size string back to bytes */
function parseSize(sizeStr: string): number {
    if (sizeStr === '-') return 0;
    const units: Record<string, number> = {
        B: 1,
        KB: 1024,
        MB: 1024 ** 2,
        GB: 1024 ** 3,
        TB: 1024 ** 4,
    };
    const match = sizeStr.match(/^([\d.]+)\s*(B|KB|MB|GB|TB)$/);
    if (!match) return 0;
    return Math.round(parseFloat(match[1]) * (units[match[2]] || 1));
}

/** Format ISO date string to readable format */
function formatDate(isoDate: string): string {
    if (!isoDate) return '-';
    try {
        const date = new Date(isoDate);
        return date.toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    } catch {
        return isoDate;
    }
}

/** Extract display name from a full key, given the current prefix */
function getDisplayName(key: string, prefix: string): string {
    return key.slice(prefix.length);
}

function BucketViewPage() {
    const { connectionId, bucketName } = Route.useParams();
    const { prefix = '' } = Route.useSearch();
    const navigate = useNavigate();

    // Object listing state
    const [items, setItems] = useState<BucketItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Pagination state
    const [pageSize, setPageSize] = useState<PageSize>(PAGE_SIZE_OPTIONS[1]); // Default 100
    const [currentPage, setCurrentPage] = useState(1);
    const [continuationTokens, setContinuationTokens] = useState<(string | undefined)[]>([undefined]); // Stack of tokens for each page
    const [nextContinuationToken, setNextContinuationToken] = useState<string | undefined>(undefined);
    const [isTruncated, setIsTruncated] = useState(false);

    // Download state
    const [downloadDialogOpen, setDownloadDialogOpen] = useState(false);
    const [currentDownloadId, setCurrentDownloadId] = useState<string | null>(null);

    // Bulk download state
    const [bulkDownloadOptionsOpen, setBulkDownloadOptionsOpen] = useState(false);
    const [bulkDownloadDialogOpen, setBulkDownloadDialogOpen] = useState(false);
    const [currentBulkDownloadId, setCurrentBulkDownloadId] = useState<string | null>(null);

    // Upload state
    const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
    const [currentUploadId, setCurrentUploadId] = useState<string | null>(null);

    // Bulk upload state
    const [bulkUploadOptionsOpen, setBulkUploadOptionsOpen] = useState(false);
    const [bulkUploadDialogOpen, setBulkUploadDialogOpen] = useState(false);
    const [currentBulkUploadId, setCurrentBulkUploadId] = useState<string | null>(null);
    const [selectedFilesToUpload, setSelectedFilesToUpload] = useState<FileToUpload[]>([]);

    // Selection state
    const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
    const [lastSelectedIndex, setLastSelectedIndex] = useState<number | null>(null);

    // Delete dialog state
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [objectsToDelete, setObjectsToDelete] = useState<S3ObjectInfo[]>([]);

    // Copy dialog state
    const [copyDialogOpen, setCopyDialogOpen] = useState(false);
    const [objectsToCopy, setObjectsToCopy] = useState<S3ObjectInfo[]>([]);

    // Move dialog state (reuses copy dialog with mode='move')
    const [moveDialogOpen, setMoveDialogOpen] = useState(false);
    const [objectsToMove, setObjectsToMove] = useState<S3ObjectInfo[]>([]);

    // New folder dialog state
    const [newFolderDialogOpen, setNewFolderDialogOpen] = useState(false);

    // Folder download state
    const [folderDownloadOptionsOpen, setFolderDownloadOptionsOpen] = useState(false);
    const [folderToDownload, setFolderToDownload] = useState<string | null>(null);
    const [folderDownloadDialogOpen, setFolderDownloadDialogOpen] = useState(false);
    const [currentFolderDownloadId, setCurrentFolderDownloadId] = useState<string | null>(null);

    // Folder upload state
    const [folderUploadOptionsOpen, setFolderUploadOptionsOpen] = useState(false);
    const [folderUploadDialogOpen, setFolderUploadDialogOpen] = useState(false);
    const [currentFolderUploadId, setCurrentFolderUploadId] = useState<string | null>(null);

    // Drag and drop state
    const [isDragOver, setIsDragOver] = useState(false);
    const dragCounterRef = useRef(0);

    // Search filter state
    const [searchFilter, setSearchFilter] = useState('');
    const [isSearchVisible, setIsSearchVisible] = useState(false);
    const searchInputRef = useRef<HTMLInputElement>(null);

    // Sort state - persisted to localStorage and Tauri store per bucket
    const [sortState, setSortState] = useState<SortState>(loadSortPreference);

    // Advanced filter state
    const [advancedFilterConfig, setAdvancedFilterConfig] = useState<ObjectFilterConfig>(DEFAULT_FILTER_CONFIG);

    // Track if bucket preferences have been loaded
    const preferencesLoadedRef = useRef(false);

    // Keyboard shortcuts help dialog state
    const [shortcutsDialogOpen, setShortcutsDialogOpen] = useState(false);

    // Edit metadata dialog state
    const [editMetadataDialogOpen, setEditMetadataDialogOpen] = useState(false);
    const [objectToEditMetadata, setObjectToEditMetadata] = useState<BucketItem | null>(null);

    // View metadata dialog state
    const [viewMetadataDialogOpen, setViewMetadataDialogOpen] = useState(false);
    const [objectToViewMetadata, setObjectToViewMetadata] = useState<BucketItem | null>(null);

    // Image preview dialog state
    const [imagePreviewDialogOpen, setImagePreviewDialogOpen] = useState(false);
    const [objectToPreview, setObjectToPreview] = useState<BucketItem | null>(null);

    // Text preview dialog state
    const [textPreviewDialogOpen, setTextPreviewDialogOpen] = useState(false);
    const [objectToTextPreview, setObjectToTextPreview] = useState<BucketItem | null>(null);

    // PDF preview dialog state
    const [pdfPreviewDialogOpen, setPdfPreviewDialogOpen] = useState(false);
    const [objectToPdfPreview, setObjectToPdfPreview] = useState<BucketItem | null>(null);

    // Document preview dialog state
    const [documentPreviewDialogOpen, setDocumentPreviewDialogOpen] = useState(false);
    const [objectToDocumentPreview, setObjectToDocumentPreview] = useState<BucketItem | null>(null);

    // Unified file preview dialog state (centralized preview system)
    const { isOpen: filePreviewOpen, item: filePreviewItem, openPreview: handleUnifiedPreview, closePreview: closeFilePreview } = useFilePreview();

    // Presigned URL dialog state
    const [presignedUrlDialogOpen, setPresignedUrlDialogOpen] = useState(false);
    const [objectForPresignedUrl, setObjectForPresignedUrl] = useState<BucketItem | null>(null);

    // Object versions sheet state
    const [versionsSheetOpen, setVersionsSheetOpen] = useState(false);
    const [objectForVersions, setObjectForVersions] = useState<BucketItem | null>(null);

    // Object ACL dialog state
    const [aclDialogOpen, setAclDialogOpen] = useState(false);
    const [objectForAcl, setObjectForAcl] = useState<BucketItem | null>(null);

    // Object tagging dialog state
    const [taggingDialogOpen, setTaggingDialogOpen] = useState(false);
    const [objectForTagging, setObjectForTagging] = useState<BucketItem | null>(null);

    // Bulk tagging dialog state
    const [bulkTaggingDialogOpen, setBulkTaggingDialogOpen] = useState(false);

    // Rename dialog state
    const [renameDialogOpen, setRenameDialogOpen] = useState(false);
    const [objectToRename, setObjectToRename] = useState<BucketItem | null>(null);

    // Change storage class dialog state
    const [storageClassDialogOpen, setStorageClassDialogOpen] = useState(false);
    const [objectForStorageClass, setObjectForStorageClass] = useState<BucketItem | null>(null);

    // Fetch objects with pagination support
    const fetchObjects = useCallback(
        async (continuationToken?: string) => {
            setIsLoading(true);
            setError(null);

            try {
                const input: ListObjectsInput = {
                    bucketName,
                    connectionId,
                    prefix: prefix || undefined,
                    delimiter: '/', // Use delimiter to get folder-like listing
                    maxKeys: pageSize,
                    continuationToken,
                };

                const response = await invoke<ListObjectsResponse>('list_objects', {
                    input,
                });

                // Store pagination info
                setNextContinuationToken(response.nextContinuationToken);
                setIsTruncated(response.isTruncated);

                // Convert common prefixes (folders) to BucketItems
                const folderItems: BucketItem[] = response.commonPrefixes.map((folderPrefix) => ({
                    key: folderPrefix,
                    displayName: getDisplayName(folderPrefix, prefix),
                    type: 'folder' as const,
                    size: '-',
                    lastModified: '-',
                    lastModifiedRaw: '',
                    sizeBytes: 0,
                    storageClass: '-',
                }));

                // Convert objects (files) to BucketItems
                const fileItems: BucketItem[] = response.objects
                    .filter((obj: S3ObjectInfo) => {
                        // Exclude the prefix itself if it appears as an object (empty folder marker)
                        return obj.key !== prefix;
                    })
                    .map((obj: S3ObjectInfo) => ({
                        key: obj.key,
                        displayName: getDisplayName(obj.key, prefix),
                        type: 'file' as const,
                        size: formatSize(obj.size),
                        lastModified: formatDate(obj.lastModified),
                        lastModifiedRaw: obj.lastModified,
                        sizeBytes: obj.size,
                        storageClass: obj.storageClass ?? 'STANDARD',
                    }));

                // Folders first, then files
                setItems([...folderItems, ...fileItems]);
            } catch (err) {
                console.error('Failed to list objects:', err);
                setError(err instanceof Error ? err.message : String(err));
            } finally {
                setIsLoading(false);
            }
        },
        [bucketName, connectionId, prefix, pageSize],
    );

    // Fetch objects on mount and when dependencies change
    useEffect(() => {
        const token = continuationTokens[currentPage - 1];
        fetchObjects(token);
    }, [fetchObjects, currentPage, continuationTokens]);

    // Reset pagination when prefix changes
    useEffect(() => {
        setCurrentPage(1);
        setContinuationTokens([undefined]);
        setNextContinuationToken(undefined);
        setIsTruncated(false);
    }, [prefix]);

    // Save navigation state whenever route changes
    useEffect(() => {
        const state: NavigationState = {
            path: `/${connectionId}/buckets/${bucketName}${prefix ? `?prefix=${encodeURIComponent(prefix)}` : ''}`,
            connectionId,
            bucketName,
            prefix: prefix || undefined,
            timestamp: Date.now(),
        };
        saveNavigationState(state).catch((err) => {
            console.error('Failed to save navigation state:', err);
        });
    }, [connectionId, bucketName, prefix]);

    // Load and apply bucket-specific preferences on mount
    useEffect(() => {
        if (preferencesLoadedRef.current) return;
        preferencesLoadedRef.current = true;

        const loadPreferences = async () => {
            try {
                const preferences = await getBucketViewPreferences(connectionId, bucketName);
                if (preferences) {
                    // Apply saved sort state if valid
                    if (preferences.sort && isValidSortState(preferences.sort)) {
                        setSortState(preferences.sort);
                    }
                    // Apply saved page size if valid
                    if (preferences.pageSize && PAGE_SIZE_OPTIONS.includes(preferences.pageSize as PageSize)) {
                        setPageSize(preferences.pageSize as PageSize);
                    }
                }
            } catch (err) {
                console.error('Failed to load bucket preferences:', err);
            }
        };

        loadPreferences();
    }, [connectionId, bucketName]);

    // Save sort state changes to both localStorage (global) and Tauri store (per-bucket)
    useEffect(() => {
        // Save to localStorage as global fallback
        saveSortPreference(sortState);

        // Save to Tauri store per bucket
        saveBucketViewPreferences(connectionId, bucketName, {
            sort: sortState as BucketSortState,
        }).catch((err) => {
            console.error('Failed to save sort preference:', err);
        });
    }, [connectionId, bucketName, sortState]);

    // Save page size changes to Tauri store per bucket
    useEffect(() => {
        saveBucketViewPreferences(connectionId, bucketName, {
            pageSize,
        }).catch((err) => {
            console.error('Failed to save page size preference:', err);
        });
    }, [connectionId, bucketName, pageSize]);

    // Handle page size change - reset to first page
    const handlePageSizeChange = useCallback((newSize: PageSize) => {
        setPageSize(newSize);
        setCurrentPage(1);
        setContinuationTokens([undefined]);
    }, []);

    // Handle next page navigation
    const handleNextPage = useCallback(() => {
        if (nextContinuationToken && isTruncated) {
            setContinuationTokens((prev) => {
                const newTokens = [...prev];
                // Store the token for the next page
                newTokens[currentPage] = nextContinuationToken;
                return newTokens;
            });
            setCurrentPage((prev) => prev + 1);
        }
    }, [nextContinuationToken, isTruncated, currentPage]);

    // Handle previous page navigation
    const handlePreviousPage = useCallback(() => {
        if (currentPage > 1) {
            setCurrentPage((prev) => prev - 1);
        }
    }, [currentPage]);

    // Handle file download
    const handleDownload = useCallback(
        async (objectKey: string) => {
            try {
                const response = await downloadObject({
                    bucketName,
                    connectionId,
                    objectKey,
                });
                setCurrentDownloadId(response.downloadId);
                setDownloadDialogOpen(true);
            } catch (error) {
                console.error('Failed to start download:', error);
            }
        },
        [bucketName, connectionId],
    );

    // Close download dialog
    const handleCloseDownloadDialog = useCallback(() => {
        setDownloadDialogOpen(false);
        setCurrentDownloadId(null);
    }, []);

    // Open bulk download options dialog
    const handleBulkDownloadClick = useCallback(() => {
        if (selectedKeys.size === 0) return;
        setBulkDownloadOptionsOpen(true);
    }, [selectedKeys.size]);

    // Handle bulk download with options
    const handleBulkDownload = useCallback(
        async (options: BulkDownloadOptions) => {
            setBulkDownloadOptionsOpen(false);

            const keysToDownload = Array.from(selectedKeys);
            if (keysToDownload.length === 0) return;

            try {
                const response = await downloadObjectsBulk({
                    bucketName,
                    connectionId,
                    objectKeys: keysToDownload,
                    downloadPath: options.downloadPath,
                    preserveStructure: options.preserveStructure,
                    conflictStrategy: options.conflictStrategy,
                    stripPrefix: prefix || undefined,
                });
                setCurrentBulkDownloadId(response.bulkDownloadId);
                setBulkDownloadDialogOpen(true);
            } catch (error) {
                console.error('Failed to start bulk download:', error);
            }
        },
        [bucketName, connectionId, selectedKeys, prefix],
    );

    // Close bulk download dialogs
    const handleCloseBulkDownloadOptionsDialog = useCallback(() => {
        setBulkDownloadOptionsOpen(false);
    }, []);

    const handleCloseBulkDownloadDialog = useCallback(() => {
        setBulkDownloadDialogOpen(false);
        setCurrentBulkDownloadId(null);
        // Optionally clear selection after successful download
        setSelectedKeys(new Set());
    }, []);

    // Handle file upload (supports both single and multiple files)
    const handleUpload = useCallback(async () => {
        try {
            // Open file picker dialog with multiple selection enabled
            const selected = await open({
                multiple: true,
                title: 'Select files to upload',
            });

            if (!selected) return; // User cancelled

            // Handle selected files - can be string (single file) or string[] (multiple files)
            const selectedPaths = Array.isArray(selected) ? selected : [selected];

            if (selectedPaths.length === 0) return;

            if (selectedPaths.length === 1) {
                // Single file - use the simple upload flow
                // Open dialog first to establish event listener before upload starts
                setUploadDialogOpen(true);

                try {
                    const response = await uploadObject({
                        bucketName,
                        connectionId,
                        filePath: selectedPaths[0],
                        prefix: prefix || undefined,
                    });

                    setCurrentUploadId(response.uploadId);
                } catch (error) {
                    console.error('Failed to start upload:', error);
                    // Close dialog on error
                    setUploadDialogOpen(false);
                }
            } else {
                // Multiple files - prepare for bulk upload
                const filesToUpload: FileToUpload[] = selectedPaths.map((filePath) => {
                    // Extract filename from path
                    const fileName = filePath.split(/[/\\]/).pop() || filePath;
                    // Build object key with current prefix
                    const objectKey = prefix ? `${prefix}${fileName}` : fileName;
                    return {
                        filePath,
                        objectKey,
                    };
                });

                setSelectedFilesToUpload(filesToUpload);
                setBulkUploadOptionsOpen(true);
            }
        } catch (error) {
            console.error('Failed to open file picker:', error);
        }
    }, [bucketName, connectionId, prefix]);

    // Handle bulk upload with options
    const handleBulkUpload = useCallback(
        async (options: BulkUploadOptions) => {
            setBulkUploadOptionsOpen(false);

            if (selectedFilesToUpload.length === 0) return;

            // Open dialog first to establish event listener before upload starts
            setBulkUploadDialogOpen(true);

            try {
                const response = await uploadObjectsBulk({
                    bucketName,
                    connectionId,
                    files: selectedFilesToUpload,
                    conflictStrategy: options.conflictStrategy,
                });

                setCurrentBulkUploadId(response.bulkUploadId);
            } catch (error) {
                console.error('Failed to start bulk upload:', error);
                // Close dialog on error
                setBulkUploadDialogOpen(false);
            }
        },
        [bucketName, connectionId, selectedFilesToUpload],
    );

    // Close bulk upload dialogs
    const handleCloseBulkUploadOptionsDialog = useCallback(() => {
        setBulkUploadOptionsOpen(false);
        setSelectedFilesToUpload([]);
    }, []);

    const handleCloseBulkUploadDialog = useCallback(() => {
        setBulkUploadDialogOpen(false);
        setCurrentBulkUploadId(null);
        setSelectedFilesToUpload([]);
        // Refresh the object list after upload
        fetchObjects();
    }, [fetchObjects]);

    // Open folder upload options dialog
    const handleFolderUploadClick = useCallback(() => {
        setFolderUploadOptionsOpen(true);
    }, []);

    // Handle folder upload with options
    const handleFolderUpload = useCallback(
        async (options: FolderUploadOptions) => {
            setFolderUploadOptionsOpen(false);

            // Open dialog first to establish event listener before upload starts
            setFolderUploadDialogOpen(true);

            try {
                const response = await uploadFolder({
                    bucketName,
                    connectionId,
                    folderPath: options.folderPath,
                    destinationPrefix: prefix || undefined,
                    uploadMode: options.uploadMode,
                    conflictStrategy: options.conflictStrategy,
                    includeEmptyDirectories: options.includeEmptyDirectories,
                });

                setCurrentFolderUploadId(response.folderUploadId);
            } catch (error) {
                console.error('Failed to start folder upload:', error);
                // Close dialog on error
                setFolderUploadDialogOpen(false);
            }
        },
        [bucketName, connectionId, prefix],
    );

    // Close folder upload dialogs
    const handleCloseFolderUploadOptionsDialog = useCallback(() => {
        setFolderUploadOptionsOpen(false);
    }, []);

    const handleCloseFolderUploadDialog = useCallback(() => {
        setFolderUploadDialogOpen(false);
        setCurrentFolderUploadId(null);
        // Refresh the object list after upload
        fetchObjects();
    }, [fetchObjects]);

    // Close upload dialog and refresh list
    const handleCloseUploadDialog = useCallback(() => {
        setUploadDialogOpen(false);
        setCurrentUploadId(null);
        // Refresh the object list after upload
        fetchObjects();
    }, [fetchObjects]);

    // Handle navigation to a folder or parent directory
    const handleNavigate = (newPrefix: string) => {
        navigate({
            to: '/$connectionId/buckets/$bucketName',
            params: { connectionId, bucketName },
            search: newPrefix ? { prefix: newPrefix } : {},
        });
    };

    // Handle clicking on a folder in the object list
    const handleFolderClick = (folderKey: string) => {
        // folderKey is the full key of the folder (e.g., "documents/" or "documents/reports/")
        handleNavigate(folderKey);
    };

    // Handle refresh button click
    const handleRefresh = () => {
        const token = continuationTokens[currentPage - 1];
        fetchObjects(token);
    };

    // Clear selection when prefix changes
    useEffect(() => {
        setSelectedKeys(new Set());
        setLastSelectedIndex(null);
    }, [prefix]);

    // Get file items only (for selection purposes)
    const fileItems = useMemo(() => items.filter((item) => item.type === 'file'), [items]);

    // Filter items based on search input and advanced filters
    const filteredItems = useMemo(() => {
        let result = items;

        // Apply basic search filter (legacy search bar)
        if (searchFilter.trim()) {
            const lowerFilter = searchFilter.toLowerCase();
            result = result.filter((item) => item.displayName.toLowerCase().startsWith(lowerFilter));
        }

        // Apply advanced filters if any are active
        if (hasActiveFilters(advancedFilterConfig)) {
            result = result.filter((item) => {
                // Folders are always shown (not filtered by advanced filters)
                if (item.type === 'folder') return true;

                const checks: boolean[] = [];

                // Name filter
                if (advancedFilterConfig.nameFilter?.trim()) {
                    const lowerName = item.displayName.toLowerCase();
                    const lowerFilter = advancedFilterConfig.nameFilter.toLowerCase();
                    let nameMatch = false;
                    switch (advancedFilterConfig.nameMatchMode) {
                        case 'starts-with':
                            nameMatch = lowerName.startsWith(lowerFilter);
                            break;
                        case 'contains':
                            nameMatch = lowerName.includes(lowerFilter);
                            break;
                        case 'ends-with':
                            nameMatch = lowerName.endsWith(lowerFilter);
                            break;
                        case 'exact':
                            nameMatch = lowerName === lowerFilter;
                            break;
                        default:
                            nameMatch = lowerName.startsWith(lowerFilter);
                    }
                    checks.push(nameMatch);
                }

                // Size range filter
                if (advancedFilterConfig.sizeRange?.minValue !== undefined || advancedFilterConfig.sizeRange?.maxValue !== undefined) {
                    const minBytes =
                        advancedFilterConfig.sizeRange?.minValue !== undefined
                            ? sizeToBytes(advancedFilterConfig.sizeRange.minValue, advancedFilterConfig.sizeRange.minUnit)
                            : 0;
                    const maxBytes =
                        advancedFilterConfig.sizeRange?.maxValue !== undefined
                            ? sizeToBytes(advancedFilterConfig.sizeRange.maxValue, advancedFilterConfig.sizeRange.maxUnit)
                            : Infinity;
                    checks.push(item.sizeBytes >= minBytes && item.sizeBytes <= maxBytes);
                }

                // Date range filter
                if (advancedFilterConfig.dateRange?.startDate || advancedFilterConfig.dateRange?.endDate) {
                    if (item.lastModifiedRaw) {
                        const itemDate = new Date(item.lastModifiedRaw);
                        let dateMatch = true;
                        if (advancedFilterConfig.dateRange.startDate) {
                            const startDate = new Date(advancedFilterConfig.dateRange.startDate);
                            startDate.setHours(0, 0, 0, 0);
                            dateMatch = dateMatch && itemDate >= startDate;
                        }
                        if (advancedFilterConfig.dateRange.endDate) {
                            const endDate = new Date(advancedFilterConfig.dateRange.endDate);
                            endDate.setHours(23, 59, 59, 999);
                            dateMatch = dateMatch && itemDate <= endDate;
                        }
                        checks.push(dateMatch);
                    } else {
                        checks.push(false);
                    }
                }

                // Storage class filter
                if ((advancedFilterConfig.storageClasses?.length ?? 0) > 0) {
                    checks.push(advancedFilterConfig.storageClasses!.includes(item.storageClass as never));
                }

                // Extension filter
                if ((advancedFilterConfig.extensions?.length ?? 0) > 0) {
                    const extension = item.displayName.split('.').pop()?.toLowerCase() ?? '';
                    checks.push(advancedFilterConfig.extensions!.includes(extension));
                }

                // Apply logic (AND/OR)
                if (checks.length === 0) return true;
                return advancedFilterConfig.logic === 'AND' ? checks.every((c) => c) : checks.some((c) => c);
            });
        }

        return result;
    }, [items, searchFilter, advancedFilterConfig]);

    // Sort filtered items - folders first, then files sorted by selected column
    const sortedItems = useMemo(() => {
        const folders = filteredItems.filter((item) => item.type === 'folder');
        const files = filteredItems.filter((item) => item.type === 'file');

        // Sort folders alphabetically by name (always)
        const sortedFolders = [...folders].sort((a, b) => a.displayName.localeCompare(b.displayName));

        // Sort files by the selected column
        const sortedFiles = [...files].sort((a, b) => {
            let comparison = 0;

            switch (sortState.column) {
                case 'name':
                    comparison = a.displayName.localeCompare(b.displayName);
                    break;
                case 'size':
                    comparison = a.sizeBytes - b.sizeBytes;
                    break;
                case 'lastModified':
                    // Compare ISO date strings (they sort correctly as strings)
                    comparison = a.lastModifiedRaw.localeCompare(b.lastModifiedRaw);
                    break;
                case 'storageClass':
                    comparison = a.storageClass.localeCompare(b.storageClass);
                    break;
            }

            return sortState.direction === 'asc' ? comparison : -comparison;
        });

        return [...sortedFolders, ...sortedFiles];
    }, [filteredItems, sortState]);

    // Handle column header click for sorting
    const handleSort = useCallback((column: SortColumn) => {
        setSortState((prev) => {
            const newState: SortState =
                prev.column === column ? { column, direction: prev.direction === 'asc' ? 'desc' : 'asc' } : { column, direction: 'asc' };
            saveSortPreference(newState);
            return newState;
        });
    }, []);

    // Check if any dialog is open (to disable shortcuts)
    const isAnyDialogOpen = useMemo(
        () =>
            deleteDialogOpen ||
            copyDialogOpen ||
            moveDialogOpen ||
            newFolderDialogOpen ||
            downloadDialogOpen ||
            uploadDialogOpen ||
            bulkDownloadOptionsOpen ||
            bulkDownloadDialogOpen ||
            bulkUploadOptionsOpen ||
            bulkUploadDialogOpen ||
            folderDownloadOptionsOpen ||
            folderDownloadDialogOpen ||
            folderUploadOptionsOpen ||
            folderUploadDialogOpen ||
            shortcutsDialogOpen ||
            imagePreviewDialogOpen ||
            textPreviewDialogOpen ||
            pdfPreviewDialogOpen ||
            documentPreviewDialogOpen ||
            filePreviewOpen ||
            presignedUrlDialogOpen ||
            versionsSheetOpen ||
            aclDialogOpen ||
            renameDialogOpen ||
            storageClassDialogOpen ||
            taggingDialogOpen ||
            bulkTaggingDialogOpen,
        [
            deleteDialogOpen,
            copyDialogOpen,
            moveDialogOpen,
            newFolderDialogOpen,
            downloadDialogOpen,
            uploadDialogOpen,
            bulkDownloadOptionsOpen,
            bulkDownloadDialogOpen,
            bulkUploadOptionsOpen,
            bulkUploadDialogOpen,
            folderDownloadOptionsOpen,
            folderDownloadDialogOpen,
            folderUploadOptionsOpen,
            folderUploadDialogOpen,
            shortcutsDialogOpen,
            imagePreviewDialogOpen,
            textPreviewDialogOpen,
            pdfPreviewDialogOpen,
            documentPreviewDialogOpen,
            filePreviewOpen,
            presignedUrlDialogOpen,
            versionsSheetOpen,
            aclDialogOpen,
            renameDialogOpen,
            storageClassDialogOpen,
            taggingDialogOpen,
            bulkTaggingDialogOpen,
        ],
    );

    // Define keyboard shortcuts
    const shortcuts: KeyboardShortcut[] = useMemo(
        () => [
            // F5 - Refresh
            {
                key: 'f5',
                handler: () => {
                    const token = continuationTokens[currentPage - 1];
                    fetchObjects(token);
                },
                description: 'Refresh',
                enabled: !isAnyDialogOpen,
            },
            // Delete - Delete selected
            {
                key: 'delete',
                handler: () => {
                    if (selectedKeys.size > 0) {
                        const selectedObjects = fileItems
                            .filter((item) => selectedKeys.has(item.key))
                            .map((item) => ({
                                key: item.key,
                                size: parseSize(item.size),
                                lastModified: item.lastModified,
                                storageClass: item.storageClass,
                            }));
                        if (selectedObjects.length > 0) {
                            setObjectsToDelete(selectedObjects);
                            setDeleteDialogOpen(true);
                        }
                    }
                },
                description: 'Delete selected',
                enabled: !isAnyDialogOpen && selectedKeys.size > 0,
            },
            // Ctrl/Cmd+U - Upload
            {
                key: 'u',
                modKey: true,
                handler: handleUpload,
                description: 'Upload files',
                enabled: !isAnyDialogOpen,
            },
            // Ctrl/Cmd+D - Download selected
            {
                key: 'd',
                modKey: true,
                handler: () => {
                    if (selectedKeys.size > 0) {
                        setBulkDownloadOptionsOpen(true);
                    }
                },
                description: 'Download selected',
                enabled: !isAnyDialogOpen && selectedKeys.size > 0,
            },
            // Ctrl/Cmd+F - Focus search
            {
                key: 'f',
                modKey: true,
                handler: () => {
                    setIsSearchVisible(true);
                    // Focus the search input after render
                    setTimeout(() => searchInputRef.current?.focus(), 0);
                },
                description: 'Search/filter',
                enabled: !isAnyDialogOpen,
            },
            // Ctrl/Cmd+Shift+N - New folder
            {
                key: 'n',
                modKey: true,
                shiftKey: true,
                handler: () => setNewFolderDialogOpen(true),
                description: 'New folder',
                enabled: !isAnyDialogOpen,
            },
            // ? - Show shortcuts help
            {
                key: '?',
                handler: () => setShortcutsDialogOpen(true),
                description: 'Show shortcuts',
                enabled: !isAnyDialogOpen,
            },
            // Escape - Clear selection or close search
            {
                key: 'escape',
                handler: () => {
                    if (isSearchVisible) {
                        setIsSearchVisible(false);
                        setSearchFilter('');
                    } else if (selectedKeys.size > 0) {
                        setSelectedKeys(new Set());
                        setLastSelectedIndex(null);
                    }
                },
                description: 'Clear selection',
                enabled: !isAnyDialogOpen,
            },
            // Ctrl/Cmd+A - Select all
            {
                key: 'a',
                modKey: true,
                handler: () => {
                    if (fileItems.length > 0) {
                        setSelectedKeys(new Set(fileItems.map((item) => item.key)));
                        setLastSelectedIndex(fileItems.length - 1);
                    }
                },
                description: 'Select all',
                enabled: !isAnyDialogOpen,
            },
        ],
        [continuationTokens, currentPage, fetchObjects, selectedKeys, fileItems, handleUpload, isAnyDialogOpen, isSearchVisible],
    );

    // Register keyboard shortcuts
    useKeyboardShortcuts({
        shortcuts,
        enabled: true,
    });

    // Check if all files are selected
    const allFilesSelected = fileItems.length > 0 && fileItems.every((item) => selectedKeys.has(item.key));
    const someFilesSelected = fileItems.some((item) => selectedKeys.has(item.key));

    // Toggle selection for a single item (via checkbox)
    const handleToggleSelect = useCallback(
        (key: string) => {
            const index = fileItems.findIndex((item) => item.key === key);
            setLastSelectedIndex(index >= 0 ? index : null);
            setSelectedKeys((prev) => {
                const newSet = new Set(prev);
                if (newSet.has(key)) {
                    newSet.delete(key);
                } else {
                    newSet.add(key);
                }
                return newSet;
            });
        },
        [fileItems],
    );

    // Toggle selection for all files
    const handleToggleSelectAll = useCallback(() => {
        if (allFilesSelected) {
            // Deselect all
            setSelectedKeys(new Set());
            setLastSelectedIndex(null);
        } else {
            // Select all files
            setSelectedKeys(new Set(fileItems.map((item) => item.key)));
            setLastSelectedIndex(fileItems.length - 1);
        }
    }, [allFilesSelected, fileItems]);

    // Handle row click with modifier keys (shift for range, ctrl/cmd for toggle)
    const handleRowClick = useCallback(
        (item: BucketItem, index: number, event: React.MouseEvent) => {
            // Only handle file rows, not folders
            if (item.type !== 'file') return;

            const isShiftKey = event.shiftKey;
            const isCtrlOrCmd = event.ctrlKey || event.metaKey;

            if (isShiftKey && lastSelectedIndex !== null) {
                // Shift-click: select range from last selected to current
                const start = Math.min(lastSelectedIndex, index);
                const end = Math.max(lastSelectedIndex, index);
                const keysInRange = fileItems.slice(start, end + 1).map((f) => f.key);

                setSelectedKeys((prev) => {
                    const newSet = new Set(prev);
                    keysInRange.forEach((key) => newSet.add(key));
                    return newSet;
                });
                // Don't update lastSelectedIndex on shift-click to allow extending the range
            } else if (isCtrlOrCmd) {
                // Ctrl/Cmd-click: toggle individual selection
                setLastSelectedIndex(index);
                setSelectedKeys((prev) => {
                    const newSet = new Set(prev);
                    if (newSet.has(item.key)) {
                        newSet.delete(item.key);
                    } else {
                        newSet.add(item.key);
                    }
                    return newSet;
                });
            } else {
                // Regular click: select only this item (clear others)
                setLastSelectedIndex(index);
                setSelectedKeys(new Set([item.key]));
            }
        },
        [fileItems, lastSelectedIndex],
    );

    // Clear selection (for use with Escape key or clear button)
    const handleClearSelection = useCallback(() => {
        setSelectedKeys(new Set());
        setLastSelectedIndex(null);
    }, []);

    // Select a single item (used by context menu when opened on unselected item)
    const handleSelectSingle = useCallback(
        (key: string) => {
            const index = fileItems.findIndex((item) => item.key === key);
            setLastSelectedIndex(index >= 0 ? index : null);
            setSelectedKeys(new Set([key]));
        },
        [fileItems],
    );

    // Convert selected keys to S3ObjectInfo array for deletion
    const getSelectedObjects = useCallback((): S3ObjectInfo[] => {
        return fileItems
            .filter((item) => selectedKeys.has(item.key))
            .map((item) => ({
                key: item.key,
                size: parseSize(item.size),
                lastModified: item.lastModified,
                storageClass: item.storageClass,
            }));
    }, [fileItems, selectedKeys]);

    // Open delete dialog for selected objects
    const handleDeleteSelected = useCallback(() => {
        const selectedObjects = getSelectedObjects();
        if (selectedObjects.length > 0) {
            setObjectsToDelete(selectedObjects);
            setDeleteDialogOpen(true);
        }
    }, [getSelectedObjects]);

    // Open delete dialog for a single object
    const handleDeleteSingle = useCallback((item: BucketItem) => {
        const objectInfo: S3ObjectInfo = {
            key: item.key,
            size: parseSize(item.size),
            lastModified: item.lastModified,
            storageClass: item.storageClass,
        };
        setObjectsToDelete([objectInfo]);
        setDeleteDialogOpen(true);
    }, []);

    // Handle delete objects API call
    const handleDeleteObjects = useCallback(async (bucket: string, objectKeys: string[], connId: string): Promise<DeleteObjectsResponse> => {
        const input: DeleteObjectsInput = {
            bucketName: bucket,
            connectionId: connId,
            objectKeys,
        };
        return await invoke<DeleteObjectsResponse>('delete_objects', { input });
    }, []);

    // Close delete dialog and refresh
    const handleCloseDeleteDialog = useCallback(() => {
        setDeleteDialogOpen(false);
        setObjectsToDelete([]);
        // Clear selection and refresh list
        setSelectedKeys(new Set());
        fetchObjects();
    }, [fetchObjects]);

    // Open copy dialog for selected objects
    const handleCopySelected = useCallback(() => {
        const selectedObjects = getSelectedObjects();
        if (selectedObjects.length > 0) {
            setObjectsToCopy(selectedObjects);
            setCopyDialogOpen(true);
        }
    }, [getSelectedObjects]);

    // Open copy dialog for a single object
    const handleCopySingle = useCallback((item: BucketItem) => {
        const objectInfo: S3ObjectInfo = {
            key: item.key,
            size: parseSize(item.size),
            lastModified: item.lastModified,
            storageClass: item.storageClass,
        };
        setObjectsToCopy([objectInfo]);
        setCopyDialogOpen(true);
    }, []);

    // Close copy dialog and refresh
    const handleCloseCopyDialog = useCallback(() => {
        setCopyDialogOpen(false);
        setObjectsToCopy([]);
    }, []);

    // Handle copy complete (refresh list if copying to same bucket)
    const handleCopyComplete = useCallback(() => {
        // Refresh the object list to show any copied items
        fetchObjects();
    }, [fetchObjects]);

    // Open move dialog for selected objects
    const handleMoveSelected = useCallback(() => {
        const selectedObjects = getSelectedObjects();
        if (selectedObjects.length > 0) {
            setObjectsToMove(selectedObjects);
            setMoveDialogOpen(true);
        }
    }, [getSelectedObjects]);

    // Open move dialog for a single object
    const handleMoveSingle = useCallback((item: BucketItem) => {
        const objectInfo: S3ObjectInfo = {
            key: item.key,
            size: parseSize(item.size),
            lastModified: item.lastModified,
            storageClass: item.storageClass,
        };
        setObjectsToMove([objectInfo]);
        setMoveDialogOpen(true);
    }, []);

    // Open edit metadata dialog for a single object
    const handleEditMetadata = useCallback((item: BucketItem) => {
        setObjectToEditMetadata(item);
        setEditMetadataDialogOpen(true);
    }, []);

    // Open view metadata dialog for a single object
    const handleViewMetadata = useCallback((item: BucketItem) => {
        setObjectToViewMetadata(item);
        setViewMetadataDialogOpen(true);
    }, []);

    // Open image preview dialog for an image file
    const handlePreview = useCallback((item: BucketItem) => {
        setObjectToPreview(item);
        setImagePreviewDialogOpen(true);
    }, []);

    // Open text preview dialog for a text file
    const handleTextPreview = useCallback((item: BucketItem) => {
        setObjectToTextPreview(item);
        setTextPreviewDialogOpen(true);
    }, []);

    // Open PDF preview dialog for a PDF file
    const handlePdfPreview = useCallback((item: BucketItem) => {
        setObjectToPdfPreview(item);
        setPdfPreviewDialogOpen(true);
    }, []);

    // Open document preview dialog for an Office document
    const handleDocumentPreview = useCallback((item: BucketItem) => {
        setObjectToDocumentPreview(item);
        setDocumentPreviewDialogOpen(true);
    }, []);

    // Open presigned URL dialog for a file
    const handleGetPresignedUrl = useCallback((item: BucketItem) => {
        setObjectForPresignedUrl(item);
        setPresignedUrlDialogOpen(true);
    }, []);

    // Open object versions sheet for a file
    const handleViewVersions = useCallback((item: BucketItem) => {
        setObjectForVersions(item);
        setVersionsSheetOpen(true);
    }, []);

    // Open ACL dialog for a file
    const handleManageAccess = useCallback((item: BucketItem) => {
        setObjectForAcl(item);
        setAclDialogOpen(true);
    }, []);

    // Open tagging dialog for a single file
    const handleEditTags = useCallback((item: BucketItem) => {
        setObjectForTagging(item);
        setTaggingDialogOpen(true);
    }, []);

    // Open bulk tagging dialog for multiple selected files
    const handleEditTagsSelected = useCallback(() => {
        if (selectedKeys.size === 0) {
            toast.error('No objects selected');
            return;
        }
        setBulkTaggingDialogOpen(true);
    }, [selectedKeys.size]);

    // Open rename dialog for a single file
    const handleRename = useCallback((item: BucketItem) => {
        setObjectToRename(item);
        setRenameDialogOpen(true);
    }, []);

    // Handle rename complete - refresh list
    const handleRenameComplete = useCallback(() => {
        fetchObjects(continuationTokens[currentPage - 1]);
    }, [fetchObjects, continuationTokens, currentPage]);

    // Open change storage class dialog for a single file
    const handleChangeStorageClass = useCallback((item: BucketItem) => {
        setObjectForStorageClass(item);
        setStorageClassDialogOpen(true);
    }, []);

    // Handle storage class change complete - refresh list
    const handleStorageClassComplete = useCallback(() => {
        fetchObjects(continuationTokens[currentPage - 1]);
    }, [fetchObjects, continuationTokens, currentPage]);

    // Close move dialog and refresh
    const handleCloseMoveDialog = useCallback(() => {
        setMoveDialogOpen(false);
        setObjectsToMove([]);
    }, []);

    // Handle move complete (refresh list to update moved items)
    const handleMoveComplete = useCallback(() => {
        // Refresh the object list since source files are deleted
        fetchObjects();
        // Clear selection since moved items no longer exist in source
        setSelectedKeys(new Set());
    }, [fetchObjects]);

    // Open new folder dialog
    const handleNewFolderClick = useCallback(() => {
        setNewFolderDialogOpen(true);
    }, []);

    // Close new folder dialog
    const handleCloseNewFolderDialog = useCallback(() => {
        setNewFolderDialogOpen(false);
    }, []);

    // Handle folder created - refresh the list
    const handleFolderCreated = useCallback(() => {
        fetchObjects();
    }, [fetchObjects]);

    // Open folder download options dialog
    const handleFolderDownloadClick = useCallback((folderKey: string) => {
        setFolderToDownload(folderKey);
        setFolderDownloadOptionsOpen(true);
    }, []);

    // Close folder download options dialog
    const handleCloseFolderDownloadOptionsDialog = useCallback(() => {
        setFolderDownloadOptionsOpen(false);
        setFolderToDownload(null);
    }, []);

    // Handle folder download with options
    const handleFolderDownload = useCallback(
        async (options: FolderDownloadOptions) => {
            setFolderDownloadOptionsOpen(false);

            if (!folderToDownload) return;

            try {
                const response = await downloadFolder({
                    bucketName,
                    connectionId,
                    folderPrefix: folderToDownload,
                    downloadPath: options.downloadPath,
                    downloadMode: options.downloadMode,
                    conflictStrategy: options.conflictStrategy,
                });
                // Reuse the bulk download progress dialog (same event system)
                setCurrentFolderDownloadId(response.folderDownloadId);
                setFolderDownloadDialogOpen(true);
            } catch (error) {
                console.error('Failed to start folder download:', error);
            } finally {
                setFolderToDownload(null);
            }
        },
        [bucketName, connectionId, folderToDownload],
    );

    // Close folder download progress dialog
    const handleCloseFolderDownloadDialog = useCallback(() => {
        setFolderDownloadDialogOpen(false);
        setCurrentFolderDownloadId(null);
    }, []);

    // Handle files dropped via drag and drop
    const handleFilesDropped = useCallback(
        async (filePaths: string[]) => {
            if (filePaths.length === 0) return;

            if (filePaths.length === 1) {
                // Single file - use the simple upload flow
                // Open dialog first to establish event listener before upload starts
                setUploadDialogOpen(true);

                try {
                    const response = await uploadObject({
                        bucketName,
                        connectionId,
                        filePath: filePaths[0],
                        prefix: prefix || undefined,
                    });

                    setCurrentUploadId(response.uploadId);
                } catch (error) {
                    console.error('Failed to start upload:', error);
                    // Close dialog on error
                    setUploadDialogOpen(false);
                }
            } else {
                // Multiple files - prepare for bulk upload
                const filesToUpload: FileToUpload[] = filePaths.map((filePath) => {
                    // Extract filename from path
                    const fileName = filePath.split(/[/\\]/).pop() || filePath;
                    // Build object key with current prefix
                    const objectKey = prefix ? `${prefix}${fileName}` : fileName;
                    return {
                        filePath,
                        objectKey,
                    };
                });

                setSelectedFilesToUpload(filesToUpload);
                setBulkUploadOptionsOpen(true);
            }
        },
        [bucketName, connectionId, prefix],
    );

    // Set up Tauri drag-drop event listener
    useEffect(() => {
        let unlisten: (() => void) | undefined;

        const setupDragDropListener = async () => {
            try {
                const webview = getCurrentWebview();
                unlisten = await webview.onDragDropEvent((event) => {
                    if (event.payload.type === 'enter') {
                        dragCounterRef.current++;
                        setIsDragOver(true);
                    } else if (event.payload.type === 'leave') {
                        dragCounterRef.current--;
                        if (dragCounterRef.current === 0) {
                            setIsDragOver(false);
                        }
                    } else if (event.payload.type === 'drop') {
                        dragCounterRef.current = 0;
                        setIsDragOver(false);
                        // Filter out directories - only handle files
                        const paths = event.payload.paths;
                        if (paths && paths.length > 0) {
                            handleFilesDropped(paths);
                        }
                    }
                });
            } catch (error) {
                console.error('Failed to set up drag-drop listener:', error);
            }
        };

        setupDragDropListener();

        return () => {
            if (unlisten) {
                unlisten();
            }
        };
    }, [handleFilesDropped]);

    return (
        <div className='space-y-4' data-testid='bucket-view-page'>
            {/* Breadcrumb Navigation */}
            <BucketBreadcrumb bucketName={bucketName} connectionId={connectionId} prefix={prefix} onNavigate={handleNavigate} />

            {/* Header */}
            <div className='flex items-center justify-end'>
                <div className='flex gap-2'>
                    <Button variant='outline' size='sm' onClick={handleRefresh} disabled={isLoading} data-testid='refresh-btn'>
                        <RefreshCw className={`size-4 ${isLoading ? 'animate-spin' : ''}`} />
                        Refresh
                    </Button>
                    <Button variant='outline' size='sm' onClick={handleUpload} data-testid='upload-btn'>
                        <Upload className='size-4' />
                        Upload
                    </Button>
                    <Button variant='outline' size='sm' onClick={handleFolderUploadClick} data-testid='upload-folder-btn'>
                        <FolderUp className='size-4' />
                        Upload Folder
                    </Button>
                    <Button variant='outline' size='sm' onClick={handleNewFolderClick} data-testid='create-folder-btn'>
                        <FolderPlus className='size-4' />
                        Create Folder
                    </Button>
                    <Button variant='ghost' size='sm' onClick={() => setShortcutsDialogOpen(true)} title='Keyboard shortcuts (?)' data-testid='shortcuts-btn'>
                        <Keyboard className='size-4' />
                    </Button>
                </div>
            </div>

            {/* Search Filter Bar */}
            {isSearchVisible && (
                <div className='flex items-center gap-2' data-testid='search-bar'>
                    <div className='relative max-w-sm flex-1'>
                        <Search className='absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground' />
                        <Input
                            ref={searchInputRef}
                            type='text'
                            placeholder='Filter by name prefix...'
                            value={searchFilter}
                            onChange={(e) => setSearchFilter(e.target.value)}
                            className='pl-8'
                            data-testid='search-input'
                        />
                    </div>
                    <Button
                        variant='ghost'
                        size='sm'
                        onClick={() => {
                            setIsSearchVisible(false);
                            setSearchFilter('');
                        }}
                        data-testid='close-search-btn'
                    >
                        <X className='size-4' />
                    </Button>
                    {searchFilter && (
                        <span className='text-xs text-muted-foreground'>
                            {filteredItems.length} of {items.length} items
                        </span>
                    )}
                </div>
            )}

            {/* Filter Bar - Advanced filters and quick search hint */}
            {items.length > 0 && (
                <div className='flex items-center justify-between'>
                    <div className='flex items-center gap-2'>
                        <ObjectFilterPanel
                            filterConfig={advancedFilterConfig}
                            onFilterChange={setAdvancedFilterConfig}
                            matchingCount={filteredItems.filter((i) => i.type === 'file').length}
                            totalCount={items.filter((i) => i.type === 'file').length}
                        />
                        {hasActiveFilters(advancedFilterConfig) && (
                            <span className='text-xs text-muted-foreground'>
                                {filteredItems.length} of {items.length} items shown
                            </span>
                        )}
                    </div>
                    {!isSearchVisible && (
                        <button
                            onClick={() => {
                                setIsSearchVisible(true);
                                setTimeout(() => searchInputRef.current?.focus(), 0);
                            }}
                            className='flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground'
                            data-testid='search-hint'
                        >
                            <Search className='size-3' />
                            <span>Search</span>
                            <kbd className='rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10px]'>{getModKey()}+F</kbd>
                        </button>
                    )}
                </div>
            )}

            {/* Bulk Action Toolbar - shown when items are selected */}
            {selectedKeys.size > 0 && (
                <div className='flex items-center justify-between rounded-md border border-primary/20 bg-primary/5 px-4 py-2' data-testid='bulk-action-toolbar'>
                    <div className='flex items-center gap-3'>
                        <Button variant='ghost' size='sm' onClick={handleClearSelection} className='h-7 px-2' data-testid='clear-selection-btn'>
                            <X className='size-4' />
                        </Button>
                        <span className='text-sm font-medium' data-testid='selection-count'>
                            {selectedKeys.size} {selectedKeys.size === 1 ? 'item' : 'items'} selected
                        </span>
                        <span className='text-xs text-muted-foreground'>
                            (Shift+click for range, {navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'}+click to toggle)
                        </span>
                    </div>
                    <div className='flex gap-2'>
                        <Button variant='outline' size='sm' onClick={handleToggleSelectAll} data-testid='select-all-btn'>
                            {allFilesSelected ? 'Deselect All' : `Select All (${fileItems.length})`}
                        </Button>
                        <Button variant='outline' size='sm' onClick={handleBulkDownloadClick} data-testid='download-selected-btn'>
                            <Download className='size-4' />
                            Download ({selectedKeys.size})
                        </Button>
                        <Button variant='destructive' size='sm' onClick={handleDeleteSelected} data-testid='delete-selected-btn'>
                            <Trash2 className='size-4' />
                            Delete ({selectedKeys.size})
                        </Button>
                    </div>
                </div>
            )}

            {/* Error State */}
            {error && (
                <div className='rounded-md border border-destructive bg-destructive/10 p-4' data-testid='error-message'>
                    <p className='text-sm text-destructive'>
                        <strong>Error:</strong> {error}
                    </p>
                    <Button variant='outline' size='sm' onClick={handleRefresh} className='mt-2'>
                        Try Again
                    </Button>
                </div>
            )}

            {/* Loading State */}
            {isLoading && !error && (
                <div className='flex h-64 w-full items-center justify-center rounded-lg border border-dashed' data-testid='loading-indicator'>
                    <div className='flex flex-col items-center gap-2 text-muted-foreground'>
                        <div className='relative'>
                            <div className='absolute inset-0 animate-ping rounded-full bg-primary/20' />
                            <Database className='size-8 animate-pulse text-primary' />
                        </div>
                        <div className='flex flex-col items-center gap-1'>
                            <span className='font-semibold text-foreground'>Loading objects</span>
                            <span className='text-xs'>Please wait...</span>
                        </div>
                    </div>
                </div>
            )}

            {/* Object List */}
            {!isLoading && !error && (
                <div className='flex-1 rounded-md border bg-card'>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className='w-10'>
                                    {fileItems.length > 0 && (
                                        <Checkbox
                                            checked={allFilesSelected}
                                            onCheckedChange={handleToggleSelectAll}
                                            aria-label='Select all files'
                                            data-testid='select-all-checkbox'
                                            className={someFilesSelected && !allFilesSelected ? 'data-[state=unchecked]:bg-primary/30' : ''}
                                        />
                                    )}
                                </TableHead>
                                <TableHead>
                                    <button
                                        onClick={() => handleSort('name')}
                                        className='flex items-center gap-1 transition-colors hover:text-foreground'
                                        data-testid='sort-name'
                                    >
                                        Name
                                        {sortState.column === 'name' &&
                                            (sortState.direction === 'asc' ? <ArrowUp className='size-4' /> : <ArrowDown className='size-4' />)}
                                    </button>
                                </TableHead>
                                <TableHead>
                                    <button
                                        onClick={() => handleSort('size')}
                                        className='flex items-center gap-1 transition-colors hover:text-foreground'
                                        data-testid='sort-size'
                                    >
                                        Size
                                        {sortState.column === 'size' &&
                                            (sortState.direction === 'asc' ? <ArrowUp className='size-4' /> : <ArrowDown className='size-4' />)}
                                    </button>
                                </TableHead>
                                <TableHead>
                                    <button
                                        onClick={() => handleSort('lastModified')}
                                        className='flex items-center gap-1 transition-colors hover:text-foreground'
                                        data-testid='sort-modified'
                                    >
                                        Modified
                                        {sortState.column === 'lastModified' &&
                                            (sortState.direction === 'asc' ? <ArrowUp className='size-4' /> : <ArrowDown className='size-4' />)}
                                    </button>
                                </TableHead>
                                <TableHead>
                                    <button
                                        onClick={() => handleSort('storageClass')}
                                        className='flex items-center gap-1 transition-colors hover:text-foreground'
                                        data-testid='sort-storage-class'
                                    >
                                        Storage Class
                                        {sortState.column === 'storageClass' &&
                                            (sortState.direction === 'asc' ? <ArrowUp className='size-4' /> : <ArrowDown className='size-4' />)}
                                    </button>
                                </TableHead>
                                <TableHead className='text-right'>Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortedItems.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} data-testid='empty-folder-message'>
                                        {searchFilter || hasActiveFilters(advancedFilterConfig) ? (
                                            <EmptyState
                                                variant='no-results'
                                                icon={Search}
                                                title='No items match'
                                                description='Try adjusting your search or filter criteria to find your files.'
                                                tips={undefined}
                                                data-testid='object-search-empty-state'
                                            />
                                        ) : (
                                            <EmptyState
                                                variant='empty-folder'
                                                action={{
                                                    label: 'Upload Files',
                                                    onClick: handleUpload,
                                                    icon: Upload,
                                                }}
                                                secondaryAction={{
                                                    label: 'Create Folder',
                                                    onClick: handleNewFolderClick,
                                                    icon: FolderPlus,
                                                    variant: 'outline',
                                                }}
                                                data-testid='object-empty-state'
                                            />
                                        )}
                                    </TableCell>
                                </TableRow>
                            ) : (
                                sortedItems.map((item) => {
                                    // Get the index in fileItems array for shift-click selection
                                    const fileIndex = item.type === 'file' ? fileItems.findIndex((f) => f.key === item.key) : -1;
                                    const isSelected = selectedKeys.has(item.key);
                                    return (
                                        <ObjectContextMenu
                                            key={item.key}
                                            item={item}
                                            selectedCount={selectedKeys.size}
                                            isSelected={isSelected}
                                            bucketName={bucketName}
                                            onDownload={handleDownload}
                                            onDelete={handleDeleteSingle}
                                            onDeleteSelected={handleDeleteSelected}
                                            onDownloadSelected={handleBulkDownloadClick}
                                            onSelect={handleSelectSingle}
                                            onCopy={handleCopySingle}
                                            onCopySelected={handleCopySelected}
                                            onMove={handleMoveSingle}
                                            onMoveSelected={handleMoveSelected}
                                            onDownloadFolder={handleFolderDownloadClick}
                                            onEditMetadata={handleEditMetadata}
                                            onViewMetadata={handleViewMetadata}
                                            onPreview={handlePreview}
                                            onTextPreview={handleTextPreview}
                                            onPdfPreview={handlePdfPreview}
                                            onDocumentPreview={handleDocumentPreview}
                                            onUnifiedPreview={handleUnifiedPreview}
                                            onGetPresignedUrl={handleGetPresignedUrl}
                                            onViewVersions={handleViewVersions}
                                            onManageAccess={handleManageAccess}
                                            onEditTags={handleEditTags}
                                            onEditTagsSelected={handleEditTagsSelected}
                                            onRename={handleRename}
                                            onChangeStorageClass={handleChangeStorageClass}
                                        >
                                            <TableRow
                                                className={`${item.type === 'folder' ? 'cursor-pointer' : 'cursor-pointer select-none'} ${isSelected ? 'bg-primary/10' : ''}`}
                                                onClick={item.type === 'folder' ? () => handleFolderClick(item.key) : (e) => handleRowClick(item, fileIndex, e)}
                                                data-testid={
                                                    item.type === 'folder' ? `folder-${item.displayName.replace('/', '')}` : `file-${item.displayName}`
                                                }
                                            >
                                                <TableCell className='w-10'>
                                                    {item.type === 'file' && (
                                                        <Checkbox
                                                            checked={isSelected}
                                                            onCheckedChange={() => handleToggleSelect(item.key)}
                                                            onClick={(e) => e.stopPropagation()}
                                                            aria-label={`Select ${item.displayName}`}
                                                            data-testid={`checkbox-${item.displayName}`}
                                                        />
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <div className='flex items-center gap-2'>
                                                        {item.type === 'folder' ? (
                                                            <FolderOpen className='size-4 text-amber-500' />
                                                        ) : (
                                                            <File className='size-4 text-muted-foreground' />
                                                        )}
                                                        <span className={item.type === 'folder' ? 'font-medium' : ''}>{item.displayName}</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell className='text-muted-foreground'>{item.size}</TableCell>
                                                <TableCell className='text-muted-foreground'>{item.lastModified}</TableCell>
                                                <TableCell className='text-muted-foreground'>{item.storageClass}</TableCell>
                                                <TableCell className='text-right'>
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger
                                                            className='inline-flex h-8 w-8 items-center justify-center rounded-md p-0 text-sm font-medium ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50'
                                                            onClick={(e) => e.stopPropagation()}
                                                            data-testid={`actions-btn-${item.displayName}`}
                                                        >
                                                            <span className='sr-only'>Open menu</span>
                                                            <MoreHorizontal className='size-4' />
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align='end' className='min-w-48' onClick={(e) => e.stopPropagation()}>
                                                            {item.type === 'folder' ? (
                                                                <>
                                                                    <DropdownMenuItem onClick={() => handleFolderClick(item.key)}>
                                                                        <FolderOpen className='mr-2 size-4' />
                                                                        Open
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onClick={() => handleFolderDownloadClick(item.key)}>
                                                                        <Download className='mr-2 size-4' />
                                                                        Download Folder
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem
                                                                        onClick={async () => {
                                                                            try {
                                                                                await navigator.clipboard.writeText(item.key);
                                                                                toast.success('Path copied to clipboard');
                                                                            } catch {
                                                                                toast.error('Failed to copy to clipboard');
                                                                            }
                                                                        }}
                                                                    >
                                                                        <Copy className='mr-2 size-4' />
                                                                        Copy Path
                                                                    </DropdownMenuItem>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <DropdownMenuItem
                                                                        onClick={() => handleDownload(item.key)}
                                                                        data-testid={`download-btn-${item.displayName}`}
                                                                    >
                                                                        <Download className='mr-2 size-4' />
                                                                        Download
                                                                    </DropdownMenuItem>
                                                                    {hasImageExtension(item.displayName) && (
                                                                        <DropdownMenuItem onClick={() => handlePreview(item)}>
                                                                            <ImageIcon className='mr-2 size-4' />
                                                                            Preview Image
                                                                        </DropdownMenuItem>
                                                                    )}
                                                                    {hasTextExtension(item.displayName) && (
                                                                        <DropdownMenuItem onClick={() => handleTextPreview(item)}>
                                                                            <FileCode className='mr-2 size-4' />
                                                                            Preview Text
                                                                        </DropdownMenuItem>
                                                                    )}
                                                                    {hasPdfExtension(item.displayName) && (
                                                                        <DropdownMenuItem onClick={() => handlePdfPreview(item)}>
                                                                            <FileText className='mr-2 size-4' />
                                                                            Preview PDF
                                                                        </DropdownMenuItem>
                                                                    )}
                                                                    {hasDocumentExtension(item.displayName) && (
                                                                        <DropdownMenuItem onClick={() => handleDocumentPreview(item)}>
                                                                            <FileText className='mr-2 size-4' />
                                                                            Preview Document
                                                                        </DropdownMenuItem>
                                                                    )}
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem onClick={() => handleCopySingle(item)}>
                                                                        <Files className='mr-2 size-4' />
                                                                        Copy to...
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onClick={() => handleMoveSingle(item)}>
                                                                        <Move className='mr-2 size-4' />
                                                                        Move to...
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onClick={() => handleRename(item)}>
                                                                        <Pencil className='mr-2 size-4' />
                                                                        Rename
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem onClick={() => handleGetPresignedUrl(item)}>
                                                                        <Link2 className='mr-2 size-4' />
                                                                        Get Presigned URL...
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onClick={() => handleEditMetadata(item)}>
                                                                        <Settings2 className='mr-2 size-4' />
                                                                        Edit Metadata
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onClick={() => handleEditTags(item)}>
                                                                        <Tags className='mr-2 size-4' />
                                                                        Edit Tags
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onClick={() => handleChangeStorageClass(item)}>
                                                                        <Database className='mr-2 size-4' />
                                                                        Change Storage Class
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem onClick={() => handleViewMetadata(item)}>
                                                                        <Eye className='mr-2 size-4' />
                                                                        View Metadata
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onClick={() => handleViewVersions(item)}>
                                                                        <History className='mr-2 size-4' />
                                                                        View Versions
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onClick={() => handleManageAccess(item)}>
                                                                        <Shield className='mr-2 size-4' />
                                                                        Manage Access
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem
                                                                        onClick={() => handleDeleteSingle(item)}
                                                                        className='text-destructive focus:text-destructive'
                                                                        data-testid={`delete-btn-${item.displayName}`}
                                                                    >
                                                                        <Trash2 className='mr-2 size-4' />
                                                                        Delete
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </TableCell>
                                            </TableRow>
                                        </ObjectContextMenu>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>

                    {/* Pagination Controls */}
                    <PaginationControls
                        currentPage={currentPage}
                        pageSize={pageSize}
                        currentPageItemCount={items.length}
                        hasNextPage={isTruncated}
                        hasPreviousPage={currentPage > 1}
                        isLoading={isLoading}
                        onPreviousPage={handlePreviousPage}
                        onNextPage={handleNextPage}
                        onPageSizeChange={handlePageSizeChange}
                    />
                </div>
            )}

            {/* Download Progress Dialog */}
            <DownloadProgressDialog isOpen={downloadDialogOpen} onClose={handleCloseDownloadDialog} downloadId={currentDownloadId} />

            {/* Bulk Download Options Dialog */}
            <BulkDownloadOptionsDialog
                isOpen={bulkDownloadOptionsOpen}
                onClose={handleCloseBulkDownloadOptionsDialog}
                selectedCount={selectedKeys.size}
                onConfirm={handleBulkDownload}
            />

            {/* Bulk Download Progress Dialog */}
            <BulkDownloadProgressDialog isOpen={bulkDownloadDialogOpen} onClose={handleCloseBulkDownloadDialog} bulkDownloadId={currentBulkDownloadId} />

            {/* Upload Progress Dialog */}
            <UploadProgressDialog isOpen={uploadDialogOpen} onClose={handleCloseUploadDialog} uploadId={currentUploadId} />

            {/* Bulk Upload Options Dialog */}
            <BulkUploadOptionsDialog
                isOpen={bulkUploadOptionsOpen}
                onClose={handleCloseBulkUploadOptionsDialog}
                selectedCount={selectedFilesToUpload.length}
                onConfirm={handleBulkUpload}
            />

            {/* Bulk Upload Progress Dialog */}
            <BulkUploadProgressDialog isOpen={bulkUploadDialogOpen} onClose={handleCloseBulkUploadDialog} bulkUploadId={currentBulkUploadId} />

            {/* Delete Objects Dialog */}
            <DeleteObjectsDialog
                isOpen={deleteDialogOpen}
                objects={objectsToDelete}
                bucketName={bucketName}
                connectionId={connectionId}
                onClose={handleCloseDeleteDialog}
                onDeleteObjects={handleDeleteObjects}
            />

            {/* Copy Objects Dialog */}
            <CopyObjectsDialog
                isOpen={copyDialogOpen}
                onClose={handleCloseCopyDialog}
                sourceBucket={bucketName}
                objects={objectsToCopy}
                connectionId={connectionId}
                sourcePrefix={prefix}
                onCopyComplete={handleCopyComplete}
            />

            {/* Move Objects Dialog (reuses CopyObjectsDialog with mode='move') */}
            <CopyObjectsDialog
                isOpen={moveDialogOpen}
                onClose={handleCloseMoveDialog}
                sourceBucket={bucketName}
                objects={objectsToMove}
                connectionId={connectionId}
                sourcePrefix={prefix}
                onCopyComplete={handleMoveComplete}
                mode='move'
            />

            {/* New Folder Dialog */}
            <NewFolderDialog
                isOpen={newFolderDialogOpen}
                onClose={handleCloseNewFolderDialog}
                bucketName={bucketName}
                connectionId={connectionId}
                currentPrefix={prefix}
                onFolderCreated={handleFolderCreated}
            />

            {/* Folder Download Options Dialog */}
            <FolderDownloadOptionsDialog
                isOpen={folderDownloadOptionsOpen}
                onClose={handleCloseFolderDownloadOptionsDialog}
                folderPrefix={folderToDownload || ''}
                bucketName={bucketName}
                connectionId={connectionId}
                onConfirm={handleFolderDownload}
            />

            {/* Folder Download Progress Dialog (reuses bulk download progress) */}
            <BulkDownloadProgressDialog isOpen={folderDownloadDialogOpen} onClose={handleCloseFolderDownloadDialog} bulkDownloadId={currentFolderDownloadId} />

            {/* Folder Upload Options Dialog */}
            <FolderUploadOptionsDialog
                isOpen={folderUploadOptionsOpen}
                onClose={handleCloseFolderUploadOptionsDialog}
                bucketName={bucketName}
                connectionId={connectionId}
                currentPrefix={prefix}
                onConfirm={handleFolderUpload}
            />

            {/* Folder Upload Progress Dialog */}
            <FolderUploadProgressDialog isOpen={folderUploadDialogOpen} onClose={handleCloseFolderUploadDialog} folderUploadId={currentFolderUploadId} />

            {/* Keyboard Shortcuts Help Dialog */}
            <KeyboardShortcutsDialog isOpen={shortcutsDialogOpen} onClose={() => setShortcutsDialogOpen(false)} />

            {/* Edit Object Metadata Dialog */}
            {objectToEditMetadata && (
                <EditObjectMetadataDialog
                    isOpen={editMetadataDialogOpen}
                    onClose={() => {
                        setEditMetadataDialogOpen(false);
                        setObjectToEditMetadata(null);
                    }}
                    bucketName={bucketName}
                    connectionId={connectionId}
                    objectKey={objectToEditMetadata.key}
                    displayName={objectToEditMetadata.displayName}
                    onMetadataUpdated={() => {
                        // Refresh the object list to show any changes
                        fetchObjects(continuationTokens[currentPage - 1]);
                    }}
                />
            )}

            {/* View Object Metadata Dialog */}
            {objectToViewMetadata && (
                <ViewObjectMetadataDialog
                    isOpen={viewMetadataDialogOpen}
                    onClose={() => {
                        setViewMetadataDialogOpen(false);
                        setObjectToViewMetadata(null);
                    }}
                    bucketName={bucketName}
                    connectionId={connectionId}
                    objectKey={objectToViewMetadata.key}
                    displayName={objectToViewMetadata.displayName}
                    onEditMetadata={() => {
                        // Close view dialog and open edit dialog
                        setViewMetadataDialogOpen(false);
                        setObjectToEditMetadata(objectToViewMetadata);
                        setEditMetadataDialogOpen(true);
                        setObjectToViewMetadata(null);
                    }}
                    onEditTags={() => {
                        // Close view dialog and open tags dialog
                        setViewMetadataDialogOpen(false);
                        setObjectForTagging(objectToViewMetadata);
                        setTaggingDialogOpen(true);
                        setObjectToViewMetadata(null);
                    }}
                />
            )}

            {/* Image Preview Dialog */}
            {objectToPreview && (
                <ImagePreviewDialog
                    isOpen={imagePreviewDialogOpen}
                    onClose={() => {
                        setImagePreviewDialogOpen(false);
                        setObjectToPreview(null);
                    }}
                    bucketName={bucketName}
                    connectionId={connectionId}
                    objectKey={objectToPreview.key}
                    displayName={objectToPreview.displayName}
                    onDownload={handleDownload}
                />
            )}

            {/* Text Preview Dialog */}
            {objectToTextPreview && (
                <TextPreviewDialog
                    isOpen={textPreviewDialogOpen}
                    onClose={() => {
                        setTextPreviewDialogOpen(false);
                        setObjectToTextPreview(null);
                    }}
                    bucketName={bucketName}
                    connectionId={connectionId}
                    objectKey={objectToTextPreview.key}
                    displayName={objectToTextPreview.displayName}
                    onDownload={handleDownload}
                />
            )}

            {/* PDF Preview Dialog */}
            {objectToPdfPreview && (
                <PdfPreviewDialog
                    isOpen={pdfPreviewDialogOpen}
                    onClose={() => {
                        setPdfPreviewDialogOpen(false);
                        setObjectToPdfPreview(null);
                    }}
                    bucketName={bucketName}
                    connectionId={connectionId}
                    objectKey={objectToPdfPreview.key}
                    displayName={objectToPdfPreview.displayName}
                    onDownload={handleDownload}
                />
            )}

            {/* Document Preview Dialog */}
            {objectToDocumentPreview && (
                <DocumentPreviewDialog
                    isOpen={documentPreviewDialogOpen}
                    onClose={() => {
                        setDocumentPreviewDialogOpen(false);
                        setObjectToDocumentPreview(null);
                    }}
                    bucketName={bucketName}
                    connectionId={connectionId}
                    objectKey={objectToDocumentPreview.key}
                    displayName={objectToDocumentPreview.displayName}
                    onDownload={handleDownload}
                />
            )}

            {/* Unified File Preview Dialog - Centralized preview system */}
            {filePreviewItem && (
                <FilePreviewDialog
                    isOpen={filePreviewOpen}
                    onClose={closeFilePreview}
                    bucketName={bucketName}
                    connectionId={connectionId}
                    objectKey={filePreviewItem.key}
                    displayName={filePreviewItem.displayName}
                    onDownload={handleDownload}
                />
            )}

            {/* Presigned URL Dialog */}
            {objectForPresignedUrl && (
                <PresignedUrlDialog
                    isOpen={presignedUrlDialogOpen}
                    onClose={() => {
                        setPresignedUrlDialogOpen(false);
                        setObjectForPresignedUrl(null);
                    }}
                    bucketName={bucketName}
                    connectionId={connectionId}
                    objectKey={objectForPresignedUrl.key}
                    displayName={objectForPresignedUrl.displayName}
                />
            )}

            {/* Drag and Drop Overlay */}
            <DropZoneOverlay isVisible={isDragOver} />

            {/* Object Versions Sheet */}
            {objectForVersions && (
                <ObjectVersionsSheet
                    isOpen={versionsSheetOpen}
                    bucketName={bucketName}
                    objectKey={objectForVersions.key}
                    connectionId={connectionId}
                    onClose={() => {
                        setVersionsSheetOpen(false);
                        setObjectForVersions(null);
                    }}
                    onVersionRestored={() => {
                        // Refresh the object list when a version is restored
                        fetchObjects(continuationTokens[currentPage - 1]);
                    }}
                />
            )}

            {/* Object ACL Dialog */}
            {objectForAcl && (
                <ObjectAclDialog
                    isOpen={aclDialogOpen}
                    onClose={() => {
                        setAclDialogOpen(false);
                        setObjectForAcl(null);
                    }}
                    bucketName={bucketName}
                    connectionId={connectionId}
                    objectKey={objectForAcl.key}
                    displayName={objectForAcl.displayName}
                    onAclUpdated={() => {
                        // No need to refresh object list as ACL changes don't affect the listing
                    }}
                />
            )}

            {/* Object Tagging Dialog */}
            {objectForTagging && (
                <ObjectTaggingDialog
                    isOpen={taggingDialogOpen}
                    onClose={() => {
                        setTaggingDialogOpen(false);
                        setObjectForTagging(null);
                    }}
                    bucketName={bucketName}
                    connectionId={connectionId}
                    objectKey={objectForTagging.key}
                />
            )}

            {/* Bulk Object Tagging Dialog */}
            <BulkObjectTaggingDialog
                isOpen={bulkTaggingDialogOpen}
                onClose={() => setBulkTaggingDialogOpen(false)}
                bucketName={bucketName}
                connectionId={connectionId}
                objectKeys={Array.from(selectedKeys)}
            />

            {/* Rename Object Dialog */}
            {objectToRename && (
                <RenameObjectDialog
                    isOpen={renameDialogOpen}
                    onClose={() => {
                        setRenameDialogOpen(false);
                        setObjectToRename(null);
                    }}
                    bucketName={bucketName}
                    connectionId={connectionId}
                    objectKey={objectToRename.key}
                    displayName={objectToRename.displayName}
                    currentPrefix={prefix}
                    onRenamed={handleRenameComplete}
                />
            )}

            {/* Change Storage Class Dialog */}
            {objectForStorageClass && (
                <ChangeStorageClassDialog
                    isOpen={storageClassDialogOpen}
                    onClose={() => {
                        setStorageClassDialogOpen(false);
                        setObjectForStorageClass(null);
                    }}
                    bucketName={bucketName}
                    connectionId={connectionId}
                    objectKey={objectForStorageClass.key}
                    displayName={objectForStorageClass.displayName}
                    currentStorageClass={objectForStorageClass.storageClass}
                    onStorageClassUpdated={handleStorageClassComplete}
                />
            )}
        </div>
    );
}
