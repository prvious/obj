import { useState, useCallback, useEffect } from 'react';
import { FileText, Loader2, AlertTriangle, Copy, Check, Info, Database, Tag, Tags } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';

import type { GetObjectMetadataInput, GetObjectMetadataResponse, GetObjectTaggingInput, GetObjectTaggingResponse, ObjectTag } from '@/types/object';

interface ViewObjectMetadataDialogProps {
    isOpen: boolean;
    onClose: () => void;
    /** Bucket name containing the object */
    bucketName: string;
    /** Connection ID to use */
    connectionId: string;
    /** Object key to view metadata for */
    objectKey: string;
    /** Display name for the object */
    displayName: string;
    /** Callback to open the edit dialog */
    onEditMetadata?: () => void;
    /** Callback to open the edit tags dialog */
    onEditTags?: () => void;
}

type DialogStatus = 'loading' | 'idle' | 'error';

/** Format bytes to human-readable string */
function formatSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** Format ISO date string to readable format */
function formatDate(isoDate?: string): string {
    if (!isoDate) return '-';
    try {
        const date = new Date(isoDate);
        return date.toLocaleString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return isoDate;
    }
}

/** Metadata row component for displaying key-value pairs */
function MetadataRow({ label, value, copyable = false, mono = false }: { label: string; value: string | undefined; copyable?: boolean; mono?: boolean }) {
    const [copied, setCopied] = useState(false);

    const handleCopy = async () => {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            toast.success(`${label} copied to clipboard`);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error('Failed to copy to clipboard');
        }
    };

    const displayValue = value || '-';

    return (
        <div className='flex items-start justify-between gap-4 py-2'>
            <span className='shrink-0 text-sm text-muted-foreground'>{label}</span>
            <div className='flex items-center gap-2'>
                <span className={`text-right text-sm ${mono ? 'max-w-[280px] truncate font-mono text-xs' : ''}`} title={value || undefined}>
                    {displayValue}
                </span>
                {copyable && value && (
                    <Button variant='ghost' size='sm' className='size-6 p-0' onClick={handleCopy} title={`Copy ${label}`}>
                        {copied ? <Check className='size-3 text-green-500' /> : <Copy className='size-3' />}
                    </Button>
                )}
            </div>
        </div>
    );
}

