import { useState, useCallback, useEffect } from 'react';
import { Settings2, Loader2, CheckCircle2, AlertTriangle, Plus, X, Save } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';

import type { GetObjectMetadataInput, GetObjectMetadataResponse, UpdateObjectMetadataInput, UpdateObjectMetadataResponse } from '@/types/object';

interface EditObjectMetadataDialogProps {
    isOpen: boolean;
    onClose: () => void;
    /** Bucket name containing the object */
    bucketName: string;
    /** Connection ID to use */
    connectionId: string;
    /** Object key to edit metadata for */
    objectKey: string;
    /** Display name for the object */
    displayName: string;
    /** Callback when metadata is updated successfully */
    onMetadataUpdated?: () => void;
}

type DialogStatus = 'loading' | 'idle' | 'saving' | 'completed' | 'error';

interface MetadataEntry {
    key: string;
    value: string;
    isNew?: boolean;
}

// Common MIME types for quick selection
const COMMON_CONTENT_TYPES = [
    'application/json',
    'application/octet-stream',
    'application/pdf',
    'application/xml',
    'application/zip',
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'text/css',
    'text/csv',
    'text/html',
    'text/javascript',
    'text/plain',
    'video/mp4',
];

// Common cache control directives
const COMMON_CACHE_CONTROLS = [
    'no-cache',
    'no-store',
    'max-age=3600',
    'max-age=86400',
    'max-age=604800',
    'max-age=31536000',
    'public, max-age=86400',
    'private, max-age=3600',
];

