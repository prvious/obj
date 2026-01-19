import type { HTMLAttributes, ReactElement, Ref } from 'react';
import { cloneElement, isValidElement } from 'react';
import { toast } from 'sonner';
import {
    Download,
    Trash2,
    Copy,
    Link,
    Link2,
    FileText,
    Pencil,
    Files,
    Move,
    Settings2,
    Eye,
    ImageIcon,
    FileCode,
    History,
    Shield,
    Tags,
    Database,
} from 'lucide-react';

import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuShortcut, ContextMenuTrigger } from '@/components/ui/context-menu';
import { hasImageExtension } from '@/components/image-preview-dialog';
import { hasTextExtension } from '@/components/text-preview-dialog';
import { hasPdfExtension } from '@/components/pdf-preview-dialog';
import { hasDocumentExtension } from '@/components/document-preview-dialog';
import { canPreview, detectPreviewType, getPreviewTypeLabel } from '@/lib/file-types';

type TriggerProps = HTMLAttributes<HTMLElement> & { ref?: Ref<HTMLElement> };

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

interface ObjectContextMenuProps {
    /** The item this context menu is for */
    item: BucketItem;
    /** Number of currently selected items (including this one if selected) */
    selectedCount: number;
    /** Whether this item is currently selected */
    isSelected: boolean;
    /** Bucket name for generating URLs */
    bucketName: string;
    /** S3 endpoint for generating URLs (optional) */
    endpoint?: string;
    /** The content to wrap with context menu */
    children: React.ReactNode;
    /** Callback when download is clicked */
    onDownload: (key: string) => void;
    /** Callback when delete is clicked for single item */
    onDelete: (item: BucketItem) => void;
    /** Callback when delete is clicked for multiple selected items */
    onDeleteSelected: () => void;
    /** Callback when download is clicked for multiple selected items */
    onDownloadSelected: () => void;
    /** Callback to select this item (for context menu on unselected item) */
    onSelect: (key: string) => void;
    /** Callback when copy is clicked for single item */
    onCopy?: (item: BucketItem) => void;
    /** Callback when copy is clicked for multiple selected items */
    onCopySelected?: () => void;
    /** Callback when move is clicked for single item */
    onMove?: (item: BucketItem) => void;
    /** Callback when move is clicked for multiple selected items */
    onMoveSelected?: () => void;
    /** Callback when download folder is clicked (for folders) */
    onDownloadFolder?: (folderKey: string) => void;
    /** Callback when edit metadata is clicked (for files only) */
    onEditMetadata?: (item: BucketItem) => void;
    /** Callback when view metadata is clicked (for files only) */
    onViewMetadata?: (item: BucketItem) => void;
    /** Callback when preview is clicked (for image files only) */
    onPreview?: (item: BucketItem) => void;
    /** Callback when text preview is clicked (for text files only) */
    onTextPreview?: (item: BucketItem) => void;
    /** Callback when PDF preview is clicked (for PDF files only) */
    onPdfPreview?: (item: BucketItem) => void;
    /** Callback when document preview is clicked (for Office documents only) */
    onDocumentPreview?: (item: BucketItem) => void;
    /** Unified preview callback - opens centralized file preview dialog */
    onUnifiedPreview?: (item: BucketItem) => void;
    /** Callback when get presigned URL is clicked (for files only) */
    onGetPresignedUrl?: (item: BucketItem) => void;
    /** Callback when view versions is clicked (for files only) */
    onViewVersions?: (item: BucketItem) => void;
    /** Callback when manage access (ACL) is clicked (for files only) */
    onManageAccess?: (item: BucketItem) => void;
    /** Callback when edit tags is clicked (for files only) */
    onEditTags?: (item: BucketItem) => void;
    /** Callback when edit tags is clicked for multiple selected items */
    onEditTagsSelected?: () => void;
    /** Callback when rename is clicked (for files only) */
    onRename?: (item: BucketItem) => void;
    /** Callback when change storage class is clicked (for files only) */
    onChangeStorageClass?: (item: BucketItem) => void;
}

