import { useState, useCallback, useEffect, useMemo } from 'react';
import { FolderPlus, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

import type { CreateFolderInput, CreateFolderResponse } from '@/types/object';

interface NewFolderDialogProps {
    isOpen: boolean;
    onClose: () => void;
    /** Bucket name to create folder in */
    bucketName: string;
    /** Connection ID to use */
    connectionId: string;
    /** Current prefix (parent folder path) */
    currentPrefix?: string;
    /** Callback when folder is created successfully */
    onFolderCreated?: () => void;
}

type DialogStatus = 'idle' | 'creating' | 'completed' | 'error';

export function NewFolderDialog({ isOpen, onClose, bucketName, connectionId, currentPrefix = '', onFolderCreated }: NewFolderDialogProps) {
    const [folderName, setFolderName] = useState('');
    const [status, setStatus] = useState<DialogStatus>('idle');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    // Reset state when dialog opens
    useEffect(() => {
        if (isOpen) {
            setFolderName('');
            setStatus('idle');
            setErrorMessage(null);
        }
    }, [isOpen]);

    // Validate folder name
    const validation = useMemo(() => {
        const trimmedName = folderName.trim();

        if (!trimmedName) {
            return { isValid: false, error: null };
        }

        // Check for invalid characters
        if (trimmedName.includes('\\')) {
            return { isValid: false, error: 'Folder name cannot contain backslashes' };
        }

        if (trimmedName.includes('\0')) {
            return { isValid: false, error: 'Folder name contains invalid characters' };
        }

        // Check for consecutive slashes
        if (trimmedName.includes('//')) {
            return { isValid: false, error: 'Folder name cannot contain consecutive slashes' };
        }

        // Check for leading/trailing slashes in folder name (we'll add trailing slash ourselves)
        if (trimmedName.startsWith('/')) {
            return { isValid: false, error: 'Folder name cannot start with a slash' };
        }

        // Check max length (accounting for prefix and trailing slash)
        const fullKey = `${currentPrefix}${trimmedName}/`;
        if (fullKey.length > 1024) {
            return { isValid: false, error: 'Folder path is too long (max 1024 characters)' };
        }

        return { isValid: true, error: null };
    }, [folderName, currentPrefix]);

    // Full folder key preview
    const fullFolderKey = useMemo(() => {
        const trimmedName = folderName.trim();
        if (!trimmedName) return null;
        // Remove trailing slash if user added one, we'll add it ourselves
        const cleanName = trimmedName.endsWith('/') ? trimmedName.slice(0, -1) : trimmedName;
        return `${currentPrefix}${cleanName}/`;
    }, [folderName, currentPrefix]);

    // Handle create folder
    const handleCreate = useCallback(async () => {
        if (!validation.isValid || !fullFolderKey) return;

        setStatus('creating');
        setErrorMessage(null);

        try {
            const input: CreateFolderInput = {
                bucketName,
                connectionId,
                folderKey: fullFolderKey,
            };

            await invoke<CreateFolderResponse>('create_folder', { input });

            setStatus('completed');
            toast.success(`Folder "${folderName.trim()}" created successfully`);

            // Call callback and close after a brief delay
            onFolderCreated?.();
            setTimeout(() => {
                onClose();
            }, 500);
        } catch (error) {
            setStatus('error');
            const message = error instanceof Error ? error.message : String(error);
            setErrorMessage(message);
            toast.error(`Failed to create folder: ${message}`);
        }
    }, [validation.isValid, fullFolderKey, bucketName, connectionId, folderName, onFolderCreated, onClose]);

    // Handle close
    const handleClose = useCallback(() => {
        if (status === 'creating') {
            // Don't allow closing while creating
            return;
        }
        onClose();
    }, [status, onClose]);

    // Handle key press
    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent) => {
            if (e.key === 'Enter' && validation.isValid && status === 'idle') {
                e.preventDefault();
                handleCreate();
            }
        },
        [validation.isValid, status, handleCreate],
    );

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='sm:max-w-md' data-testid='new-folder-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <FolderPlus className='size-5 text-primary' />
                        Create New Folder
                    </DialogTitle>
                    <DialogDescription>
                        {status === 'idle'
                            ? 'Enter a name for the new folder.'
                            : status === 'creating'
                              ? 'Creating folder...'
                              : status === 'completed'
                                ? 'Folder created successfully!'
                                : 'Failed to create folder.'}
                    </DialogDescription>
                </DialogHeader>

                {status === 'idle' && (
                    <div className='space-y-4 py-4'>
                        {/* Current location */}
                        {currentPrefix && (
                            <div className='rounded-md border bg-muted/30 p-3'>
                                <Label className='mb-1 block text-xs font-medium text-muted-foreground'>Location</Label>
                                <p className='text-sm font-medium'>{currentPrefix}</p>
                            </div>
                        )}

                        {/* Folder name input */}
                        <div className='space-y-2'>
                            <Label htmlFor='folder-name' className='text-sm font-medium'>
                                Folder Name
                            </Label>
                            <Input
                                id='folder-name'
                                value={folderName}
                                onChange={(e) => setFolderName(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder='e.g., documents, reports, 2024'
                                autoFocus
                                data-testid='folder-name-input'
                            />
                            <p className='text-xs text-muted-foreground'>
                                Folder names can contain letters, numbers, hyphens, underscores, and nested paths (e.g., "reports/2024").
                            </p>
                        </div>

                        {/* Validation error */}
                        {validation.error && (
                            <div className='flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive'>
                                <AlertTriangle className='size-4 shrink-0' />
                                {validation.error}
                            </div>
                        )}

                        {/* Full path preview */}
                        {fullFolderKey && validation.isValid && (
                            <div className='space-y-2'>
                                <Label className='text-xs font-medium text-muted-foreground'>Full Path</Label>
                                <div className='rounded-md border bg-muted/30 p-2'>
                                    <code className='text-xs break-all'>{fullFolderKey}</code>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Creating state */}
                {status === 'creating' && (
                    <div className='flex flex-col items-center justify-center py-8'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Creating folder...</p>
                    </div>
                )}

                {/* Completed state */}
                {status === 'completed' && (
                    <div className='flex flex-col items-center justify-center py-8'>
                        <CheckCircle2 className='size-8 text-green-500' />
                        <p className='mt-3 text-sm font-medium'>Folder created successfully!</p>
                        <p className='mt-1 text-xs text-muted-foreground'>{fullFolderKey}</p>
                    </div>
                )}

                {/* Error state */}
                {status === 'error' && (
                    <div className='space-y-4 py-4'>
                        <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                            <AlertTriangle className='size-5 shrink-0 text-destructive' />
                            <div>
                                <p className='text-sm font-medium text-destructive'>Failed to create folder</p>
                                <p className='mt-1 text-xs text-destructive/80'>{errorMessage}</p>
                            </div>
                        </div>
                    </div>
                )}

                <DialogFooter>
                    {status === 'idle' && (
                        <>
                            <Button variant='outline' onClick={handleClose} data-testid='cancel-create-folder-btn'>
                                Cancel
                            </Button>
                            <Button onClick={handleCreate} disabled={!validation.isValid || !folderName.trim()} data-testid='create-folder-btn'>
                                <FolderPlus className='mr-1 size-4' />
                                Create Folder
                            </Button>
                        </>
                    )}
                    {status === 'creating' && (
                        <Button variant='outline' disabled>
                            <Loader2 className='mr-1 size-4 animate-spin' />
                            Creating...
                        </Button>
                    )}
                    {(status === 'completed' || status === 'error') && (
                        <Button onClick={handleClose} data-testid='close-create-folder-btn'>
                            {status === 'error' ? 'Close' : 'Done'}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
