import type { HTMLAttributes, ReactElement, Ref } from 'react';
import { cloneElement, isValidElement } from 'react';
import { toast } from 'sonner';
import { Download, Trash2, Copy, Link, FileText, Pencil, Files, Move } from 'lucide-react';

import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuShortcut, ContextMenuTrigger } from '@/components/ui/context-menu';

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

    // Handle rename - show toast for now (not implemented in backend)
    const handleRename = () => {
        toast.info('Rename functionality coming soon');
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

    // When context menu opens on an unselected item, we might want to select it
    const handleOpenChange = (open: boolean) => {
        if (open && !isSelected && item.type === 'file') {
            // Select this item when opening context menu on an unselected item
            onSelect(item.key);
        }
    };

    // Helper to render trigger with child element
    const renderTrigger = (triggerProps: TriggerProps): ReactElement => {
        if (isValidElement(children)) {
            return cloneElement(children, triggerProps as Record<string, unknown>);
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

                {/* Edit operations - only show for single items */}
                {!actingOnMultiple && (
                    <>
                        <ContextMenuItem onClick={handleRename} data-testid='ctx-rename'>
                            <Pencil className='mr-2 size-4' />
                            Rename
                            <ContextMenuShortcut>F2</ContextMenuShortcut>
                        </ContextMenuItem>
                        <ContextMenuSeparator />
                    </>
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
