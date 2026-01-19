import { useState, useCallback, useEffect } from 'react';
import { File, Loader2, AlertTriangle, Download, Info } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

import { formatFileSize, formatDate } from '@/lib/file-types';
import type { GetObjectMetadataInput, GetObjectMetadataResponse } from '@/types/object';

interface UnsupportedPreviewDialogProps {
    isOpen: boolean;
    onClose: () => void;
    /** Bucket name containing the object */
    bucketName: string;
    /** Connection ID to use */
    connectionId: string;
    /** Object key to preview */
    objectKey: string;
    /** Display name for the object */
    displayName: string;
    /** Callback to download the file */
    onDownload?: (key: string) => void;
}

type DialogStatus = 'loading' | 'idle' | 'error';

/**
 * Get file extension for display
 */
function getFileExtension(filename: string): string {
    const parts = filename.split('.');
    return parts.length > 1 ? parts.pop()?.toUpperCase() || 'FILE' : 'FILE';
}

export function UnsupportedPreviewDialog({ isOpen, onClose, bucketName, connectionId, objectKey, displayName, onDownload }: UnsupportedPreviewDialogProps) {
    const [status, setStatus] = useState<DialogStatus>('loading');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [metadata, setMetadata] = useState<GetObjectMetadataResponse | null>(null);

    // Fetch metadata
    const fetchMetadata = useCallback(async () => {
        setStatus('loading');
        setErrorMessage(null);

        try {
            const metadataResponse = await invoke<GetObjectMetadataResponse>('get_object_metadata', {
                input: {
                    bucketName,
                    connectionId,
                    objectKey,
                } as GetObjectMetadataInput,
            });

            setMetadata(metadataResponse);
            setStatus('idle');
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setErrorMessage(message);
            setStatus('error');
        }
    }, [bucketName, connectionId, objectKey]);

    // Fetch data when dialog opens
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
            setMetadata(null);
        }
    }, [isOpen]);

    // Handle close
    const handleClose = useCallback(() => {
        onClose();
    }, [onClose]);

    // Handle download
    const handleDownload = useCallback(() => {
        if (onDownload) {
            onDownload(objectKey);
            toast.success('Download started');
        }
    }, [onDownload, objectKey]);

    // Extract metadata values
    const fileSize = metadata?.systemMetadata?.contentLength ?? 0;
    const contentType = metadata?.systemMetadata?.contentType ?? 'Unknown';
    const lastModified = metadata?.systemMetadata?.lastModified;
    const storageClass = metadata?.systemMetadata?.storageClass ?? 'STANDARD';
    const fileExtension = getFileExtension(displayName);

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='flex max-h-[90vh] flex-col sm:max-w-[500px]' data-testid='unsupported-preview-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <File className='size-5 text-muted-foreground' />
                        File Preview
                    </DialogTitle>
                    <DialogDescription className='truncate'>{displayName}</DialogDescription>
                </DialogHeader>

                {/* Loading state */}
                {status === 'loading' && (
                    <div className='flex flex-col items-center justify-center py-16'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Loading file info...</p>
                    </div>
                )}

                {/* Error state */}
                {status === 'error' && (
                    <div className='space-y-4 py-4'>
                        <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                            <AlertTriangle className='size-5 shrink-0 text-destructive' />
                            <div>
                                <p className='text-sm font-medium text-destructive'>Failed to load file info</p>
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

                {/* File info display */}
                {status === 'idle' && (
                    <div className='flex flex-col space-y-4'>
                        {/* File icon and name */}
                        <div className='flex flex-col items-center rounded-md border bg-muted/30 p-6'>
                            <div className='relative'>
                                <File className='size-16 text-muted-foreground' strokeWidth={1.5} />
                                <span className='absolute right-0 bottom-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold'>{fileExtension}</span>
                            </div>
                            <p className='mt-3 text-center text-sm font-medium break-all'>{displayName}</p>
                        </div>

                        {/* Info message */}
                        <div className='flex items-start gap-2 rounded-md border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-blue-700 dark:text-blue-300'>
                            <Info className='mt-0.5 size-4 shrink-0' />
                            <p>This file type cannot be previewed directly. You can download it to view with an appropriate application.</p>
                        </div>

                        {/* File metadata */}
                        <div className='space-y-2 rounded-md border bg-muted/20 p-4'>
                            <div className='flex justify-between text-sm'>
                                <span className='text-muted-foreground'>Size</span>
                                <span>{formatFileSize(fileSize)}</span>
                            </div>
                            <div className='flex justify-between text-sm'>
                                <span className='text-muted-foreground'>Type</span>
                                <span className='max-w-[200px] truncate text-right'>{contentType}</span>
                            </div>
                            {lastModified && (
                                <div className='flex justify-between text-sm'>
                                    <span className='text-muted-foreground'>Modified</span>
                                    <span>{formatDate(lastModified)}</span>
                                </div>
                            )}
                            <div className='flex justify-between text-sm'>
                                <span className='text-muted-foreground'>Storage Class</span>
                                <span>{storageClass}</span>
                            </div>
                        </div>

                        {/* Download button */}
                        {onDownload && (
                            <Button onClick={handleDownload} className='w-full' data-testid='download-btn'>
                                <Download className='mr-2 size-4' />
                                Download File
                            </Button>
                        )}

                        {/* File info badges */}
                        <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
                            <Badge variant='secondary'>{fileExtension} File</Badge>
                            {fileSize > 0 && <Badge variant='secondary'>{formatFileSize(fileSize)}</Badge>}
                            <Badge variant='outline'>{contentType}</Badge>
                        </div>
                    </div>
                )}

                <DialogFooter>
                    <Button onClick={handleClose} variant='outline' data-testid='close-preview-btn'>
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
