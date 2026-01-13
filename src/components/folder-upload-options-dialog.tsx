import { useState, useCallback, useEffect } from 'react';
import { Upload, FolderTree, Loader2, Replace, SkipForward, FileText, Layers, FolderOpen } from 'lucide-react';
import { open } from '@tauri-apps/plugin-dialog';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';

import type { UploadConflictStrategy, FolderUploadMode, ScanFolderForUploadResponse } from '@/types/upload';
import { scanFolderForUpload, formatFileSize } from '@/types/upload';

interface FolderUploadOptionsDialogProps {
    isOpen: boolean;
    onClose: () => void;
    bucketName: string;
    connectionId: string;
    currentPrefix: string;
    onConfirm: (options: FolderUploadOptions) => void;
}

export interface FolderUploadOptions {
    folderPath: string;
    uploadMode: FolderUploadMode;
    conflictStrategy: UploadConflictStrategy;
    includeEmptyDirectories: boolean;
}

const uploadModeLabels: Record<FolderUploadMode, { label: string; description: string; icon: React.ElementType }> = {
    hierarchical: { label: 'Preserve Structure', description: 'Keep folder hierarchy', icon: FolderTree },
    flat: { label: 'Flat', description: 'Upload all files to one folder', icon: Layers },
};

const conflictStrategyLabels: Record<UploadConflictStrategy, { label: string; description: string; icon: React.ElementType }> = {
    rename: { label: 'Rename', description: 'Add number suffix to new files', icon: FileText },
    overwrite: { label: 'Overwrite', description: 'Replace existing files', icon: Replace },
    skip: { label: 'Skip', description: 'Skip files that exist', icon: SkipForward },
};

