import { useState, useCallback, useEffect } from 'react';
import { Image, Loader2, AlertTriangle, ZoomIn, ZoomOut, RotateCw, Download, Maximize2, Minimize2 } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';

import type { GetPresignedUrlInput, GetPresignedUrlResponse, GetObjectMetadataInput, GetObjectMetadataResponse } from '@/types/object';

interface ImagePreviewDialogProps {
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

/** Supported image MIME types */
const SUPPORTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml', 'image/bmp', 'image/x-icon', 'image/ico'];

/** Check if a content type is a supported image type */
export function isPreviewableImage(contentType?: string): boolean {
    if (!contentType) return false;
    return SUPPORTED_IMAGE_TYPES.some((type) => contentType.toLowerCase().startsWith(type));
}

/** Check if a file extension suggests an image */
export function hasImageExtension(filename: string): boolean {
    const ext = filename.toLowerCase().split('.').pop();
    const imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico'];
    return ext ? imageExtensions.includes(ext) : false;
}

/** Format bytes to human-readable string */
function formatSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function ImagePreviewDialog({ isOpen, onClose, bucketName, connectionId, objectKey, displayName, onDownload }: ImagePreviewDialogProps) {
    const [status, setStatus] = useState<DialogStatus>('loading');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [imageUrl, setImageUrl] = useState<string | null>(null);
    const [metadata, setMetadata] = useState<GetObjectMetadataResponse | null>(null);

    // Image display state
    const [zoom, setZoom] = useState(1);
    const [rotation, setRotation] = useState(0);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [imageDimensions, setImageDimensions] = useState<{ width: number; height: number } | null>(null);
    const [imageLoaded, setImageLoaded] = useState(false);

    // Fetch presigned URL and metadata
    const fetchImageData = useCallback(async () => {
        setStatus('loading');
        setErrorMessage(null);
        setImageLoaded(false);
        setImageDimensions(null);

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

            setImageUrl(urlResponse.url);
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
            fetchImageData();
        }
    }, [isOpen, objectKey, fetchImageData]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            setStatus('loading');
            setErrorMessage(null);
            setImageUrl(null);
            setMetadata(null);
            setZoom(1);
            setRotation(0);
            setIsFullscreen(false);
            setImageDimensions(null);
            setImageLoaded(false);
        }
    }, [isOpen]);

    // Handle close
    const handleClose = useCallback(() => {
        onClose();
    }, [onClose]);

    // Handle zoom
    const handleZoomIn = () => setZoom((z) => Math.min(z + 0.25, 3));
    const handleZoomOut = () => setZoom((z) => Math.max(z - 0.25, 0.25));
    const handleResetZoom = () => setZoom(1);

    // Handle rotation
    const handleRotate = () => setRotation((r) => (r + 90) % 360);

    // Handle fullscreen toggle
    const handleFullscreenToggle = () => setIsFullscreen((f) => !f);

    // Handle download
    const handleDownload = () => {
        if (onDownload) {
            onDownload(objectKey);
            toast.success('Download started');
        }
    };

    // Handle image load to get dimensions
    const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
        const img = e.currentTarget;
        setImageDimensions({ width: img.naturalWidth, height: img.naturalHeight });
        setImageLoaded(true);
    };

    // Content type from metadata
    const contentType = metadata?.systemMetadata?.contentType;
    const fileSize = metadata?.systemMetadata?.contentLength ?? 0;

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className={isFullscreen ? 'max-h-[95vh] sm:max-w-[95vw]' : 'max-h-[90vh] sm:max-w-[800px]'} data-testid='image-preview-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Image className='size-5 text-primary' />
                        Image Preview
                    </DialogTitle>
                    <DialogDescription className='truncate'>{displayName}</DialogDescription>
                </DialogHeader>

                {/* Loading state */}
                {status === 'loading' && (
                    <div className='flex flex-col items-center justify-center py-16'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Loading image...</p>
                    </div>
                )}

                {/* Error state */}
                {status === 'error' && (
                    <div className='space-y-4 py-4'>
                        <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                            <AlertTriangle className='size-5 shrink-0 text-destructive' />
                            <div>
                                <p className='text-sm font-medium text-destructive'>Failed to load image</p>
                                <p className='mt-1 text-xs text-destructive/80'>{errorMessage}</p>
                            </div>
                        </div>
                        <div className='flex justify-end'>
                            <Button variant='outline' onClick={fetchImageData}>
                                Try again
                            </Button>
                        </div>
                    </div>
                )}

                {/* Image content */}
                {status === 'idle' && imageUrl && (
                    <div className='space-y-4'>
                        {/* Toolbar */}
                        <div className='flex items-center justify-between rounded-md border bg-muted/30 px-3 py-2'>
                            <div className='flex items-center gap-1'>
                                <Button variant='ghost' size='sm' onClick={handleZoomOut} title='Zoom out' disabled={zoom <= 0.25}>
                                    <ZoomOut className='size-4' />
                                </Button>
                                <span className='min-w-[4rem] text-center text-xs text-muted-foreground'>{Math.round(zoom * 100)}%</span>
                                <Button variant='ghost' size='sm' onClick={handleZoomIn} title='Zoom in' disabled={zoom >= 3}>
                                    <ZoomIn className='size-4' />
                                </Button>
                                <Button variant='ghost' size='sm' onClick={handleResetZoom} title='Reset zoom' disabled={zoom === 1}>
                                    Reset
                                </Button>
                                <Separator orientation='vertical' className='mx-1 h-6' />
                                <Button variant='ghost' size='sm' onClick={handleRotate} title='Rotate 90 degrees'>
                                    <RotateCw className='size-4' />
                                </Button>
                                <Separator orientation='vertical' className='mx-1 h-6' />
                                <Button variant='ghost' size='sm' onClick={handleFullscreenToggle} title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
                                    {isFullscreen ? <Minimize2 className='size-4' /> : <Maximize2 className='size-4' />}
                                </Button>
                            </div>
                            {onDownload && (
                                <Button variant='ghost' size='sm' onClick={handleDownload} title='Download'>
                                    <Download className='mr-1 size-4' />
                                    Download
                                </Button>
                            )}
                        </div>

                        {/* Image container */}
                        <div
                            className='relative overflow-auto rounded-md border bg-[repeating-conic-gradient(#e5e5e5_0_25%,transparent_0_50%)] bg-[length:20px_20px] dark:bg-[repeating-conic-gradient(#333_0_25%,transparent_0_50%)]'
                            style={{ maxHeight: isFullscreen ? '70vh' : '400px' }}
                        >
                            <div className='flex min-h-[200px] items-center justify-center p-4'>
                                {!imageLoaded && (
                                    <div className='absolute inset-0 flex items-center justify-center bg-background/50'>
                                        <Loader2 className='size-6 animate-spin text-primary' />
                                    </div>
                                )}
                                <img
                                    src={imageUrl}
                                    alt={displayName}
                                    className='max-w-full object-contain transition-transform duration-200'
                                    style={{
                                        transform: `scale(${zoom}) rotate(${rotation}deg)`,
                                        opacity: imageLoaded ? 1 : 0,
                                    }}
                                    onLoad={handleImageLoad}
                                    onError={() => {
                                        setStatus('error');
                                        setErrorMessage('Failed to load image. The file may be corrupted or in an unsupported format.');
                                    }}
                                />
                            </div>
                        </div>

                        {/* Image info */}
                        <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
                            {imageDimensions && (
                                <Badge variant='secondary'>
                                    {imageDimensions.width} x {imageDimensions.height} px
                                </Badge>
                            )}
                            {fileSize > 0 && <Badge variant='secondary'>{formatSize(fileSize)}</Badge>}
                            {contentType && <Badge variant='outline'>{contentType}</Badge>}
                        </div>
                    </div>
                )}

                <DialogFooter>
                    <Button onClick={handleClose} data-testid='close-preview-btn'>
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
