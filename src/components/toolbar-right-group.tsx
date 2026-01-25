import { Upload, FolderUp, FolderPlus, Keyboard, ChevronDown } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getModKey } from '@/hooks';

export interface ToolbarRightGroupProps {
    /** Callback when upload files is clicked */
    onUploadFiles?: () => void;
    /** Callback when upload folder is clicked */
    onUploadFolder?: () => void;
    /** Callback when create folder is clicked */
    onCreateFolder?: () => void;
    /** Callback when shortcuts button is clicked */
    onShowShortcuts?: () => void;
    /** Whether the upload actions are disabled */
    uploadDisabled?: boolean;
    /** Whether the create folder action is disabled */
    createFolderDisabled?: boolean;
    /** Whether to show the upload dropdown */
    showUpload?: boolean;
    /** Whether to show the create folder button */
    showCreateFolder?: boolean;
    /** Whether to show the shortcuts button */
    showShortcuts?: boolean;
    /** Custom class name */
    className?: string;
}

/**
 * ToolbarRightGroup - A reusable right-side toolbar group with upload dropdown,
 * create folder button, and keyboard shortcuts button.
 *
 * Features:
 * - Upload dropdown with "Upload Files" and "Upload Folder" options
 * - Create Folder button
 * - Keyboard Shortcuts button (icon only)
 * - Tooltips with keyboard shortcut hints
 */
export function ToolbarRightGroup({
    onUploadFiles,
    onUploadFolder,
    onCreateFolder,
    onShowShortcuts,
    uploadDisabled = false,
    createFolderDisabled = false,
    showUpload = true,
    showCreateFolder = true,
    showShortcuts = true,
    className = '',
}: ToolbarRightGroupProps) {
    const modKey = getModKey();

    return (
        <div className={`flex items-center gap-2 ${className}`} data-testid='toolbar-right-group'>
            {/* Upload Dropdown */}
            {showUpload && (
                <DropdownMenu>
                    <Tooltip>
                        <TooltipTrigger
                            render={
                                <DropdownMenuTrigger
                                    render={
                                        <Button variant='outline' size='sm' disabled={uploadDisabled} data-testid='upload-dropdown-trigger'>
                                            <Upload className='size-4' />
                                            Upload
                                            <ChevronDown className='ml-1 size-3' data-icon='inline-end' />
                                        </Button>
                                    }
                                />
                            }
                        />
                        <TooltipContent>Upload files or folders</TooltipContent>
                    </Tooltip>
                    <DropdownMenuContent align='end' data-testid='upload-dropdown-content'>
                        <DropdownMenuItem onClick={onUploadFiles} data-testid='upload-files-option'>
                            <Upload className='size-4' />
                            Upload Files
                            <span className='ml-auto text-xs text-muted-foreground'>{modKey}+U</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={onUploadFolder} data-testid='upload-folder-option'>
                            <FolderUp className='size-4' />
                            Upload Folder
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            )}

            {/* Create Folder Button */}
            {showCreateFolder && (
                <Tooltip>
                    <TooltipTrigger
                        render={
                            <Button variant='outline' size='sm' onClick={onCreateFolder} disabled={createFolderDisabled} data-testid='create-folder-btn'>
                                <FolderPlus className='size-4' />
                                Create Folder
                            </Button>
                        }
                    />
                    <TooltipContent>Create new folder ({modKey}+Shift+N)</TooltipContent>
                </Tooltip>
            )}

            {/* Keyboard Shortcuts Button */}
            {showShortcuts && (
                <Tooltip>
                    <TooltipTrigger
                        render={
                            <Button variant='ghost' size='icon-sm' onClick={onShowShortcuts} data-testid='shortcuts-btn'>
                                <Keyboard className='size-4' />
                            </Button>
                        }
                    />
                    <TooltipContent>Keyboard shortcuts (?)</TooltipContent>
                </Tooltip>
            )}
        </div>
    );
}
