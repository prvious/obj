import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { FileText, Loader2, AlertTriangle, ZoomIn, ZoomOut, Download, ChevronLeft, ChevronRight, Maximize2, Minimize2, Grid } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';

import type { GetPresignedUrlInput, GetPresignedUrlResponse, GetObjectMetadataInput, GetObjectMetadataResponse } from '@/types/object';

// Set up the worker for react-pdf
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface PdfPreviewDialogProps {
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

/** Check if a file extension suggests a PDF file */
export function hasPdfExtension(filename: string): boolean {
    const ext = filename.toLowerCase().split('.').pop();
    return ext === 'pdf';
}

/** Format bytes to human-readable string */
function formatSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** Zoom level options */
const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const DEFAULT_ZOOM = 1;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;

export function PdfPreviewDialog({ isOpen, onClose, bucketName, connectionId, objectKey, displayName, onDownload }: PdfPreviewDialogProps) {
    const [status, setStatus] = useState<DialogStatus>('loading');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [pdfUrl, setPdfUrl] = useState<string | null>(null);
    const [metadata, setMetadata] = useState<GetObjectMetadataResponse | null>(null);

    // PDF state
    const [numPages, setNumPages] = useState<number>(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [zoom, setZoom] = useState(DEFAULT_ZOOM);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [pdfLoading, setPdfLoading] = useState(true);
    const [showThumbnails, setShowThumbnails] = useState(false);

    // Refs
    const pageInputRef = useRef<HTMLInputElement>(null);
    const mainContainerRef = useRef<HTMLDivElement>(null);

    // Fetch presigned URL and metadata
    const fetchPdfData = useCallback(async () => {
        setStatus('loading');
        setErrorMessage(null);
        setPdfLoading(true);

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

            setPdfUrl(urlResponse.url);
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
            fetchPdfData();
        }
    }, [isOpen, objectKey, fetchPdfData]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            setStatus('loading');
            setErrorMessage(null);
            setPdfUrl(null);
            setMetadata(null);
            setNumPages(0);
            setCurrentPage(1);
            setZoom(DEFAULT_ZOOM);
            setIsFullscreen(false);
            setPdfLoading(true);
            setShowThumbnails(false);
        }
    }, [isOpen]);

    // Handle close
    const handleClose = useCallback(() => {
        onClose();
    }, [onClose]);

    // Handle PDF load success
    const onDocumentLoadSuccess = useCallback(({ numPages }: { numPages: number }) => {
        setNumPages(numPages);
        setPdfLoading(false);
    }, []);

    // Handle PDF load error
    const onDocumentLoadError = useCallback((error: Error) => {
        setErrorMessage(`Failed to load PDF: ${error.message}`);
        setStatus('error');
        setPdfLoading(false);
    }, []);

    // Page navigation
    const goToPage = useCallback(
        (page: number) => {
            const validPage = Math.max(1, Math.min(page, numPages));
            setCurrentPage(validPage);
        },
        [numPages],
    );

    const goToPreviousPage = useCallback(() => {
        goToPage(currentPage - 1);
    }, [currentPage, goToPage]);

    const goToNextPage = useCallback(() => {
        goToPage(currentPage + 1);
    }, [currentPage, goToPage]);

    // Handle page input
    const handlePageInputChange = useCallback(
        (e: React.KeyboardEvent<HTMLInputElement>) => {
            if (e.key === 'Enter') {
                const value = parseInt((e.target as HTMLInputElement).value, 10);
                if (!isNaN(value)) {
                    goToPage(value);
                }
            }
        },
        [goToPage],
    );

    const handlePageInputBlur = useCallback(
        (e: React.FocusEvent<HTMLInputElement>) => {
            const value = parseInt(e.target.value, 10);
            if (!isNaN(value)) {
                goToPage(value);
            }
        },
        [goToPage],
    );

    // Zoom controls
    const handleZoomIn = useCallback(() => {
        setZoom((z) => {
            // Find next zoom level
            const nextLevel = ZOOM_LEVELS.find((level) => level > z);
            return nextLevel ?? Math.min(z + 0.25, MAX_ZOOM);
        });
    }, []);

    const handleZoomOut = useCallback(() => {
        setZoom((z) => {
            // Find previous zoom level
            const prevLevel = [...ZOOM_LEVELS].reverse().find((level) => level < z);
            return prevLevel ?? Math.max(z - 0.25, MIN_ZOOM);
        });
    }, []);

    const handleResetZoom = useCallback(() => {
        setZoom(DEFAULT_ZOOM);
    }, []);

    // Handle fullscreen toggle
    const handleFullscreenToggle = useCallback(() => {
        setIsFullscreen((f) => !f);
    }, []);

    // Handle thumbnail toggle
    const handleThumbnailToggle = useCallback(() => {
        setShowThumbnails((t) => !t);
    }, []);

    // Handle thumbnail click
    const handleThumbnailClick = useCallback((page: number) => {
        setCurrentPage(page);
    }, []);

    // Handle download
    const handleDownload = useCallback(() => {
        if (onDownload) {
            onDownload(objectKey);
            toast.success('Download started');
        }
    }, [onDownload, objectKey]);

    // Keyboard navigation
    useEffect(() => {
        if (!isOpen || status !== 'idle') return;

        const handleKeyDown = (e: KeyboardEvent) => {
            // Don't handle if focused on input
            if (document.activeElement?.tagName === 'INPUT') return;

            switch (e.key) {
                case 'ArrowLeft':
                    e.preventDefault();
                    goToPreviousPage();
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    goToNextPage();
                    break;
                case 'Home':
                    e.preventDefault();
                    goToPage(1);
                    break;
                case 'End':
                    e.preventDefault();
                    goToPage(numPages);
                    break;
                case '+':
                case '=':
                    e.preventDefault();
                    handleZoomIn();
                    break;
                case '-':
                    e.preventDefault();
                    handleZoomOut();
                    break;
                case '0':
                    e.preventDefault();
                    handleResetZoom();
                    break;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, status, goToPreviousPage, goToNextPage, goToPage, numPages, handleZoomIn, handleZoomOut, handleResetZoom]);

    // Content type from metadata
    const fileSize = metadata?.systemMetadata?.contentLength ?? 0;

    // Generate thumbnail pages array
    const thumbnailPages = useMemo(() => {
        return Array.from({ length: numPages }, (_, i) => i + 1);
    }, [numPages]);

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className={`flex max-h-[95vh] flex-col ${isFullscreen ? 'sm:max-w-[95vw]' : 'sm:max-w-[900px]'}`} data-testid='pdf-preview-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <FileText className='size-5 text-primary' />
                        PDF Preview
                    </DialogTitle>
                    <DialogDescription className='truncate'>{displayName}</DialogDescription>
                </DialogHeader>

                {/* Loading state */}
                {status === 'loading' && (
                    <div className='flex flex-col items-center justify-center py-16'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Loading PDF...</p>
                    </div>
                )}

                {/* Error state */}
                {status === 'error' && (
                    <div className='space-y-4 py-4'>
                        <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                            <AlertTriangle className='size-5 shrink-0 text-destructive' />
                            <div>
                                <p className='text-sm font-medium text-destructive'>Failed to load PDF</p>
                                <p className='mt-1 text-xs text-destructive/80'>{errorMessage}</p>
                            </div>
                        </div>
                        <div className='flex justify-end'>
                            <Button variant='outline' onClick={fetchPdfData}>
                                Try again
                            </Button>
                        </div>
                    </div>
                )}

                {/* PDF content */}
                {status === 'idle' && pdfUrl && (
                    <div className='flex min-h-0 flex-1 flex-col space-y-3'>
                        {/* Toolbar */}
                        <div className='flex items-center justify-between rounded-md border bg-muted/30 px-3 py-2'>
                            <div className='flex items-center gap-1'>
                                {/* Page navigation */}
                                <Button
                                    variant='ghost'
                                    size='sm'
                                    onClick={goToPreviousPage}
                                    disabled={currentPage <= 1}
                                    title='Previous page (Left arrow)'
                                    data-testid='prev-page-btn'
                                >
                                    <ChevronLeft className='size-4' />
                                </Button>
                                <div className='flex items-center gap-1.5 px-1'>
                                    <Input
                                        ref={pageInputRef}
                                        type='number'
                                        min={1}
                                        max={numPages}
                                        value={currentPage}
                                        onChange={(e) => setCurrentPage(parseInt(e.target.value, 10) || 1)}
                                        onKeyDown={handlePageInputChange}
                                        onBlur={handlePageInputBlur}
                                        className='h-7 w-14 text-center text-sm'
                                        data-testid='page-input'
                                    />
                                    <span className='text-sm text-muted-foreground'>of {numPages}</span>
                                </div>
                                <Button
                                    variant='ghost'
                                    size='sm'
                                    onClick={goToNextPage}
                                    disabled={currentPage >= numPages}
                                    title='Next page (Right arrow)'
                                    data-testid='next-page-btn'
                                >
                                    <ChevronRight className='size-4' />
                                </Button>

                                <Separator orientation='vertical' className='mx-1 h-6' />

                                {/* Zoom controls */}
                                <Button
                                    variant='ghost'
                                    size='sm'
                                    onClick={handleZoomOut}
                                    title='Zoom out (-)'
                                    disabled={zoom <= MIN_ZOOM}
                                    data-testid='zoom-out-btn'
                                >
                                    <ZoomOut className='size-4' />
                                </Button>
                                <span className='min-w-[4rem] text-center text-xs text-muted-foreground'>{Math.round(zoom * 100)}%</span>
                                <Button
                                    variant='ghost'
                                    size='sm'
                                    onClick={handleZoomIn}
                                    title='Zoom in (+)'
                                    disabled={zoom >= MAX_ZOOM}
                                    data-testid='zoom-in-btn'
                                >
                                    <ZoomIn className='size-4' />
                                </Button>
                                <Button
                                    variant='ghost'
                                    size='sm'
                                    onClick={handleResetZoom}
                                    title='Reset zoom (0)'
                                    disabled={zoom === DEFAULT_ZOOM}
                                    data-testid='reset-zoom-btn'
                                >
                                    Reset
                                </Button>

                                <Separator orientation='vertical' className='mx-1 h-6' />

                                {/* View controls */}
                                <Button
                                    variant='ghost'
                                    size='sm'
                                    onClick={handleThumbnailToggle}
                                    title='Toggle thumbnails'
                                    className={showThumbnails ? 'bg-accent' : ''}
                                    data-testid='thumbnail-toggle-btn'
                                >
                                    <Grid className='size-4' />
                                </Button>
                                <Button
                                    variant='ghost'
                                    size='sm'
                                    onClick={handleFullscreenToggle}
                                    title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                                    data-testid='fullscreen-btn'
                                >
                                    {isFullscreen ? <Minimize2 className='size-4' /> : <Maximize2 className='size-4' />}
                                </Button>
                            </div>
                            {onDownload && (
                                <Button variant='ghost' size='sm' onClick={handleDownload} title='Download' data-testid='download-btn'>
                                    <Download className='mr-1 size-4' />
                                    Download
                                </Button>
                            )}
                        </div>

                        {/* PDF viewer container */}
                        <div className='flex min-h-0 flex-1 gap-3'>
                            {/* Thumbnails sidebar */}
                            {showThumbnails && (
                                <ScrollArea className='w-32 shrink-0 rounded-md border bg-muted/20'>
                                    <div className='flex flex-col gap-2 p-2'>
                                        {pdfUrl &&
                                            thumbnailPages.map((pageNum) => (
                                                <button
                                                    key={pageNum}
                                                    onClick={() => handleThumbnailClick(pageNum)}
                                                    className={`relative cursor-pointer rounded border transition-all ${
                                                        pageNum === currentPage
                                                            ? 'border-primary ring-2 ring-primary/20'
                                                            : 'border-border hover:border-primary/50'
                                                    }`}
                                                    data-testid={`thumbnail-${pageNum}`}
                                                >
                                                    <Document file={pdfUrl} loading={null}>
                                                        <Page pageNumber={pageNum} width={100} renderTextLayer={false} renderAnnotationLayer={false} />
                                                    </Document>
                                                    <span className='absolute right-1 bottom-1 rounded bg-background/80 px-1 text-xs'>{pageNum}</span>
                                                </button>
                                            ))}
                                    </div>
                                </ScrollArea>
                            )}

                            {/* Main PDF viewer */}
                            <div
                                ref={mainContainerRef}
                                className='flex min-h-0 flex-1 items-start justify-center overflow-auto rounded-md border bg-muted/30 p-4'
                                style={{ maxHeight: isFullscreen ? '70vh' : '55vh' }}
                            >
                                {pdfLoading && (
                                    <div className='flex items-center justify-center py-16'>
                                        <Loader2 className='size-6 animate-spin text-primary' />
                                    </div>
                                )}
                                <Document
                                    file={pdfUrl}
                                    onLoadSuccess={onDocumentLoadSuccess}
                                    onLoadError={onDocumentLoadError}
                                    loading={null}
                                    className='flex justify-center'
                                >
                                    <Page
                                        pageNumber={currentPage}
                                        scale={zoom}
                                        renderTextLayer={true}
                                        renderAnnotationLayer={true}
                                        className='shadow-lg'
                                        loading={
                                            <div className='flex items-center justify-center p-8'>
                                                <Loader2 className='size-6 animate-spin text-primary' />
                                            </div>
                                        }
                                    />
                                </Document>
                            </div>
                        </div>

                        {/* PDF info */}
                        <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
                            <Badge variant='secondary'>{numPages} pages</Badge>
                            {fileSize > 0 && <Badge variant='secondary'>{formatSize(fileSize)}</Badge>}
                            <Badge variant='outline'>application/pdf</Badge>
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