export function EditObjectMetadataDialog({
    isOpen,
    onClose,
    bucketName,
    connectionId,
    objectKey,
    displayName,
    onMetadataUpdated,
}: EditObjectMetadataDialogProps) {
    const [status, setStatus] = useState<DialogStatus>('loading');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    // System metadata fields
    const [contentType, setContentType] = useState<string>('');
    const [cacheControl, setCacheControl] = useState<string>('');
    const [contentEncoding, setContentEncoding] = useState<string>('');
    const [contentLanguage, setContentLanguage] = useState<string>('');
    const [contentDisposition, setContentDisposition] = useState<string>('');

    // User-defined metadata
    const [userMetadata, setUserMetadata] = useState<MetadataEntry[]>([]);

    // Original values for comparison
    const [originalMetadata, setOriginalMetadata] = useState<GetObjectMetadataResponse | null>(null);

    // Fetch metadata callback (defined before useEffect)
    const fetchMetadata = useCallback(async () => {
        setStatus('loading');
        setErrorMessage(null);

        try {
            const input: GetObjectMetadataInput = {
                bucketName,
                connectionId,
                objectKey,
            };

            const response = await invoke<GetObjectMetadataResponse>('get_object_metadata', { input });

            // Populate form fields
            setContentType(response.systemMetadata.contentType || '');
            setCacheControl(response.systemMetadata.cacheControl || '');
            setContentEncoding(response.systemMetadata.contentEncoding || '');
            setContentLanguage(response.systemMetadata.contentLanguage || '');
            setContentDisposition(response.systemMetadata.contentDisposition || '');

            // Convert user metadata to array of entries
            const entries = Object.entries(response.userMetadata).map(([key, value]) => ({
                key,
                value,
            }));
            setUserMetadata(entries);

            setOriginalMetadata(response);
            setStatus('idle');
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setErrorMessage(message);
            setStatus('error');
        }
    }, [bucketName, connectionId, objectKey]);

    // Fetch metadata when dialog opens
    useEffect(() => {
        if (isOpen && objectKey) {
            fetchMetadata();
        }
    }, [isOpen, objectKey, fetchMetadata]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            setStatus('loading');
            setErrorMessage(null);
            setContentType('');
            setCacheControl('');
            setContentEncoding('');
            setContentLanguage('');
            setContentDisposition('');
            setUserMetadata([]);
            setOriginalMetadata(null);
        }
    }, [isOpen]);

    // Handle save
    const handleSave = useCallback(async () => {
        // Validate user metadata keys
        for (const entry of userMetadata) {
            if (entry.key && !/^[a-zA-Z0-9_-]+$/.test(entry.key)) {
                toast.error(`Invalid metadata key "${entry.key}". Keys can only contain alphanumeric characters, hyphens, and underscores.`);
                return;
            }
        }

        setStatus('saving');
        setErrorMessage(null);

        try {
            // Build user metadata object (filter out empty keys)
            const userMetadataObj: Record<string, string> = {};
            for (const entry of userMetadata) {
                if (entry.key.trim()) {
                    userMetadataObj[entry.key.trim()] = entry.value;
                }
            }

            const input: UpdateObjectMetadataInput = {
                bucketName,
                connectionId,
                objectKey,
                contentType: contentType || undefined,
                cacheControl: cacheControl || undefined,
                contentEncoding: contentEncoding || undefined,
                contentLanguage: contentLanguage || undefined,
                contentDisposition: contentDisposition || undefined,
                userMetadata: userMetadataObj,
            };

            await invoke<UpdateObjectMetadataResponse>('update_object_metadata', { input });

            setStatus('completed');
            toast.success('Metadata updated successfully');

            // Call callback and close after a brief delay
            onMetadataUpdated?.();
            setTimeout(() => {
                onClose();
            }, 500);
        } catch (error) {
            setStatus('error');
            const message = error instanceof Error ? error.message : String(error);
            setErrorMessage(message);
            toast.error(`Failed to update metadata: ${message}`);
        }
    }, [
        bucketName,
        connectionId,
        objectKey,
        contentType,
        cacheControl,
        contentEncoding,
        contentLanguage,
        contentDisposition,
        userMetadata,
        onMetadataUpdated,
        onClose,
    ]);

    // Handle close
    const handleClose = useCallback(() => {
        if (status === 'saving') {
            return; // Don't allow closing while saving
        }
        onClose();
    }, [status, onClose]);

    // Add new metadata entry
    const handleAddMetadata = useCallback(() => {
        setUserMetadata((prev) => [...prev, { key: '', value: '', isNew: true }]);
    }, []);

    // Remove metadata entry
    const handleRemoveMetadata = useCallback((index: number) => {
        setUserMetadata((prev) => prev.filter((_, i) => i !== index));
    }, []);

    // Update metadata entry
    const handleUpdateMetadata = useCallback((index: number, field: 'key' | 'value', value: string) => {
        setUserMetadata((prev) => prev.map((entry, i) => (i === index ? { ...entry, [field]: value } : entry)));
    }, []);

    // Format file size
    const formatSize = (bytes: number): string => {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
        if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
        return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='max-h-[90vh] sm:max-w-[600px]' data-testid='edit-metadata-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Settings2 className='size-5 text-primary' />
                        Edit Object Metadata
                    </DialogTitle>
                    <DialogDescription className='truncate'>{displayName}</DialogDescription>
                </DialogHeader>

                {/* Loading state */}
                {status === 'loading' && (
                    <div className='flex flex-col items-center justify-center py-12'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Loading metadata...</p>
                    </div>
                )}

                {/* Error state (loading failed) */}
                {status === 'error' && !originalMetadata && (
                    <div className='space-y-4 py-4'>
                        <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                            <AlertTriangle className='size-5 shrink-0 text-destructive' />
                            <div>
                                <p className='text-sm font-medium text-destructive'>Failed to load metadata</p>
                                <p className='mt-1 text-xs text-destructive/80'>{errorMessage}</p>
                            </div>
                        </div>
                        <div className='flex justify-end'>
                            <Button variant='outline' onClick={fetchMetadata}>
                                Try again
                            </Button>
                        </div>
                    </div>
                )}

                {/* Edit form */}
                {(status === 'idle' || status === 'saving' || (status === 'error' && originalMetadata)) && originalMetadata && (
                    <ScrollArea className='max-h-[60vh] pr-4'>
                        <div className='space-y-6 py-4'>
                            {/* Object info (read-only) */}
                            <div className='space-y-1 rounded-md border bg-muted/30 p-3'>
                                <div className='flex justify-between text-sm'>
                                    <span className='text-muted-foreground'>Size</span>
                                    <span className='font-medium'>{formatSize(originalMetadata.systemMetadata.contentLength)}</span>
                                </div>
                                {originalMetadata.systemMetadata.etag && (
                                    <div className='flex justify-between text-sm'>
                                        <span className='text-muted-foreground'>ETag</span>
                                        <span className='max-w-[300px] truncate font-mono text-xs'>{originalMetadata.systemMetadata.etag}</span>
                                    </div>
                                )}
                                {originalMetadata.systemMetadata.storageClass && (
                                    <div className='flex justify-between text-sm'>
                                        <span className='text-muted-foreground'>Storage Class</span>
                                        <span className='font-medium'>{originalMetadata.systemMetadata.storageClass}</span>
                                    </div>
                                )}
                            </div>

                            <Separator />

                            {/* System Metadata */}
                            <div className='space-y-4'>
                                <h3 className='text-sm font-semibold'>System Metadata</h3>

                                {/* Content-Type */}
                                <div className='space-y-2'>
                                    <Label htmlFor='content-type' className='text-sm'>
                                        Content-Type
                                    </Label>
                                    <Input
                                        id='content-type'
                                        value={contentType}
                                        onChange={(e) => setContentType(e.target.value)}
                                        placeholder='e.g., application/json'
                                        list='content-types'
                                        data-testid='content-type-input'
                                    />
                                    <datalist id='content-types'>
                                        {COMMON_CONTENT_TYPES.map((type) => (
                                            <option key={type} value={type} />
                                        ))}
                                    </datalist>
                                    <p className='text-xs text-muted-foreground'>MIME type that describes the file format</p>
                                </div>

                                {/* Cache-Control */}
                                <div className='space-y-2'>
                                    <Label htmlFor='cache-control' className='text-sm'>
                                        Cache-Control
                                    </Label>
                                    <Input
                                        id='cache-control'
                                        value={cacheControl}
                                        onChange={(e) => setCacheControl(e.target.value)}
                                        placeholder='e.g., max-age=3600'
                                        list='cache-controls'
                                        data-testid='cache-control-input'
                                    />
                                    <datalist id='cache-controls'>
                                        {COMMON_CACHE_CONTROLS.map((cc) => (
                                            <option key={cc} value={cc} />
                                        ))}
                                    </datalist>
                                    <p className='text-xs text-muted-foreground'>Caching directives for browsers and CDNs</p>
                                </div>

                                {/* Content-Encoding */}
                                <div className='space-y-2'>
                                    <Label htmlFor='content-encoding' className='text-sm'>
                                        Content-Encoding
                                    </Label>
                                    <Input
                                        id='content-encoding'
                                        value={contentEncoding}
                                        onChange={(e) => setContentEncoding(e.target.value)}
                                        placeholder='e.g., gzip'
                                        data-testid='content-encoding-input'
                                    />
                                    <p className='text-xs text-muted-foreground'>Encoding applied to the content (e.g., gzip, deflate)</p>
                                </div>

                                {/* Content-Language */}
                                <div className='space-y-2'>
                                    <Label htmlFor='content-language' className='text-sm'>
                                        Content-Language
                                    </Label>
                                    <Input
                                        id='content-language'
                                        value={contentLanguage}
                                        onChange={(e) => setContentLanguage(e.target.value)}
                                        placeholder='e.g., en-US'
                                        data-testid='content-language-input'
                                    />
                                    <p className='text-xs text-muted-foreground'>Language of the content</p>
                                </div>

                                {/* Content-Disposition */}
                                <div className='space-y-2'>
                                    <Label htmlFor='content-disposition' className='text-sm'>
                                        Content-Disposition
                                    </Label>
                                    <Input
                                        id='content-disposition'
                                        value={contentDisposition}
                                        onChange={(e) => setContentDisposition(e.target.value)}
                                        placeholder='e.g., attachment; filename="file.txt"'
                                        data-testid='content-disposition-input'
                                    />
                                    <p className='text-xs text-muted-foreground'>How the content should be displayed (inline or attachment)</p>
                                </div>
                            </div>

                            <Separator />

                            {/* User-defined Metadata */}
                            <div className='space-y-4'>
                                <div className='flex items-center justify-between'>
                                    <h3 className='text-sm font-semibold'>Custom Metadata</h3>
                                    <Button variant='outline' size='sm' onClick={handleAddMetadata} data-testid='add-metadata-btn'>
                                        <Plus className='mr-1 size-4' />
                                        Add
                                    </Button>
                                </div>
                                <p className='text-xs text-muted-foreground'>
                                    Custom key-value pairs (stored as x-amz-meta-* headers). Keys can only contain alphanumeric characters, hyphens, and
                                    underscores.
                                </p>

                                {userMetadata.length === 0 ? (
                                    <div className='rounded-md border border-dashed p-4 text-center'>
                                        <p className='text-sm text-muted-foreground'>No custom metadata</p>
                                    </div>
                                ) : (
                                    <div className='space-y-2'>
                                        {userMetadata.map((entry, index) => (
                                            <div key={index} className='flex items-center gap-2'>
                                                <Input
                                                    value={entry.key}
                                                    onChange={(e) => handleUpdateMetadata(index, 'key', e.target.value)}
                                                    placeholder='Key'
                                                    className='flex-1'
                                                    data-testid={`metadata-key-${index}`}
                                                />
                                                <Input
                                                    value={entry.value}
                                                    onChange={(e) => handleUpdateMetadata(index, 'value', e.target.value)}
                                                    placeholder='Value'
                                                    className='flex-1'
                                                    data-testid={`metadata-value-${index}`}
                                                />
                                                <Button
                                                    variant='ghost'
                                                    size='icon'
                                                    className='shrink-0'
                                                    onClick={() => handleRemoveMetadata(index)}
                                                    data-testid={`remove-metadata-${index}`}
                                                >
                                                    <X className='size-4' />
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Save error */}
                            {status === 'error' && originalMetadata && errorMessage && (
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
                        <p className='mt-3 text-sm font-medium'>Metadata updated successfully!</p>
                    </div>
                )}

                {/* Saving state */}
                {status === 'saving' && (
                    <div className='flex flex-col items-center justify-center py-12'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Saving metadata...</p>
                    </div>
                )}

                <DialogFooter>
                    {(status === 'idle' || (status === 'error' && originalMetadata)) && (
                        <>
                            <Button variant='outline' onClick={handleClose} data-testid='cancel-metadata-btn'>
                                Cancel
                            </Button>
                            <Button onClick={handleSave} data-testid='save-metadata-btn'>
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
                    {(status === 'completed' || (status === 'error' && !originalMetadata)) && (
                        <Button onClick={handleClose} data-testid='close-metadata-btn'>
                            {status === 'error' ? 'Close' : 'Done'}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
