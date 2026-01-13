import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { FolderOpen, File, Upload, FolderPlus, Download, Loader2, RefreshCw, Trash2, X, FolderUp, Search, Keyboard } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import { getCurrentWebview } from '@tauri-apps/api/webview';

import { BucketBreadcrumb } from '@/components/bucket-breadcrumb';
import { BulkDownloadOptionsDialog, type BulkDownloadOptions } from '@/components/bulk-download-options-dialog';
import { BulkDownloadProgressDialog } from '@/components/bulk-download-progress-dialog';
import { BulkUploadOptionsDialog, type BulkUploadOptions } from '@/components/bulk-upload-options-dialog';
import { BulkUploadProgressDialog } from '@/components/bulk-upload-progress-dialog';
import { CopyObjectsDialog } from '@/components/copy-objects-dialog';
import { DeleteObjectsDialog } from '@/components/delete-objects-dialog';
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
import { useKeyboardShortcuts, getModKey, type KeyboardShortcut } from '@/hooks';
import { validateConnection } from '@/lib/route-guards';
import { downloadObject, downloadObjectsBulk, downloadFolder } from '@/types/download';
import { uploadObject, uploadObjectsBulk, uploadFolder, type FileToUpload } from '@/types/upload';
import type { ListObjectsInput, ListObjectsResponse, S3ObjectInfo, DeleteObjectsInput, DeleteObjectsResponse } from '@/types/object';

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
    /** Storage class (e.g., STANDARD, GLACIER) */
    storageClass: string;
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
    const units: Record<string, number> = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 };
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
    const { connection } = Route.useRouteContext();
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

    // Keyboard shortcuts help dialog state
    const [shortcutsDialogOpen, setShortcutsDialogOpen] = useState(false);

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

                const response = await invoke<ListObjectsResponse>('list_objects', { input });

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
                const response = await uploadObject({
                    bucketName,
                    connectionId,
                    filePath: selectedPaths[0],
                    prefix: prefix || undefined,
                });

                setCurrentUploadId(response.uploadId);
                setUploadDialogOpen(true);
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
            console.error('Failed to start upload:', error);
        }
    }, [bucketName, connectionId, prefix]);

    // Handle bulk upload with options
    const handleBulkUpload = useCallback(
        async (options: BulkUploadOptions) => {
            setBulkUploadOptionsOpen(false);

            if (selectedFilesToUpload.length === 0) return;

            try {
                const response = await uploadObjectsBulk({
                    bucketName,
                    connectionId,
                    files: selectedFilesToUpload,
                    conflictStrategy: options.conflictStrategy,
                });

                setCurrentBulkUploadId(response.bulkUploadId);
                setBulkUploadDialogOpen(true);
            } catch (error) {
                console.error('Failed to start bulk upload:', error);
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
                setFolderUploadDialogOpen(true);
            } catch (error) {
                console.error('Failed to start folder upload:', error);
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

    // Filter items based on search input
    const filteredItems = useMemo(() => {
        if (!searchFilter.trim()) return items;
        const lowerFilter = searchFilter.toLowerCase();
        return items.filter((item) => item.displayName.toLowerCase().includes(lowerFilter));
    }, [items, searchFilter]);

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
            shortcutsDialogOpen,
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
                try {
                    const response = await uploadObject({
                        bucketName,
                        connectionId,
                        filePath: filePaths[0],
                        prefix: prefix || undefined,
                    });

                    setCurrentUploadId(response.uploadId);
                    setUploadDialogOpen(true);
                } catch (error) {
                    console.error('Failed to start upload:', error);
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
            <div className='flex items-center justify-between'>
                <div>
                    <p className='text-sm text-muted-foreground'>
                        Connection: {connection.name} • {connectionId}
                    </p>
                </div>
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
                            placeholder='Filter by name...'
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

            {/* Quick search hint when not visible */}
            {!isSearchVisible && items.length > 0 && (
                <div className='flex items-center justify-end'>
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
                <div className='flex items-center justify-center py-12' data-testid='loading-indicator'>
                    <Loader2 className='size-8 animate-spin text-muted-foreground' />
                    <span className='ml-2 text-muted-foreground'>Loading objects...</span>
                </div>
            )}

            {/* Object List */}
            {!isLoading && !error && (
                <div className='rounded-md border'>
                    <table className='w-full'>
                        <thead className='bg-muted'>
                            <tr className='border-b'>
                                <th className='w-10 p-3'>
                                    {fileItems.length > 0 && (
                                        <Checkbox
                                            checked={allFilesSelected}
                                            onCheckedChange={handleToggleSelectAll}
                                            aria-label='Select all files'
                                            data-testid='select-all-checkbox'
                                            className={someFilesSelected && !allFilesSelected ? 'data-[state=unchecked]:bg-primary/30' : ''}
                                        />
                                    )}
                                </th>
                                <th className='p-3 text-left text-sm font-medium'>Name</th>
                                <th className='p-3 text-left text-sm font-medium'>Size</th>
                                <th className='p-3 text-left text-sm font-medium'>Modified</th>
                                <th className='p-3 text-left text-sm font-medium'>Storage Class</th>
                                <th className='p-3 text-right text-sm font-medium'>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredItems.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className='p-8 text-center text-sm text-muted-foreground' data-testid='empty-folder-message'>
                                        {searchFilter ? 'No items match your search' : 'This folder is empty'}
                                    </td>
                                </tr>
                            ) : (
                                filteredItems.map((item) => {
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
                                        >
                                            <tr
                                                className={`${item.type === 'folder' ? 'cursor-pointer' : 'cursor-pointer select-none'} ${isSelected ? 'bg-primary/10' : ''} hover:bg-muted/50`}
                                                onClick={item.type === 'folder' ? () => handleFolderClick(item.key) : (e) => handleRowClick(item, fileIndex, e)}
                                                data-testid={
                                                    item.type === 'folder' ? `folder-${item.displayName.replace('/', '')}` : `file-${item.displayName}`
                                                }
                                            >
                                                <td className='w-10 p-3'>
                                                    {item.type === 'file' && (
                                                        <Checkbox
                                                            checked={isSelected}
                                                            onCheckedChange={() => handleToggleSelect(item.key)}
                                                            onClick={(e) => e.stopPropagation()}
                                                            aria-label={`Select ${item.displayName}`}
                                                            data-testid={`checkbox-${item.displayName}`}
                                                        />
                                                    )}
                                                </td>
                                                <td className='p-3'>
                                                    <div className='flex items-center gap-2'>
                                                        {item.type === 'folder' ? (
                                                            <FolderOpen className='size-4 text-amber-500' />
                                                        ) : (
                                                            <File className='size-4 text-muted-foreground' />
                                                        )}
                                                        <span className={item.type === 'folder' ? 'font-medium' : ''}>{item.displayName}</span>
                                                    </div>
                                                </td>
                                                <td className='p-3 text-sm text-muted-foreground'>{item.size}</td>
                                                <td className='p-3 text-sm text-muted-foreground'>{item.lastModified}</td>
                                                <td className='p-3 text-sm text-muted-foreground'>{item.storageClass}</td>
                                                <td className='p-3 text-right'>
                                                    {item.type === 'file' && (
                                                        <div className='flex items-center justify-end gap-1'>
                                                            <Button
                                                                variant='ghost'
                                                                size='sm'
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleDownload(item.key);
                                                                }}
                                                                data-testid={`download-btn-${item.displayName}`}
                                                            >
                                                                <Download className='size-4' />
                                                            </Button>
                                                            <Button
                                                                variant='ghost'
                                                                size='sm'
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleDeleteSingle(item);
                                                                }}
                                                                className='text-destructive hover:bg-destructive/10 hover:text-destructive'
                                                                data-testid={`delete-btn-${item.displayName}`}
                                                            >
                                                                <Trash2 className='size-4' />
                                                            </Button>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        </ObjectContextMenu>
                                    );
                                })
                            )}
                        </tbody>
                    </table>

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

            {/* Drag and Drop Overlay */}
            <DropZoneOverlay isVisible={isDragOver} />
        </div>
    );
}
