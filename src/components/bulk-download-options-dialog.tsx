import { useState, useCallback } from 'react';
import { Download, FolderTree, Replace, SkipForward, FileText } from 'lucide-react';
import { open } from '@tauri-apps/plugin-dialog';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

import type { ConflictStrategy } from '@/types/download';

interface BulkDownloadOptionsDialogProps {
    isOpen: boolean;
    onClose: () => void;
    selectedCount: number;
    onConfirm: (options: BulkDownloadOptions) => void;
}

export interface BulkDownloadOptions {
    downloadPath?: string;
    preserveStructure: boolean;
    conflictStrategy: ConflictStrategy;
}

const conflictStrategyLabels: Record<ConflictStrategy, { label: string; description: string; icon: React.ElementType }> = {
    rename: { label: 'Rename', description: 'Add number suffix to new files', icon: FileText },
    overwrite: { label: 'Overwrite', description: 'Replace existing files', icon: Replace },
    skip: { label: 'Skip', description: 'Skip files that exist', icon: SkipForward },
};

export function BulkDownloadOptionsDialog({ isOpen, onClose, selectedCount, onConfirm }: BulkDownloadOptionsDialogProps) {
    const [downloadPath, setDownloadPath] = useState<string | undefined>(undefined);
    const [preserveStructure, setPreserveStructure] = useState(true);
    const [conflictStrategy, setConflictStrategy] = useState<ConflictStrategy>('rename');
    const [isSelectingFolder, setIsSelectingFolder] = useState(false);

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
            preserveStructure,
            conflictStrategy,
        });
        // Reset state for next time
        setDownloadPath(undefined);
        setPreserveStructure(true);
        setConflictStrategy('rename');
    }, [downloadPath, preserveStructure, conflictStrategy, onConfirm]);

    const handleClose = useCallback(() => {
        // Reset state
        setDownloadPath(undefined);
        setPreserveStructure(true);
        setConflictStrategy('rename');
        onClose();
    }, [onClose]);

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='sm:max-w-md' data-testid='bulk-download-options-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Download className='size-5 text-primary' />
                        Download {selectedCount} Files
                    </DialogTitle>
                    <DialogDescription>Configure download options for the selected files.</DialogDescription>
                </DialogHeader>

                <div className='space-y-4 py-4'>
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

                    {/* Preserve folder structure */}
                    <div className='flex items-start gap-3 rounded-md border p-3'>
                        <Checkbox
                            id='preserve-structure'
                            checked={preserveStructure}
                            onCheckedChange={(checked) => setPreserveStructure(checked === true)}
                            data-testid='preserve-structure-checkbox'
                        />
                        <div className='flex-1 space-y-1'>
                            <Label htmlFor='preserve-structure' className='flex cursor-pointer items-center gap-2 text-sm font-medium'>
                                <FolderTree className='size-4 text-muted-foreground' />
                                Preserve folder structure
                            </Label>
                            <p className='text-xs text-muted-foreground'>
                                Create local folders matching S3 key paths. If disabled, all files download to the same folder.
                            </p>
                        </div>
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
                    <Button onClick={handleConfirm} data-testid='start-download-btn'>
                        <Download className='mr-1 size-4' />
                        Download
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
