import { useState, useCallback, useEffect, useMemo } from 'react';
import { Pencil, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

import type { RenameObjectInput, RenameObjectResponse } from '@/types/object';

interface RenameObjectDialogProps {
    isOpen: boolean;
    onClose: () => void;
    /** Bucket name containing the object */
    bucketName: string;
    /** Connection ID to use */
    connectionId: string;
    /** Current object key (full path) */
    objectKey: string;
    /** Display name (filename without path) */
    displayName: string;
    /** Current prefix (parent folder path) */
    currentPrefix?: string;
    /** Callback when object is renamed successfully */
    onRenamed?: () => void;
}

type DialogStatus = 'idle' | 'renaming' | 'completed' | 'error';

export function RenameObjectDialog({
    isOpen,
    onClose,
    bucketName,
    connectionId,
    objectKey,
    displayName,
    currentPrefix = '',
    onRenamed,
}: RenameObjectDialogProps) {
    const [newName, setNewName] = useState('');
    const [status, setStatus] = useState<DialogStatus>('idle');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    // Reset state when dialog opens
    useEffect(() => {
        if (isOpen) {
            // Initialize with current filename (without extension for easier editing)
            setNewName(displayName);
            setStatus('idle');
            setErrorMessage(null);
        }
    }, [isOpen, displayName]);

    // Validate new name
    const validation = useMemo(() => {
        const trimmedName = newName.trim();

        if (!trimmedName) {
            return { isValid: false, error: null };
        }

        // Check for invalid characters
        if (trimmedName.includes('\\')) {
            return { isValid: false, error: 'Name cannot contain backslashes' };
        }

        if (trimmedName.includes('\0')) {
            return { isValid: false, error: 'Name contains invalid characters' };
        }

        // Check for leading slashes
        if (trimmedName.startsWith('/')) {
            return { isValid: false, error: 'Name cannot start with a slash' };
        }

        // Check for trailing slashes (files shouldn't have trailing slashes)
        if (trimmedName.endsWith('/')) {
            return { isValid: false, error: 'File name cannot end with a slash' };
        }

        // Check if name is the same as the original
        if (trimmedName === displayName) {
            return { isValid: false, error: 'New name must be different from the current name' };
        }

        // Check max length (accounting for prefix)
        const fullKey = `${currentPrefix}${trimmedName}`;
        if (fullKey.length > 1024) {
            return { isValid: false, error: 'Path is too long (max 1024 characters)' };
        }

        return { isValid: true, error: null };
    }, [newName, currentPrefix, displayName]);

    // Full new key preview
    const newKey = useMemo(() => {
        const trimmedName = newName.trim();
        if (!trimmedName) return null;
        return `${currentPrefix}${trimmedName}`;
    }, [newName, currentPrefix]);

    // Handle rename
    const handleRename = useCallback(async () => {
        if (!validation.isValid || !newKey) return;

        setStatus('renaming');
        setErrorMessage(null);

        try {
            const input: RenameObjectInput = {
                bucketName,
                connectionId,
                oldKey: objectKey,
                newKey,
            };

            await invoke<RenameObjectResponse>('rename_object', { input });

            setStatus('completed');
            toast.success(`Renamed "${displayName}" to "${newName.trim()}"`);

            // Call callback and close after a brief delay
            onRenamed?.();
            setTimeout(() => {
                onClose();
            }, 500);
        } catch (error) {
            setStatus('error');
            const message = error instanceof Error ? error.message : String(error);
            setErrorMessage(message);
            toast.error(`Failed to rename: ${message}`);
        }
    }, [validation.isValid, newKey, bucketName, connectionId, objectKey, displayName, newName, onRenamed, onClose]);

    // Handle close
    const handleClose = useCallback(() => {
        if (status === 'renaming') {
            // Don't allow closing while renaming
            return;
        }
        onClose();
    }, [status, onClose]);

    // Handle key press
    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent) => {
            if (e.key === 'Enter' && validation.isValid && status === 'idle') {
                e.preventDefault();
                handleRename();
            }
        },
        [validation.isValid, status, handleRename],
    );

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='sm:max-w-md' data-testid='rename-object-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Pencil className='size-5 text-primary' />
                        Rename Object
                    </DialogTitle>
                    <DialogDescription>
                        {status === 'idle'
                            ? 'Enter a new name for the object.'
                            : status === 'renaming'
                              ? 'Renaming object...'
                              : status === 'completed'
                                ? 'Object renamed successfully!'
                                : 'Failed to rename object.'}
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

                        {/* Current name */}
                        <div className='rounded-md border bg-muted/30 p-3'>
                            <Label className='mb-1 block text-xs font-medium text-muted-foreground'>Current Name</Label>
                            <p className='text-sm font-medium'>{displayName}</p>
                        </div>

                        {/* New name input */}
                        <div className='space-y-2'>
                            <Label htmlFor='new-name' className='text-sm font-medium'>
                                New Name
                            </Label>
                            <Input
                                id='new-name'
                                value={newName}
                                onChange={(e) => setNewName(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder='Enter new name'
                                autoFocus
                                data-testid='new-name-input'
                            />
                        </div>

                        {/* Validation error */}
                        {validation.error && (
                            <div className='flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive'>
                                <AlertTriangle className='size-4 shrink-0' />
                                {validation.error}
                            </div>
                        )}

                        {/* Full path preview */}
                        {newKey && validation.isValid && (
                            <div className='space-y-2'>
                                <Label className='text-xs font-medium text-muted-foreground'>New Path</Label>
                                <div className='rounded-md border bg-muted/30 p-2'>
                                    <code className='text-xs break-all'>{newKey}</code>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Renaming state */}
                {status === 'renaming' && (
                    <div className='flex flex-col items-center justify-center py-8'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Renaming object...</p>
                    </div>
                )}

                {/* Completed state */}
                {status === 'completed' && (
                    <div className='flex flex-col items-center justify-center py-8'>
                        <CheckCircle2 className='size-8 text-green-500' />
                        <p className='mt-3 text-sm font-medium'>Object renamed successfully!</p>
                        <p className='mt-1 text-xs text-muted-foreground'>{newKey}</p>
                    </div>
                )}

                {/* Error state */}
                {status === 'error' && (
                    <div className='space-y-4 py-4'>
                        <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                            <AlertTriangle className='size-5 shrink-0 text-destructive' />
                            <div>
                                <p className='text-sm font-medium text-destructive'>Failed to rename object</p>
                                <p className='mt-1 text-xs text-destructive/80'>{errorMessage}</p>
                            </div>
                        </div>
                    </div>
                )}

                <DialogFooter>
                    {status === 'idle' && (
                        <>
                            <Button variant='outline' onClick={handleClose} data-testid='cancel-rename-btn'>
                                Cancel
                            </Button>
                            <Button onClick={handleRename} disabled={!validation.isValid || !newName.trim()} data-testid='rename-btn'>
                                <Pencil className='mr-1 size-4' />
                                Rename
                            </Button>
                        </>
                    )}
                    {status === 'renaming' && (
                        <Button variant='outline' disabled>
                            <Loader2 className='mr-1 size-4 animate-spin' />
                            Renaming...
                        </Button>
                    )}
                    {(status === 'completed' || status === 'error') && (
                        <Button onClick={handleClose} data-testid='close-rename-btn'>
                            {status === 'error' ? 'Close' : 'Done'}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
