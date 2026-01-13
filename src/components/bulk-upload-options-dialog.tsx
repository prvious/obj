import { useState, useCallback } from 'react';
import { Upload, Replace, SkipForward, FileText } from 'lucide-react';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

import type { UploadConflictStrategy } from '@/types/upload';

interface BulkUploadOptionsDialogProps {
    isOpen: boolean;
    onClose: () => void;
    selectedCount: number;
    onConfirm: (options: BulkUploadOptions) => void;
}

export interface BulkUploadOptions {
    conflictStrategy: UploadConflictStrategy;
}

const conflictStrategyLabels: Record<UploadConflictStrategy, { label: string; description: string; icon: React.ElementType }> = {
    rename: { label: 'Rename', description: 'Add number suffix to new files', icon: FileText },
    overwrite: { label: 'Overwrite', description: 'Replace existing files', icon: Replace },
    skip: { label: 'Skip', description: 'Skip files that exist', icon: SkipForward },
};

export function BulkUploadOptionsDialog({ isOpen, onClose, selectedCount, onConfirm }: BulkUploadOptionsDialogProps) {
    const [conflictStrategy, setConflictStrategy] = useState<UploadConflictStrategy>('rename');

    const handleConfirm = useCallback(() => {
        onConfirm({
            conflictStrategy,
        });
        // Reset state for next time
        setConflictStrategy('rename');
    }, [conflictStrategy, onConfirm]);

    const handleClose = useCallback(() => {
        // Reset state
        setConflictStrategy('rename');
        onClose();
    }, [onClose]);

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='sm:max-w-md' data-testid='bulk-upload-options-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Upload className='size-5 text-primary' />
                        Upload {selectedCount} Files
                    </DialogTitle>
                    <DialogDescription>Configure upload options for the selected files.</DialogDescription>
                </DialogHeader>

                <div className='space-y-4 py-4'>
                    {/* Conflict resolution strategy */}
                    <div className='space-y-2'>
                        <Label className='text-sm font-medium'>If file already exists in S3</Label>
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

                    {/* Info about destination */}
                    <div className='rounded-md bg-muted p-3 text-sm'>
                        <p className='text-muted-foreground'>
                            Files will be uploaded to the current folder in the bucket. Folder structure from your local file paths will be preserved.
                        </p>
                    </div>
                </div>

                <DialogFooter>
                    <Button variant='outline' onClick={handleClose} data-testid='cancel-options-btn'>
                        Cancel
                    </Button>
                    <Button onClick={handleConfirm} data-testid='start-upload-btn'>
                        <Upload className='mr-1 size-4' />
                        Upload
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
