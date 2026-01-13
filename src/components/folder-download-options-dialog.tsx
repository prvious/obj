import { useState, useCallback, useEffect } from 'react';
import { Download, FolderTree, Loader2, Replace, SkipForward, FileText, Layers } from 'lucide-react';
import { open } from '@tauri-apps/plugin-dialog';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

import type { ConflictStrategy, FolderDownloadMode, ScanFolderResponse } from '@/types/download';
import { scanFolder, formatFileSize } from '@/types/download';

interface FolderDownloadOptionsDialogProps {
    isOpen: boolean;
    onClose: () => void;
    folderPrefix: string;
    bucketName: string;
    connectionId: string;
    onConfirm: (options: FolderDownloadOptions) => void;
}

export interface FolderDownloadOptions {
    downloadPath?: string;
    downloadMode: FolderDownloadMode;
    conflictStrategy: ConflictStrategy;
}

const downloadModeLabels: Record<FolderDownloadMode, { label: string; description: string; icon: React.ElementType }> = {
    hierarchical: { label: 'Preserve Structure', description: 'Keep folder hierarchy from S3', icon: FolderTree },
    flat: { label: 'Flat', description: 'Download all files to one folder', icon: Layers },
};

const conflictStrategyLabels: Record<ConflictStrategy, { label: string; description: string; icon: React.ElementType }> = {
    rename: { label: 'Rename', description: 'Add number suffix to new files', icon: FileText },
    overwrite: { label: 'Overwrite', description: 'Replace existing files', icon: Replace },
    skip: { label: 'Skip', description: 'Skip files that exist', icon: SkipForward },
};

export function FolderDownloadOptionsDialog({ isOpen, onClose, folderPrefix, bucketName, connectionId, onConfirm }: FolderDownloadOptionsDialogProps) {
    const [downloadPath, setDownloadPath] = useState<string | undefined>(undefined);
    const [downloadMode, setDownloadMode] = useState<FolderDownloadMode>('hierarchical');
    const [conflictStrategy, setConflictStrategy] = useState<ConflictStrategy>('rename');
    const [isSelectingFolder, setIsSelectingFolder] = useState(false);
    const [isScanning, setIsScanning] = useState(false);
    const [scanResult, setScanResult] = useState<ScanFolderResponse | null>(null);
    const [scanError, setScanError] = useState<string | null>(null);

    // Scan folder when dialog opens
    useEffect(() => {
        if (isOpen && folderPrefix) {
            setIsScanning(true);
            setScanError(null);
            setScanResult(null);

            scanFolder({
                bucketName,
                connectionId,
                folderPrefix,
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
    }, [isOpen, folderPrefix, bucketName, connectionId]);

    const handleSelectFolder = useCallback(async () => {
        setIsSelectingFolder(true);
        try {
            const selected = await open({
                directory: true,
                multiple: false,
                title: 'Select download folder',
            });
            if (selected) {
                setDownloadPath(selected);
            }
        } catch (error) {
            console.error('Failed to select folder:', error);
        } finally {
            setIsSelectingFolder(false);
        }
    }, []);

    const handleConfirm = useCallback(() => {
        onConfirm({
            downloadPath,
            downloadMode,
            conflictStrategy,
        });
        // Reset state for next time
        setDownloadPath(undefined);
        setDownloadMode('hierarchical');
        setConflictStrategy('rename');
        setScanResult(null);
    }, [downloadPath, downloadMode, conflictStrategy, onConfirm]);

    const handleClose = useCallback(() => {
        // Reset state
        setDownloadPath(undefined);
        setDownloadMode('hierarchical');
        setConflictStrategy('rename');
        setScanResult(null);
        setScanError(null);
        onClose();
    }, [onClose]);

    // Extract folder name from prefix for display
    const folderName = folderPrefix.replace(/\/$/, '').split('/').pop() || folderPrefix;

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='sm:max-w-md' data-testid='folder-download-options-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Download className='size-5 text-primary' />
                        Download Folder
                    </DialogTitle>
                    <DialogDescription>
                        Download all files from <span className='font-medium text-foreground'>{folderName}</span>
                    </DialogDescription>
                </DialogHeader>

                <div className='space-y-4 py-4'>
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
                                <span className='text-sm text-muted-foreground'>Files to download:</span>
                                <span className='font-medium'>{scanResult.totalFiles}</span>
                            </div>
                            <div className='flex items-center justify-between'>
                                <span className='text-sm text-muted-foreground'>Total size:</span>
                                <span className='font-medium'>{formatFileSize(scanResult.totalBytes)}</span>
                            </div>
                        </div>
                    )}

                    {/* Download location */}
                    <div className='space-y-2'>
                        <Label className='text-sm font-medium'>Download Location</Label>
                        <div className='flex gap-2'>
                            <div className='flex-1 truncate rounded-md border bg-muted/50 px-3 py-2 text-sm'>{downloadPath || 'Default Downloads folder'}</div>
                            <Button variant='outline' size='sm' onClick={handleSelectFolder} disabled={isSelectingFolder} data-testid='select-folder-btn'>
                                Browse...
                            </Button>
                        </div>
                    </div>

                    {/* Download mode */}
                    <div className='space-y-2'>
                        <Label className='text-sm font-medium'>Download Mode</Label>
                        <Select value={downloadMode} onValueChange={(value) => setDownloadMode(value as FolderDownloadMode)}>
                            <SelectTrigger className='w-full' data-testid='download-mode-select'>
                                <SelectValue>{downloadModeLabels[downloadMode].label}</SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                                {(Object.entries(downloadModeLabels) as [FolderDownloadMode, typeof downloadModeLabels.hierarchical][]).map(
                                    ([value, { label, description, icon: Icon }]) => (
                                        <SelectItem key={value} value={value} data-testid={`download-mode-${value}`}>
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
                        <Select value={conflictStrategy} onValueChange={(value) => setConflictStrategy(value as ConflictStrategy)}>
                            <SelectTrigger className='w-full' data-testid='conflict-strategy-select'>
                                <SelectValue>{conflictStrategyLabels[conflictStrategy].label}</SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                                {(Object.entries(conflictStrategyLabels) as [ConflictStrategy, typeof conflictStrategyLabels.rename][]).map(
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
                </div>

                <DialogFooter>
                    <Button variant='outline' onClick={handleClose} data-testid='cancel-options-btn'>
                        Cancel
                    </Button>
                    <Button
                        onClick={handleConfirm}
                        disabled={isScanning || !!scanError || !scanResult || scanResult.totalFiles === 0}
                        data-testid='start-folder-download-btn'
                    >
                        <Download className='mr-1 size-4' />
                        Download {scanResult?.totalFiles ? `(${scanResult.totalFiles} files)` : ''}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