export function FolderUploadOptionsDialog({ isOpen, onClose, bucketName, currentPrefix, onConfirm }: FolderUploadOptionsDialogProps) {
    const [folderPath, setFolderPath] = useState<string | undefined>(undefined);
    const [uploadMode, setUploadMode] = useState<FolderUploadMode>('hierarchical');
    const [conflictStrategy, setConflictStrategy] = useState<UploadConflictStrategy>('rename');
    const [includeEmptyDirectories, setIncludeEmptyDirectories] = useState(false);
    const [isSelectingFolder, setIsSelectingFolder] = useState(false);
    const [isScanning, setIsScanning] = useState(false);
    const [scanResult, setScanResult] = useState<ScanFolderForUploadResponse | null>(null);
    const [scanError, setScanError] = useState<string | null>(null);

    // Reset state when dialog opens
    useEffect(() => {
        if (isOpen) {
            setFolderPath(undefined);
            setUploadMode('hierarchical');
            setConflictStrategy('rename');
            setIncludeEmptyDirectories(false);
            setScanResult(null);
            setScanError(null);
        }
    }, [isOpen]);

    // Scan folder when path is selected
    useEffect(() => {
        if (folderPath) {
            setIsScanning(true);
            setScanError(null);
            setScanResult(null);

            scanFolderForUpload({
                folderPath,
                destinationPrefix: currentPrefix || undefined,
            })
                .then((result) => {
                    setScanResult(result);
                })
                .catch((error) => {
                    setScanError(error instanceof Error ? error.message : String(error));
                })
                .finally(() => {
                    setIsScanning(false);
                });
        }
    }, [folderPath, currentPrefix]);

    const handleSelectFolder = useCallback(async () => {
        setIsSelectingFolder(true);
        try {
            const selected = await open({
                directory: true,
                multiple: false,
                title: 'Select folder to upload',
            });
            if (selected) {
                setFolderPath(selected);
            }
        } catch (error) {
            console.error('Failed to select folder:', error);
        } finally {
            setIsSelectingFolder(false);
        }
    }, []);

    const handleConfirm = useCallback(() => {
        if (!folderPath) return;

        onConfirm({
            folderPath,
            uploadMode,
            conflictStrategy,
            includeEmptyDirectories,
        });
        // Reset state for next time
        setFolderPath(undefined);
        setUploadMode('hierarchical');
        setConflictStrategy('rename');
        setIncludeEmptyDirectories(false);
        setScanResult(null);
    }, [folderPath, uploadMode, conflictStrategy, includeEmptyDirectories, onConfirm]);

    const handleClose = useCallback(() => {
        // Reset state
        setFolderPath(undefined);
        setUploadMode('hierarchical');
        setConflictStrategy('rename');
        setIncludeEmptyDirectories(false);
        setScanResult(null);
        setScanError(null);
        onClose();
    }, [onClose]);

    // Extract folder name for display
    const folderName = folderPath ? folderPath.split(/[/\\]/).pop() || folderPath : undefined;

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='sm:max-w-md' data-testid='folder-upload-options-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Upload className='size-5 text-primary' />
                        Upload Folder
                    </DialogTitle>
                    <DialogDescription>
                        Select a folder to upload to <span className='font-medium text-foreground'>{bucketName}</span>
                        {currentPrefix && (
                            <>
                                {' '}
                                / <span className='font-medium text-foreground'>{currentPrefix.replace(/\/$/, '')}</span>
                            </>
                        )}
                    </DialogDescription>
                </DialogHeader>

                <div className='space-y-4 py-4'>
                    {/* Folder selection */}
                    <div className='space-y-2'>
                        <Label className='text-sm font-medium'>Source Folder</Label>
                        <div className='flex gap-2'>
                            <div className='flex flex-1 items-center gap-2 truncate rounded-md border bg-muted/50 px-3 py-2 text-sm'>
                                {folderPath ? (
                                    <>
                                        <FolderOpen className='size-4 text-amber-500' />
                                        <span className='truncate'>{folderName}</span>
                                    </>
                                ) : (
                                    <span className='text-muted-foreground'>No folder selected</span>
                                )}
                            </div>
                            <Button variant='outline' size='sm' onClick={handleSelectFolder} disabled={isSelectingFolder} data-testid='select-folder-btn'>
                                Browse...
                            </Button>
                        </div>
                        {folderPath && <p className='truncate text-xs text-muted-foreground'>{folderPath}</p>}
                    </div>

                    {/* Scan results */}
                    {isScanning && (
                        <div className='flex items-center justify-center gap-2 rounded-md border bg-muted/50 p-4'>
                            <Loader2 className='size-4 animate-spin' />
                            <span className='text-sm text-muted-foreground'>Scanning folder...</span>
                        </div>
                    )}

                    {scanError && (
                        <div className='rounded-md border border-destructive bg-destructive/10 p-4'>
                            <p className='text-sm text-destructive'>{scanError}</p>
                        </div>
                    )}

                    {scanResult && (
                        <div className='rounded-md border bg-muted/50 p-4'>
                            <div className='flex items-center justify-between'>
                                <span className='text-sm text-muted-foreground'>Files to upload:</span>
                                <span className='font-medium'>{scanResult.totalFiles}</span>
                            </div>
                            <div className='flex items-center justify-between'>
                                <span className='text-sm text-muted-foreground'>Total size:</span>
                                <span className='font-medium'>{formatFileSize(scanResult.totalBytes)}</span>
                            </div>
                            {scanResult.hasEmptyDirectories && (
                                <div className='flex items-center justify-between'>
                                    <span className='text-sm text-muted-foreground'>Empty directories:</span>
                                    <span className='font-medium'>{scanResult.emptyDirectoryCount}</span>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Upload mode */}
                    {folderPath && scanResult && (
                        <>
                            <div className='space-y-2'>
                                <Label className='text-sm font-medium'>Upload Mode</Label>
                                <Select value={uploadMode} onValueChange={(value) => setUploadMode(value as FolderUploadMode)}>
                                    <SelectTrigger className='w-full' data-testid='upload-mode-select'>
                                        <SelectValue>{uploadModeLabels[uploadMode].label}</SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {(Object.entries(uploadModeLabels) as [FolderUploadMode, typeof uploadModeLabels.hierarchical][]).map(
                                            ([value, { label, description, icon: Icon }]) => (
                                                <SelectItem key={value} value={value} data-testid={`upload-mode-${value}`}>
                                                    <Icon className='size-4 text-muted-foreground' />
                                                    <div className='flex flex-col'>
                                                        <span>{label}</span>
                                                        <span className='text-xs text-muted-foreground'>{description}</span>
                                                    </div>
                                                </SelectItem>
                                            ),
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* Conflict resolution strategy */}
                            <div className='space-y-2'>
                                <Label className='text-sm font-medium'>If file already exists</Label>
                                <Select value={conflictStrategy} onValueChange={(value) => setConflictStrategy(value as UploadConflictStrategy)}>
                                    <SelectTrigger className='w-full' data-testid='conflict-strategy-select'>
                                        <SelectValue>{conflictStrategyLabels[conflictStrategy].label}</SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {(Object.entries(conflictStrategyLabels) as [UploadConflictStrategy, typeof conflictStrategyLabels.rename][]).map(
                                            ([value, { label, description, icon: Icon }]) => (
                                                <SelectItem key={value} value={value} data-testid={`conflict-strategy-${value}`}>
                                                    <Icon className='size-4 text-muted-foreground' />
                                                    <div className='flex flex-col'>
                                                        <span>{label}</span>
                                                        <span className='text-xs text-muted-foreground'>{description}</span>
                                                    </div>
                                                </SelectItem>
                                            ),
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* Empty directories option */}
                            {scanResult.hasEmptyDirectories && (
                                <div className='flex items-center space-x-2'>
                                    <Checkbox
                                        id='include-empty-dirs'
                                        checked={includeEmptyDirectories}
                                        onCheckedChange={(checked) => setIncludeEmptyDirectories(checked === true)}
                                        data-testid='include-empty-dirs-checkbox'
                                    />
                                    <Label htmlFor='include-empty-dirs' className='text-sm font-normal'>
                                        Include empty directories (creates placeholder objects)
                                    </Label>
                                </div>
                            )}
                        </>
                    )}
                </div>

                <DialogFooter>
                    <Button variant='outline' onClick={handleClose} data-testid='cancel-options-btn'>
                        Cancel
                    </Button>
                    <Button
                        onClick={handleConfirm}
                        disabled={!folderPath || isScanning || !!scanError || !scanResult || scanResult.totalFiles === 0}
                        data-testid='start-folder-upload-btn'
                    >
                        <Upload className='mr-1 size-4' />
                        Upload {scanResult?.totalFiles ? `(${scanResult.totalFiles} files)` : ''}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
