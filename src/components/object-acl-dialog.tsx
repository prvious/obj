import { useState, useCallback, useEffect } from 'react';
import { Shield, Loader2, CheckCircle2, AlertTriangle, Save, Globe, Lock, Users } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

import type { GetObjectAclInput, GetObjectAclResponse, PutObjectAclInput, PutObjectAclResponse, ObjectAclInfo, ObjectAcl } from '@/types/object';

interface ObjectAclDialogProps {
    isOpen: boolean;
    onClose: () => void;
    /** Bucket name containing the object */
    bucketName: string;
    /** Connection ID to use */
    connectionId: string;
    /** Object key to edit ACL for */
    objectKey: string;
    /** Display name for the object */
    displayName: string;
    /** Callback when ACL is updated successfully */
    onAclUpdated?: () => void;
}

type DialogStatus = 'loading' | 'idle' | 'saving' | 'completed' | 'error';

export function ObjectAclDialog({ isOpen, onClose, bucketName, connectionId, objectKey, displayName, onAclUpdated }: ObjectAclDialogProps) {
    const [status, setStatus] = useState<DialogStatus>('loading');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    // Current ACL state
    const [currentAcl, setCurrentAcl] = useState<GetObjectAclResponse | null>(null);
    const [selectedAcl, setSelectedAcl] = useState<ObjectAcl>('private');
    const [aclOptions, setAclOptions] = useState<ObjectAclInfo[]>([]);

    // Fetch ACL and options
    const fetchAclData = useCallback(async () => {
        setStatus('loading');
        setErrorMessage(null);

        try {
            // Fetch ACL options first
            const options = await invoke<ObjectAclInfo[]>('get_object_acl_options');
            setAclOptions(options);

            // Fetch current ACL
            const input: GetObjectAclInput = {
                bucketName,
                connectionId,
                objectKey,
            };

            const response = await invoke<GetObjectAclResponse>('get_object_acl', { input });
            setCurrentAcl(response);

            // Determine the current canned ACL based on grants
            // Default to 'private' if we can't determine the exact ACL
            // This is a simplification - full ACL editing would need custom grants UI
            if (response.isPublicReadWrite) {
                setSelectedAcl('public-read-write');
            } else if (response.isPublicRead) {
                setSelectedAcl('public-read');
            } else {
                setSelectedAcl('private');
            }

            setStatus('idle');
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setErrorMessage(message);
            setStatus('error');
        }
    }, [bucketName, connectionId, objectKey]);

    // Fetch when dialog opens
    useEffect(() => {
        if (isOpen && objectKey) {
            fetchAclData();
        }
    }, [isOpen, objectKey, fetchAclData]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            setStatus('loading');
            setErrorMessage(null);
            setCurrentAcl(null);
            setSelectedAcl('private');
            setAclOptions([]);
        }
    }, [isOpen]);

    // Handle save
    const handleSave = useCallback(async () => {
        setStatus('saving');
        setErrorMessage(null);

        try {
            const input: PutObjectAclInput = {
                bucketName,
                connectionId,
                objectKey,
                acl: selectedAcl,
            };

            await invoke<PutObjectAclResponse>('put_object_acl', { input });

            setStatus('completed');
            toast.success('Object ACL updated successfully');

            // Call callback and close after a brief delay
            onAclUpdated?.();
            setTimeout(() => {
                onClose();
            }, 500);
        } catch (error) {
            setStatus('error');
            const message = error instanceof Error ? error.message : String(error);
            setErrorMessage(message);
            toast.error(`Failed to update ACL: ${message}`);
        }
    }, [bucketName, connectionId, objectKey, selectedAcl, onAclUpdated, onClose]);

    // Handle close
    const handleClose = useCallback(() => {
        if (status === 'saving') {
            return; // Don't allow closing while saving
        }
        onClose();
    }, [status, onClose]);

    // Get icon for ACL option
    const getAclIcon = (acl: ObjectAcl) => {
        switch (acl) {
            case 'public-read':
            case 'public-read-write':
                return <Globe className='size-4 text-destructive' />;
            case 'authenticated-read':
                return <Users className='size-4 text-amber-500' />;
            default:
                return <Lock className='size-4 text-green-500' />;
        }
    };

    // Check if selected ACL is public
    const isPublicAcl = selectedAcl === 'public-read' || selectedAcl === 'public-read-write';

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='max-h-[90vh] sm:max-w-[550px]' data-testid='object-acl-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Shield className='size-5 text-primary' />
                        Object Access Control
                    </DialogTitle>
                    <DialogDescription className='truncate'>{displayName}</DialogDescription>
                </DialogHeader>

                {/* Loading state */}
                {status === 'loading' && (
                    <div className='flex flex-col items-center justify-center py-12'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Loading ACL...</p>
                    </div>
                )}

                {/* Error state (loading failed) */}
                {status === 'error' && !currentAcl && (
                    <div className='space-y-4 py-4'>
                        <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                            <AlertTriangle className='size-5 shrink-0 text-destructive' />
                            <div>
                                <p className='text-sm font-medium text-destructive'>Failed to load ACL</p>
                                <p className='mt-1 text-xs text-destructive/80'>{errorMessage}</p>
                            </div>
                        </div>
                        <div className='flex justify-end'>
                            <Button variant='outline' onClick={fetchAclData}>
                                Try again
                            </Button>
                        </div>
                    </div>
                )}

                {/* Edit form */}
                {(status === 'idle' || status === 'saving' || (status === 'error' && currentAcl)) && currentAcl && (
                    <ScrollArea className='max-h-[60vh] pr-4'>
                        <div className='space-y-6 py-4'>
                            {/* Current ACL Info */}
                            <div className='space-y-2 rounded-md border bg-muted/30 p-3'>
                                <div className='flex items-center gap-2'>
                                    <span className='text-sm text-muted-foreground'>Owner:</span>
                                    <span className='text-sm font-medium'>{currentAcl.owner?.displayName || currentAcl.owner?.id || 'Unknown'}</span>
                                </div>
                                <div className='flex items-center gap-2'>
                                    <span className='text-sm text-muted-foreground'>Current Grants:</span>
                                    <span className='text-sm font-medium'>{currentAcl.grants.length} grant(s)</span>
                                </div>
                                {(currentAcl.isPublicRead || currentAcl.isPublicReadWrite) && (
                                    <div className='mt-2 flex items-center gap-2 text-sm text-destructive'>
                                        <Globe className='size-4' />
                                        <span>This object is publicly accessible</span>
                                    </div>
                                )}
                            </div>

                            <Separator />

                            {/* Public Access Warning */}
                            {isPublicAcl && (
                                <Alert variant='destructive' data-testid='public-access-warning'>
                                    <AlertTriangle className='size-4' />
                                    <AlertTitle>Public Access Warning</AlertTitle>
                                    <AlertDescription>
                                        {selectedAcl === 'public-read-write'
                                            ? 'Anyone on the internet will be able to read AND write to this object. This is a significant security risk.'
                                            : 'Anyone on the internet will be able to read this object. Make sure this is intentional.'}
                                    </AlertDescription>
                                </Alert>
                            )}

                            {/* ACL Selection */}
                            <div className='space-y-4'>
                                <h3 className='text-sm font-semibold'>Select Access Level</h3>
                                <RadioGroup value={selectedAcl} onValueChange={(value) => setSelectedAcl(value as ObjectAcl)} data-testid='acl-radio-group'>
                                    {aclOptions.map((option) => (
                                        <div key={option.acl} className='flex items-start space-x-3'>
                                            <RadioGroupItem value={option.acl} id={`acl-${option.acl}`} data-testid={`acl-option-${option.acl}`} />
                                            <div className='grid gap-1'>
                                                <Label htmlFor={`acl-${option.acl}`} className='flex cursor-pointer items-center gap-2 font-medium'>
                                                    {getAclIcon(option.acl)}
                                                    {option.displayName}
                                                    {option.isPublic && (
                                                        <span className='rounded-full bg-destructive/10 px-2 py-0.5 text-xs text-destructive'>Public</span>
                                                    )}
                                                </Label>
                                                <p className='text-sm text-muted-foreground'>{option.description}</p>
                                            </div>
                                        </div>
                                    ))}
                                </RadioGroup>
                            </div>

                            {/* Save error */}
                            {status === 'error' && currentAcl && errorMessage && (
                                <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                                    <AlertTriangle className='size-5 shrink-0 text-destructive' />
                                    <div>
                                        <p className='text-sm font-medium text-destructive'>Failed to save</p>
                                        <p className='mt-1 text-xs text-destructive/80'>{errorMessage}</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </ScrollArea>
                )}

                {/* Completed state */}
                {status === 'completed' && (
                    <div className='flex flex-col items-center justify-center py-12'>
                        <CheckCircle2 className='size-8 text-green-500' />
                        <p className='mt-3 text-sm font-medium'>ACL updated successfully!</p>
                    </div>
                )}

                {/* Saving state */}
                {status === 'saving' && (
                    <div className='flex flex-col items-center justify-center py-12'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Updating ACL...</p>
                    </div>
                )}

                <DialogFooter>
                    {(status === 'idle' || (status === 'error' && currentAcl)) && (
                        <>
                            <Button variant='outline' onClick={handleClose} data-testid='cancel-acl-btn'>
                                Cancel
                            </Button>
                            <Button onClick={handleSave} data-testid='save-acl-btn'>
                                <Save className='mr-1 size-4' />
                                Save Changes
                            </Button>
                        </>
                    )}
                    {status === 'saving' && (
                        <Button variant='outline' disabled>
                            <Loader2 className='mr-1 size-4 animate-spin' />
                            Saving...
                        </Button>
                    )}
                    {(status === 'completed' || (status === 'error' && !currentAcl)) && (
                        <Button onClick={handleClose} data-testid='close-acl-btn'>
                            {status === 'error' ? 'Close' : 'Done'}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