export function ViewObjectMetadataDialog({
    isOpen,
    onClose,
    bucketName,
    connectionId,
    objectKey,
    displayName,
    onEditMetadata,
    onEditTags,
}: ViewObjectMetadataDialogProps) {
    const [status, setStatus] = useState<DialogStatus>('loading');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [metadata, setMetadata] = useState<GetObjectMetadataResponse | null>(null);
    const [tags, setTags] = useState<ObjectTag[]>([]);
    const [tagsLoading, setTagsLoading] = useState(false);

    // Fetch metadata callback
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
            setMetadata(response);
            setStatus('idle');
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setErrorMessage(message);
            setStatus('error');
        }
    }, [bucketName, connectionId, objectKey]);

    // Fetch tags callback
    const fetchTags = useCallback(async () => {
        setTagsLoading(true);
        try {
            const input: GetObjectTaggingInput = {
                bucketName,
                connectionId,
                objectKey,
            };
            const response = await invoke<GetObjectTaggingResponse>('get_object_tagging', { input });
            setTags(response.tags);
        } catch {
            // Silently fail for tags - they're not critical
            setTags([]);
        } finally {
            setTagsLoading(false);
        }
    }, [bucketName, connectionId, objectKey]);

    // Fetch metadata and tags when dialog opens
    useEffect(() => {
        if (isOpen && objectKey) {
            fetchMetadata();
            fetchTags();
        }
    }, [isOpen, objectKey, fetchMetadata, fetchTags]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            setStatus('loading');
            setErrorMessage(null);
            setMetadata(null);
            setTags([]);
        }
    }, [isOpen]);

    // Handle close
    const handleClose = useCallback(() => {
        onClose();
    }, [onClose]);

    // Handle edit button click
    const handleEdit = useCallback(() => {
        onClose();
        onEditMetadata?.();
    }, [onClose, onEditMetadata]);

    // Handle edit tags button click
    const handleEditTags = useCallback(() => {
        onClose();
        onEditTags?.();
    }, [onClose, onEditTags]);

    // Count custom metadata entries
    const customMetadataCount = metadata ? Object.keys(metadata.userMetadata).length : 0;

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='max-h-[90vh] sm:max-w-[550px]' data-testid='view-metadata-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <FileText className='size-5 text-primary' />
                        Object Metadata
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

                {/* Error state */}
                {status === 'error' && (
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

                {/* Metadata content */}
                {status === 'idle' && metadata && (
                    <ScrollArea className='max-h-[60vh] pr-4'>
                        <div className='space-y-5 py-4'>
                            {/* Object Info Section */}
                            <div className='space-y-1'>
                                <div className='mb-3 flex items-center gap-2'>
                                    <Info className='size-4 text-primary' />
                                    <h3 className='text-sm font-semibold'>Object Information</h3>
                                </div>
                                <div className='rounded-md border bg-muted/30 px-4'>
                                    <MetadataRow label='Object Key' value={metadata.objectKey} copyable mono />
                                    <Separator />
                                    <MetadataRow label='Bucket' value={metadata.bucketName} copyable />
                                    <Separator />
                                    <MetadataRow label='Size' value={formatSize(metadata.systemMetadata.contentLength)} />
                                    <Separator />
                                    <MetadataRow label='Last Modified' value={formatDate(metadata.systemMetadata.lastModified)} />
                                    <Separator />
                                    <MetadataRow label='ETag' value={metadata.systemMetadata.etag} copyable mono />
                                    <Separator />
                                    <div className='flex items-start justify-between gap-4 py-2'>
                                        <span className='shrink-0 text-sm text-muted-foreground'>Storage Class</span>
                                        <Badge variant='secondary'>{metadata.systemMetadata.storageClass || 'STANDARD'}</Badge>
                                    </div>
                                </div>
                            </div>

                            {/* System Metadata Section */}
                            <div className='space-y-1'>
                                <div className='mb-3 flex items-center gap-2'>
                                    <Database className='size-4 text-primary' />
                                    <h3 className='text-sm font-semibold'>HTTP Headers</h3>
                                </div>
                                <div className='rounded-md border bg-muted/30 px-4'>
                                    <MetadataRow label='Content-Type' value={metadata.systemMetadata.contentType} />
                                    <Separator />
                                    <MetadataRow label='Cache-Control' value={metadata.systemMetadata.cacheControl} />
                                    <Separator />
                                    <MetadataRow label='Content-Encoding' value={metadata.systemMetadata.contentEncoding} />
                                    <Separator />
                                    <MetadataRow label='Content-Language' value={metadata.systemMetadata.contentLanguage} />
                                    <Separator />
                                    <MetadataRow label='Content-Disposition' value={metadata.systemMetadata.contentDisposition} />
                                </div>
                            </div>

                            {/* Custom Metadata Section */}
                            <div className='space-y-1'>
                                <div className='mb-3 flex items-center gap-2'>
                                    <Tag className='size-4 text-primary' />
                                    <h3 className='text-sm font-semibold'>Custom Metadata</h3>
                                    <Badge variant='outline' className='ml-auto'>
                                        {customMetadataCount} {customMetadataCount === 1 ? 'entry' : 'entries'}
                                    </Badge>
                                </div>
                                {customMetadataCount === 0 ? (
                                    <div className='rounded-md border border-dashed p-4 text-center'>
                                        <p className='text-sm text-muted-foreground'>No custom metadata</p>
                                    </div>
                                ) : (
                                    <div className='rounded-md border bg-muted/30 px-4'>
                                        {Object.entries(metadata.userMetadata).map(([key, value], index, arr) => (
                                            <div key={key}>
                                                <MetadataRow label={`x-amz-meta-${key}`} value={value} copyable />
                                                {index < arr.length - 1 && <Separator />}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Object Tags Section */}
                            <div className='space-y-1'>
                                <div className='mb-3 flex items-center gap-2'>
                                    <Tags className='size-4 text-primary' />
                                    <h3 className='text-sm font-semibold'>Object Tags</h3>
                                    {tagsLoading ? (
                                        <Loader2 className='ml-auto size-4 animate-spin text-muted-foreground' />
                                    ) : (
                                        <Badge variant='outline' className='ml-auto'>
                                            {tags.length} {tags.length === 1 ? 'tag' : 'tags'}
                                        </Badge>
                                    )}
                                </div>
                                {tagsLoading ? (
                                    <div className='rounded-md border border-dashed p-4 text-center'>
                                        <p className='text-sm text-muted-foreground'>Loading tags...</p>
                                    </div>
                                ) : tags.length === 0 ? (
                                    <div className='rounded-md border border-dashed p-4 text-center'>
                                        <p className='text-sm text-muted-foreground'>No tags configured</p>
                                        {onEditTags && (
                                            <Button variant='ghost' size='sm' className='mt-2' onClick={handleEditTags}>
                                                Add Tags
                                            </Button>
                                        )}
                                    </div>
                                ) : (
                                    <div className='rounded-md border bg-muted/30 px-4'>
                                        {tags.map((tag, index) => (
                                            <div key={tag.key}>
                                                <MetadataRow label={tag.key} value={tag.value} copyable />
                                                {index < tags.length - 1 && <Separator />}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </ScrollArea>
                )}

                <DialogFooter>
                    {status === 'idle' && onEditTags && (
                        <Button variant='outline' onClick={handleEditTags} data-testid='edit-tags-btn'>
                            Edit Tags
                        </Button>
                    )}
                    {status === 'idle' && onEditMetadata && (
                        <Button variant='outline' onClick={handleEdit} data-testid='edit-metadata-btn'>
                            Edit Metadata
                        </Button>
                    )}
                    <Button onClick={handleClose} data-testid='close-metadata-btn'>
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