export function ObjectContextMenu({
    item,
    selectedCount,
    isSelected,
    bucketName,
    endpoint,
    children,
    onDownload,
    onDelete,
    onDeleteSelected,
    onDownloadSelected,
    onSelect,
    onCopy,
    onCopySelected,
    onMove,
    onMoveSelected,
    onDownloadFolder,
    onEditMetadata,
    onViewMetadata,
    onPreview,
    onTextPreview,
    onPdfPreview,
    onDocumentPreview,
    onUnifiedPreview,
    onGetPresignedUrl,
    onViewVersions,
    onManageAccess,
    onEditTags,
    onEditTagsSelected,
    onRename,
    onChangeStorageClass,
}: ObjectContextMenuProps) {
    const isMac = typeof navigator !== 'undefined' && navigator.platform.includes('Mac');
    const modKey = isMac ? '⌘' : 'Ctrl';

    // Determine if we're acting on multiple items or just this one
    const actingOnMultiple = isSelected && selectedCount > 1;

    // Generate S3 URL for the object
    const generateS3Url = (): string => {
        // Default to AWS S3 URL format if no endpoint provided
        if (endpoint) {
            // Custom endpoint (e.g., MinIO, DigitalOcean Spaces)
            return `${endpoint}/${bucketName}/${item.key}`;
        }
        // Default AWS S3 URL
        return `https://${bucketName}.s3.amazonaws.com/${item.key}`;
    };

    // Copy the object key to clipboard
    const handleCopyKey = async () => {
        try {
            await navigator.clipboard.writeText(item.key);
            toast.success('Object key copied to clipboard');
        } catch {
            toast.error('Failed to copy to clipboard');
        }
    };

    // Copy the S3 URL to clipboard
    const handleCopyUrl = async () => {
        try {
            const url = generateS3Url();
            await navigator.clipboard.writeText(url);
            toast.success('URL copied to clipboard');
        } catch {
            toast.error('Failed to copy URL to clipboard');
        }
    };

    // Handle download action
    const handleDownload = () => {
        if (actingOnMultiple) {
            onDownloadSelected();
        } else {
            onDownload(item.key);
        }
    };

    // Handle delete action
    const handleDelete = () => {
        if (actingOnMultiple) {
            onDeleteSelected();
        } else {
            onDelete(item);
        }
    };

    // Handle properties - show toast for now (can be expanded to dialog later)
    const handleProperties = () => {
        const properties = [
            `Name: ${item.displayName}`,
            `Key: ${item.key}`,
            `Size: ${item.size}`,
            `Modified: ${item.lastModified}`,
            `Storage Class: ${item.storageClass}`,
        ].join('\n');

        // For now, show in toast - can be expanded to a dialog
        toast.info(`Object Properties\n${properties}`, {
            duration: 5000,
        });
    };

    // Handle rename
    const handleRename = () => {
        if (onRename) {
            onRename(item);
        }
    };

    // Handle move to different location
    const handleMoveTo = () => {
        if (actingOnMultiple && onMoveSelected) {
            onMoveSelected();
        } else if (onMove) {
            onMove(item);
        } else {
            toast.info('Move functionality coming soon');
        }
    };

    // Handle copy to different location
    const handleCopyTo = () => {
        if (actingOnMultiple && onCopySelected) {
            onCopySelected();
        } else if (onCopy) {
            onCopy(item);
        }
    };

    // Handle edit metadata
    const handleEditMetadata = () => {
        if (onEditMetadata) {
            onEditMetadata(item);
        }
    };

    // Handle view metadata
    const handleViewMetadata = () => {
        if (onViewMetadata) {
            onViewMetadata(item);
        }
    };

    // Handle preview (for images)
    const handlePreview = () => {
        if (onPreview) {
            onPreview(item);
        }
    };

    // Handle text preview
    const handleTextPreview = () => {
        if (onTextPreview) {
            onTextPreview(item);
        }
    };

    // Handle PDF preview
    const handlePdfPreview = () => {
        if (onPdfPreview) {
            onPdfPreview(item);
        }
    };

    // Handle document preview
    const handleDocumentPreview = () => {
        if (onDocumentPreview) {
            onDocumentPreview(item);
        }
    };

    // Handle unified preview (centralized file preview system)
    const handleUnifiedPreview = () => {
        if (onUnifiedPreview) {
            onUnifiedPreview(item);
        }
    };

    // Handle get presigned URL
    const handleGetPresignedUrl = () => {
        if (onGetPresignedUrl) {
            onGetPresignedUrl(item);
        }
    };

    // Handle view versions
    const handleViewVersions = () => {
        if (onViewVersions) {
            onViewVersions(item);
        }
    };

    // Handle manage access (ACL)
    const handleManageAccess = () => {
        if (onManageAccess) {
            onManageAccess(item);
        }
    };

    // Handle edit tags
    const handleEditTags = () => {
        if (actingOnMultiple && onEditTagsSelected) {
            onEditTagsSelected();
        } else if (onEditTags) {
            onEditTags(item);
        }
    };

    // Handle change storage class
    const handleChangeStorageClass = () => {
        if (onChangeStorageClass) {
            onChangeStorageClass(item);
        }
    };

    // Check if file is an image based on extension
    const isImageFile = item.type === 'file' && hasImageExtension(item.displayName);

    // Check if file is a text file based on extension
    const isTextFile = item.type === 'file' && hasTextExtension(item.displayName);

    // Check if file is a PDF file based on extension
    const isPdfFile = item.type === 'file' && hasPdfExtension(item.displayName);

    // Check if file is an Office document based on extension
    const isDocumentFile = item.type === 'file' && hasDocumentExtension(item.displayName);

    // Check if file can be previewed (any supported type)
    const isPreviewable = item.type === 'file' && canPreview(item.displayName);

    // Get preview type label for unified preview
    const previewTypeLabel = item.type === 'file' ? getPreviewTypeLabel(detectPreviewType(item.displayName)) : 'File';

    // When context menu opens on an unselected item, we might want to select it
    const handleOpenChange = (open: boolean) => {
        if (open && !isSelected && item.type === 'file') {
            // Select this item when opening context menu on an unselected item
            onSelect(item.key);
        }
    };

    // Helper to render trigger with child element
    // For table rows, we need to avoid wrapping the <tr> element directly
    const renderTrigger = (triggerProps: TriggerProps): ReactElement => {
        if (isValidElement(children)) {
            // Clone the child and merge the context menu props
            // This passes the onContextMenu handler to the child without wrapping it
            const childProps = children.props as { className?: string };
            const mergedProps = {
                ...triggerProps,
                className: `${childProps.className || ''} ${triggerProps.className || ''}`.trim(),
            };
            return cloneElement(children, mergedProps as Record<string, unknown>);
        }
        return <span {...triggerProps}>{children}</span>;
    };

    // Handle download folder action
    const handleDownloadFolder = () => {
        if (onDownloadFolder) {
            onDownloadFolder(item.key);
        }
    };

    // For folders, show limited options
    if (item.type === 'folder') {
        return (
            <ContextMenu onOpenChange={handleOpenChange}>
                <ContextMenuTrigger render={renderTrigger} />
                <ContextMenuContent className='w-56' data-testid='folder-context-menu'>
                    {/* Download folder */}
                    {onDownloadFolder && (
                        <>
                            <ContextMenuItem onClick={handleDownloadFolder} data-testid='ctx-download-folder'>
                                <Download className='mr-2 size-4' />
                                Download Folder
                            </ContextMenuItem>
                            <ContextMenuSeparator />
                        </>
                    )}
                    <ContextMenuItem onClick={handleCopyKey} data-testid='ctx-copy-key'>
                        <Copy className='mr-2 size-4' />
                        Copy Path
                    </ContextMenuItem>
                    <ContextMenuSeparator />
                    <ContextMenuItem onClick={handleProperties} data-testid='ctx-properties'>
                        <FileText className='mr-2 size-4' />
                        Properties
                    </ContextMenuItem>
                </ContextMenuContent>
            </ContextMenu>
        );
    }

    // For files, show full options
    return (
        <ContextMenu onOpenChange={handleOpenChange}>
            <ContextMenuTrigger render={renderTrigger} />
            <ContextMenuContent className='w-56' data-testid='file-context-menu'>
                {/* Download */}
                <ContextMenuItem onClick={handleDownload} data-testid='ctx-download'>
                    <Download className='mr-2 size-4' />
                    {actingOnMultiple ? `Download ${selectedCount} items` : 'Download'}
                    {!actingOnMultiple && <ContextMenuShortcut>{modKey}+D</ContextMenuShortcut>}
                </ContextMenuItem>

                {/* Unified Preview - works for all file types */}
                {!actingOnMultiple && onUnifiedPreview && (
                    <ContextMenuItem onClick={handleUnifiedPreview} data-testid='ctx-unified-preview'>
                        <Eye className='mr-2 size-4' />
                        {isPreviewable ? `Preview ${previewTypeLabel}` : 'View File Info'}
                    </ContextMenuItem>
                )}

                {/* Legacy type-specific preview options - only shown when unified preview is not available */}
                {/* Preview - only for single image files */}
                {!actingOnMultiple && isImageFile && onPreview && !onUnifiedPreview && (
                    <ContextMenuItem onClick={handlePreview} data-testid='ctx-preview'>
                        <ImageIcon className='mr-2 size-4' />
                        Preview Image
                    </ContextMenuItem>
                )}

                {/* Text Preview - only for single text files */}
                {!actingOnMultiple && isTextFile && onTextPreview && !onUnifiedPreview && (
                    <ContextMenuItem onClick={handleTextPreview} data-testid='ctx-text-preview'>
                        <FileCode className='mr-2 size-4' />
                        Preview Text
                    </ContextMenuItem>
                )}

                {/* PDF Preview - only for single PDF files */}
                {!actingOnMultiple && isPdfFile && onPdfPreview && !onUnifiedPreview && (
                    <ContextMenuItem onClick={handlePdfPreview} data-testid='ctx-pdf-preview'>
                        <FileText className='mr-2 size-4' />
                        Preview PDF
                    </ContextMenuItem>
                )}

                {/* Document Preview - only for single Office documents */}
                {!actingOnMultiple && isDocumentFile && onDocumentPreview && !onUnifiedPreview && (
                    <ContextMenuItem onClick={handleDocumentPreview} data-testid='ctx-document-preview'>
                        <FileText className='mr-2 size-4' />
                        Preview Document
                    </ContextMenuItem>
                )}

                <ContextMenuSeparator />

                {/* Copy operations */}
                <ContextMenuItem onClick={handleCopyKey} data-testid='ctx-copy-key'>
                    <Copy className='mr-2 size-4' />
                    Copy Key
                    <ContextMenuShortcut>{modKey}+C</ContextMenuShortcut>
                </ContextMenuItem>
                <ContextMenuItem onClick={handleCopyUrl} data-testid='ctx-copy-url'>
                    <Link className='mr-2 size-4' />
                    Copy URL
                    <ContextMenuShortcut>{modKey}+Shift+C</ContextMenuShortcut>
                </ContextMenuItem>

                {/* Get Presigned URL - only for single files */}
                {!actingOnMultiple && onGetPresignedUrl && (
                    <ContextMenuItem onClick={handleGetPresignedUrl} data-testid='ctx-presigned-url'>
                        <Link2 className='mr-2 size-4' />
                        Get Presigned URL...
                    </ContextMenuItem>
                )}

                <ContextMenuSeparator />

                {/* Copy to location */}
                {(onCopy || onCopySelected) && (
                    <ContextMenuItem onClick={handleCopyTo} data-testid='ctx-copy-to'>
                        <Files className='mr-2 size-4' />
                        {actingOnMultiple ? `Copy ${selectedCount} items to...` : 'Copy to...'}
                    </ContextMenuItem>
                )}

                {/* Move to location */}
                {(onMove || onMoveSelected) && (
                    <ContextMenuItem onClick={handleMoveTo} data-testid='ctx-move-to'>
                        <Move className='mr-2 size-4' />
                        {actingOnMultiple ? `Move ${selectedCount} items to...` : 'Move to...'}
                    </ContextMenuItem>
                )}

                {/* Bulk edit tags - show when multiple items selected */}
                {actingOnMultiple && onEditTagsSelected && (
                    <ContextMenuItem onClick={handleEditTags} data-testid='ctx-bulk-edit-tags'>
                        <Tags className='mr-2 size-4' />
                        Edit Tags ({selectedCount} items)
                    </ContextMenuItem>
                )}

                {/* Edit operations - only show for single items */}
                {!actingOnMultiple && (
                    <>
                        <ContextMenuItem onClick={handleRename} data-testid='ctx-rename'>
                            <Pencil className='mr-2 size-4' />
                            Rename
                            <ContextMenuShortcut>F2</ContextMenuShortcut>
                        </ContextMenuItem>
                        {onEditMetadata && (
                            <ContextMenuItem onClick={handleEditMetadata} data-testid='ctx-edit-metadata'>
                                <Settings2 className='mr-2 size-4' />
                                Edit Metadata
                            </ContextMenuItem>
                        )}
                        {onManageAccess && (
                            <ContextMenuItem onClick={handleManageAccess} data-testid='ctx-manage-access'>
                                <Shield className='mr-2 size-4' />
                                Manage Access
                            </ContextMenuItem>
                        )}
                        {onEditTags && (
                            <ContextMenuItem onClick={handleEditTags} data-testid='ctx-edit-tags'>
                                <Tags className='mr-2 size-4' />
                                Edit Tags
                            </ContextMenuItem>
                        )}
                        {onChangeStorageClass && (
                            <ContextMenuItem onClick={handleChangeStorageClass} data-testid='ctx-change-storage-class'>
                                <Database className='mr-2 size-4' />
                                Change Storage Class
                            </ContextMenuItem>
                        )}
                        <ContextMenuSeparator />
                    </>
                )}

                {/* View Metadata - only for single items */}
                {!actingOnMultiple && onViewMetadata && (
                    <ContextMenuItem onClick={handleViewMetadata} data-testid='ctx-view-metadata'>
                        <Eye className='mr-2 size-4' />
                        View Metadata
                    </ContextMenuItem>
                )}

                {/* View Versions - only for single items */}
                {!actingOnMultiple && onViewVersions && (
                    <ContextMenuItem onClick={handleViewVersions} data-testid='ctx-view-versions'>
                        <History className='mr-2 size-4' />
                        View Versions
                    </ContextMenuItem>
                )}

                {/* Properties */}
                <ContextMenuItem onClick={handleProperties} data-testid='ctx-properties'>
                    <FileText className='mr-2 size-4' />
                    {actingOnMultiple ? `Properties (${selectedCount} items)` : 'Properties'}
                </ContextMenuItem>

                <ContextMenuSeparator />

                {/* Delete - destructive */}
                <ContextMenuItem variant='destructive' onClick={handleDelete} data-testid='ctx-delete'>
                    <Trash2 className='mr-2 size-4' />
                    {actingOnMultiple ? `Delete ${selectedCount} items` : 'Delete'}
                    <ContextMenuShortcut>Del</ContextMenuShortcut>
                </ContextMenuItem>
            </ContextMenuContent>
        </ContextMenu>
    );
}
