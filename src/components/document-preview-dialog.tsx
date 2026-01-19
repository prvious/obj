import { useState, useCallback, useEffect } from 'react';
import { FileText, Loader2, AlertTriangle, Download, ExternalLink, FileSpreadsheet, Presentation, File } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';

import type { GetPresignedUrlInput, GetPresignedUrlResponse, GetObjectMetadataInput, GetObjectMetadataResponse } from '@/types/object';

interface DocumentPreviewDialogProps {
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

/** Document type categories */
type DocumentType = 'word' | 'excel' | 'powerpoint' | 'other';

/** Office document extensions mapped to their types */
const DOCUMENT_EXTENSIONS: Record<string, DocumentType> = {
    // Word documents
    doc: 'word',
    docx: 'word',
    docm: 'word',
    dot: 'word',
    dotx: 'word',
    dotm: 'word',
    odt: 'word',
    rtf: 'word',
    // Excel documents
    xls: 'excel',
    xlsx: 'excel',
    xlsm: 'excel',
    xlsb: 'excel',
    xlt: 'excel',
    xltx: 'excel',
    xltm: 'excel',
    ods: 'excel',
    csv: 'excel',
    // PowerPoint documents
    ppt: 'powerpoint',
    pptx: 'powerpoint',
    pptm: 'powerpoint',
    pot: 'powerpoint',
    potx: 'powerpoint',
    potm: 'powerpoint',
    pps: 'powerpoint',
    ppsx: 'powerpoint',
    ppsm: 'powerpoint',
    odp: 'powerpoint',
};

/** Check if a file extension suggests a document file */
export function hasDocumentExtension(filename: string): boolean {
    const ext = filename.toLowerCase().split('.').pop();
    return ext ? Object.keys(DOCUMENT_EXTENSIONS).includes(ext) : false;
}

/** Get document type from filename */
function getDocumentType(filename: string): DocumentType {
    const ext = filename.toLowerCase().split('.').pop();
    return ext ? (DOCUMENT_EXTENSIONS[ext] ?? 'other') : 'other';
}

/** Get document type label */
function getDocumentTypeLabel(type: DocumentType): string {
    switch (type) {
        case 'word':
            return 'Word Document';
        case 'excel':
            return 'Excel Spreadsheet';
        case 'powerpoint':
            return 'PowerPoint Presentation';
        default:
            return 'Document';
    }
}

/** Get icon for document type */
function getDocumentIcon(type: DocumentType) {
    switch (type) {
        case 'word':
            return FileText;
        case 'excel':
            return FileSpreadsheet;
        case 'powerpoint':
            return Presentation;
        default:
            return File;
    }
}

/** Get icon color for document type */
function getDocumentIconColor(type: DocumentType): string {
    switch (type) {
        case 'word':
            return 'text-blue-500';
        case 'excel':
            return 'text-green-500';
        case 'powerpoint':
            return 'text-orange-500';
        default:
            return 'text-muted-foreground';
    }
}

/** Format bytes to human-readable string */
function formatSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** Format date to locale string */
function formatDate(isoDate: string | undefined): string {
    if (!isoDate) return 'Unknown';
    try {
        const date = new Date(isoDate);
        return date.toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return isoDate;
    }
}

export function DocumentPreviewDialog({ isOpen, onClose, bucketName, connectionId, objectKey, displayName, onDownload }: DocumentPreviewDialogProps) {
    const [status, setStatus] = useState<DialogStatus>('loading');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [presignedUrl, setPresignedUrl] = useState<string | null>(null);
    const [metadata, setMetadata] = useState<GetObjectMetadataResponse | null>(null);

    // Determine document type
    const documentType = getDocumentType(displayName);
    const DocumentIcon = getDocumentIcon(documentType);
    const iconColor = getDocumentIconColor(documentType);
    const typeLabel = getDocumentTypeLabel(documentType);

    // Fetch presigned URL and metadata
    const fetchDocumentData = useCallback(async () => {
        setStatus('loading');
        setErrorMessage(null);

        try {
            // Fetch presigned URL and metadata in parallel
            const [urlResponse, metadataResponse] = await Promise.all([
                invoke<GetPresignedUrlResponse>('get_presigned_url', {
                    input: {
                        bucketName,
                        connectionId,
                        objectKey,
                        expiresIn: 3600, // 1 hour
                    } as GetPresignedUrlInput,
                }),
                invoke<GetObjectMetadataResponse>('get_object_metadata', {
                    input: {
                        bucketName,
                        connectionId,
                        objectKey,
                    } as GetObjectMetadataInput,
                }),
            ]);

            setPresignedUrl(urlResponse.url);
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
            fetchDocumentData();
        }
    }, [isOpen, objectKey, fetchDocumentData]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            setStatus('loading');
            setErrorMessage(null);
            setPresignedUrl(null);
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

    // Open URL in external browser
    const openExternalUrl = useCallback(async (url: string, serviceName: string) => {
        try {
            // Try to open in a new window/tab
            const opened = window.open(url, '_blank', 'noopener,noreferrer');
            if (opened) {
                toast.success(`Opening in ${serviceName}`);
            } else {
                // Popup blocked - copy URL to clipboard as fallback
                await navigator.clipboard.writeText(url);
                toast.info(`Popup blocked. ${serviceName} URL copied to clipboard.`);
            }
        } catch {
            // Fallback: copy URL to clipboard
            try {
                await navigator.clipboard.writeText(url);
                toast.info(`Could not open browser. ${serviceName} URL copied to clipboard.`);
            } catch {
                toast.error(`Failed to open ${serviceName}`);
            }
        }
    }, []);

    // Open in Microsoft Office Online viewer
    const handleOpenInOfficeOnline = useCallback(async () => {
        if (!presignedUrl) return;

        // Microsoft Office Online viewer URL format
        // Note: This works for publicly accessible URLs or properly encoded presigned URLs
        const viewerUrl = `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(presignedUrl)}`;
        await openExternalUrl(viewerUrl, 'Microsoft Office Online');
    }, [presignedUrl, openExternalUrl]);

    // Open in Google Docs viewer
    const handleOpenInGoogleDocs = useCallback(async () => {
        if (!presignedUrl) return;

        // Google Docs viewer URL format
        const viewerUrl = `https://docs.google.com/viewer?url=${encodeURIComponent(presignedUrl)}&embedded=true`;
        await openExternalUrl(viewerUrl, 'Google Docs Viewer');
    }, [presignedUrl, openExternalUrl]);

    // Extract metadata values
    const fileSize = metadata?.systemMetadata?.contentLength ?? 0;
    const contentType = metadata?.systemMetadata?.contentType ?? 'Unknown';
    const lastModified = metadata?.systemMetadata?.lastModified;

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='flex max-h-[90vh] flex-col sm:max-w-[500px]' data-testid='document-preview-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <DocumentIcon className={`size-5 ${iconColor}`} />
                        {typeLabel} Preview
                    </DialogTitle>
                    <DialogDescription className='truncate'>{displayName}</DialogDescription>
                </DialogHeader>

                {/* Loading state */}
                {status === 'loading' && (
                    <div className='flex flex-col items-center justify-center py-16'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Loading document info...</p>
                    </div>
                )}

                {/* Error state */}
                {status === 'error' && (
                    <div className='space-y-4 py-4'>
                        <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                            <AlertTriangle className='size-5 shrink-0 text-destructive' />
                            <div>
                                <p className='text-sm font-medium text-destructive'>Failed to load document info</p>
                                <p className='mt-1 text-xs text-destructive/80'>{errorMessage}</p>
                            </div>
                        </div>
                        <div className='flex justify-end'>
                            <Button variant='outline' onClick={fetchDocumentData}>
                                Try again
                            </Button>
                        </div>
                    </div>
                )}

                {/* Document info and actions */}
                {status === 'idle' && (
                    <div className='flex flex-col space-y-4'>
                        {/* Document icon and info */}
                        <div className='flex flex-col items-center rounded-md border bg-muted/30 p-6'>
                            <DocumentIcon className={`size-16 ${iconColor}`} strokeWidth={1.5} />
                            <p className='mt-3 text-center text-sm font-medium'>{displayName}</p>
                            <p className='mt-1 text-xs text-muted-foreground'>{typeLabel}</p>
                        </div>

                        {/* File metadata */}
                        <div className='space-y-2 rounded-md border bg-muted/20 p-4'>
                            <div className='flex justify-between text-sm'>
                                <span className='text-muted-foreground'>Size</span>
                                <span>{formatSize(fileSize)}</span>
                            </div>
                            <div className='flex justify-between text-sm'>
                                <span className='text-muted-foreground'>Type</span>
                                <span>{contentType}</span>
                            </div>
                            {lastModified && (
                                <div className='flex justify-between text-sm'>
                                    <span className='text-muted-foreground'>Modified</span>
                                    <span>{formatDate(lastModified)}</span>
                                </div>
                            )}
                        </div>

                        {/* Info message */}
                        <div className='rounded-md border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-blue-700 dark:text-blue-300'>
                            <p>Office documents cannot be previewed directly in the app. You can view them online or download to open locally.</p>
                        </div>

                        {/* Action buttons */}
                        <div className='space-y-2'>
                            <p className='text-xs font-medium text-muted-foreground uppercase'>View Online</p>
                            <div className='flex gap-2'>
                                <Button
                                    variant='outline'
                                    className='flex-1'
                                    onClick={handleOpenInOfficeOnline}
                                    disabled={!presignedUrl}
                                    data-testid='open-office-online-btn'
                                >
                                    <ExternalLink className='mr-2 size-4' />
                                    Microsoft Office
                                </Button>
                                <Button
                                    variant='outline'
                                    className='flex-1'
                                    onClick={handleOpenInGoogleDocs}
                                    disabled={!presignedUrl}
                                    data-testid='open-google-docs-btn'
                                >
                                    <ExternalLink className='mr-2 size-4' />
                                    Google Docs
                                </Button>
                            </div>
                        </div>

                        <Separator />

                        {/* Download section */}
                        {onDownload && (
                            <div className='space-y-2'>
                                <p className='text-xs font-medium text-muted-foreground uppercase'>Open Locally</p>
                                <Button onClick={handleDownload} className='w-full' data-testid='download-btn'>
                                    <Download className='mr-2 size-4' />
                                    Download to Open
                                </Button>
                            </div>
                        )}

                        {/* File info badges */}
                        <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
                            <Badge variant='secondary'>{typeLabel}</Badge>
                            {fileSize > 0 && <Badge variant='secondary'>{formatSize(fileSize)}</Badge>}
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
