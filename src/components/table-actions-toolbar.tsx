import { Download, Trash2, X, Copy, Move, Tags, MoreHorizontal } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export interface TableActionsToolbarProps {
    /** Number of selected items */
    selectedCount: number;
    /** Total number of selectable items (files only, not folders) */
    totalSelectableCount: number;
    /** Whether all selectable items are selected */
    allSelected: boolean;
    /** Callback when clear selection button is clicked */
    onClearSelection: () => void;
    /** Callback when select all button is clicked */
    onSelectAll: () => void;
    /** Callback when download button is clicked */
    onDownload: () => void;
    /** Callback when delete button is clicked */
    onDelete: () => void;
    /** Callback when copy button is clicked (optional) */
    onCopy?: () => void;
    /** Callback when move button is clicked (optional) */
    onMove?: () => void;
    /** Callback when edit tags button is clicked (optional) */
    onEditTags?: () => void;
    /** Whether actions are disabled (e.g., during loading) */
    disabled?: boolean;
    /** Custom class name */
    className?: string;
}

/**
 * TableActionsToolbar - A toolbar that appears when items are selected in a table.
 * Provides bulk action buttons for common operations like download, delete, copy, move, and tagging.
 */
export function TableActionsToolbar({
    selectedCount,
    totalSelectableCount,
    allSelected,
    onClearSelection,
    onSelectAll,
    onDownload,
    onDelete,
    onCopy,
    onMove,
    onEditTags,
    disabled = false,
    className = '',
}: TableActionsToolbarProps) {
    // Don't render if nothing is selected
    if (selectedCount === 0) {
        return null;
    }

    const isMac = typeof navigator !== 'undefined' && navigator.platform.includes('Mac');
    const modKeyLabel = isMac ? '⌘' : 'Ctrl';

    // Check if we have any additional actions
    const hasAdditionalActions = onCopy || onMove || onEditTags;

    return (
        <div
            className={`flex items-center justify-between rounded-md border border-primary/20 bg-primary/5 px-4 py-2 ${className}`}
            data-testid='table-actions-toolbar'
        >
            {/* Left side: Selection info */}
            <div className='flex items-center gap-3'>
                <Tooltip>
                    <TooltipTrigger
                        render={
                            <Button
                                variant='ghost'
                                size='sm'
                                onClick={onClearSelection}
                                disabled={disabled}
                                className='h-7 px-2'
                                data-testid='clear-selection-btn'
                            >
                                <X className='size-4' />
                            </Button>
                        }
                    />
                    <TooltipContent>Clear selection (Escape)</TooltipContent>
                </Tooltip>

                <span className='text-sm font-medium' data-testid='selection-count'>
                    {selectedCount} {selectedCount === 1 ? 'item' : 'items'} selected
                </span>

                <span className='text-xs text-muted-foreground'>(Shift+click for range, {modKeyLabel}+click to toggle)</span>
            </div>

            {/* Right side: Action buttons */}
            <div className='flex items-center gap-2'>
                {/* Select All / Deselect All */}
                <Button variant='outline' size='sm' onClick={onSelectAll} disabled={disabled} data-testid='select-all-btn'>
                    {allSelected ? 'Deselect All' : `Select All (${totalSelectableCount})`}
                </Button>

                {/* Download */}
                <Tooltip>
                    <TooltipTrigger
                        render={
                            <Button variant='outline' size='sm' onClick={onDownload} disabled={disabled} data-testid='download-selected-btn'>
                                <Download className='size-4' />
                                Download ({selectedCount})
                            </Button>
                        }
                    />
                    <TooltipContent>Download selected items ({modKeyLabel}+D)</TooltipContent>
                </Tooltip>

                {/* Delete */}
                <Tooltip>
                    <TooltipTrigger
                        render={
                            <Button variant='destructive' size='sm' onClick={onDelete} disabled={disabled} data-testid='delete-selected-btn'>
                                <Trash2 className='size-4' />
                                Delete ({selectedCount})
                            </Button>
                        }
                    />
                    <TooltipContent>Delete selected items (Delete)</TooltipContent>
                </Tooltip>

                {/* More actions dropdown (if additional actions are available) */}
                {hasAdditionalActions && (
                    <DropdownMenu>
                        <Tooltip>
                            <TooltipTrigger
                                render={
                                    <DropdownMenuTrigger
                                        render={
                                            <Button variant='outline' size='icon-sm' disabled={disabled} data-testid='more-actions-btn'>
                                                <MoreHorizontal className='size-4' />
                                            </Button>
                                        }
                                    />
                                }
                            />
                            <TooltipContent>More actions</TooltipContent>
                        </Tooltip>
                        <DropdownMenuContent align='end'>
                            {onCopy && (
                                <DropdownMenuItem onClick={onCopy} data-testid='copy-selected-btn'>
                                    <Copy className='size-4' />
                                    Copy to...
                                </DropdownMenuItem>
                            )}
                            {onMove && (
                                <DropdownMenuItem onClick={onMove} data-testid='move-selected-btn'>
                                    <Move className='size-4' />
                                    Move to...
                                </DropdownMenuItem>
                            )}
                            {(onCopy || onMove) && onEditTags && <DropdownMenuSeparator />}
                            {onEditTags && (
                                <DropdownMenuItem onClick={onEditTags} data-testid='edit-tags-selected-btn'>
                                    <Tags className='size-4' />
                                    Edit tags...
                                </DropdownMenuItem>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
            </div>
        </div>
    );
}
