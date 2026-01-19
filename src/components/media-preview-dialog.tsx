import { useState, useCallback, useEffect, useRef } from 'react';
import { Video, Music, Loader2, AlertTriangle, Download, Play, Pause, Volume2, VolumeX, Maximize2, Minimize2 } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';

import type { GetPresignedUrlInput, GetPresignedUrlResponse, GetObjectMetadataInput, GetObjectMetadataResponse } from '@/types/object';

interface MediaPreviewDialogProps {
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
    /** Media type - video or audio */
    mediaType: 'video' | 'audio';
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

/** Format seconds to mm:ss or hh:mm:ss */
function formatDuration(seconds: number): string {
    if (!isFinite(seconds) || isNaN(seconds)) return '0:00';
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    if (hrs > 0) {
        return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function MediaPreviewDialog({ isOpen, onClose, bucketName, connectionId, objectKey, displayName, onDownload, mediaType }: MediaPreviewDialogProps) {
    const [status, setStatus] = useState<DialogStatus>('loading');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [mediaUrl, setMediaUrl] = useState<string | null>(null);
    const [metadata, setMetadata] = useState<GetObjectMetadataResponse | null>(null);

    // Media state
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [volume, setVolume] = useState(1);
    const [isMuted, setIsMuted] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [mediaLoaded, setMediaLoaded] = useState(false);

    // Refs
    const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // Fetch presigned URL and metadata
    const fetchMediaData = useCallback(async () => {
        setStatus('loading');
        setErrorMessage(null);
        setMediaLoaded(false);

        try {
            const [urlResponse, metadataResponse] = await Promise.all([
                invoke<GetPresignedUrlResponse>('get_presigned_url', {
                    input: {
                        bucketName,
                        connectionId,
                        objectKey,
                        expiresIn: 3600,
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

            setMediaUrl(urlResponse.url);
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
            fetchMediaData();
        }
    }, [isOpen, objectKey, fetchMediaData]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            setStatus('loading');
            setErrorMessage(null);
            setMediaUrl(null);
            setMetadata(null);
            setIsPlaying(false);
            setCurrentTime(0);
            setDuration(0);
            setMediaLoaded(false);
            setIsFullscreen(false);
        }
    }, [isOpen]);

    // Handle close
    const handleClose = useCallback(() => {
        // Pause media before closing
        if (mediaRef.current) {
            mediaRef.current.pause();
        }
        onClose();
    }, [onClose]);

    // Play/Pause toggle
    const handlePlayPause = useCallback(() => {
        if (!mediaRef.current) return;

        if (isPlaying) {
            mediaRef.current.pause();
        } else {
            mediaRef.current.play();
        }
    }, [isPlaying]);

    // Handle time update
    const handleTimeUpdate = useCallback(() => {
        if (mediaRef.current) {
            setCurrentTime(mediaRef.current.currentTime);
        }
    }, []);

    // Handle loaded metadata
    const handleLoadedMetadata = useCallback(() => {
        if (mediaRef.current) {
            setDuration(mediaRef.current.duration);
            setMediaLoaded(true);
        }
    }, []);

    // Handle seek
    const handleSeek = useCallback((value: number | readonly number[]) => {
        if (!mediaRef.current) return;
        const seekTime = Array.isArray(value) ? value[0] : value;
        if (typeof seekTime === 'number') {
            mediaRef.current.currentTime = seekTime;
            setCurrentTime(seekTime);
        }
    }, []);

    // Handle volume change
    const handleVolumeChange = useCallback((value: number | readonly number[]) => {
        if (!mediaRef.current) return;
        const newVolume = Array.isArray(value) ? value[0] : value;
        if (typeof newVolume === 'number') {
            mediaRef.current.volume = newVolume;
            setVolume(newVolume);
            setIsMuted(newVolume === 0);
        }
    }, []);

    // Handle mute toggle
    const handleMuteToggle = useCallback(() => {
        if (mediaRef.current) {
            const newMuted = !isMuted;
            mediaRef.current.muted = newMuted;
            setIsMuted(newMuted);
        }
    }, [isMuted]);

    // Handle fullscreen toggle (video only)
    const handleFullscreenToggle = useCallback(() => {
        if (!containerRef.current) return;

        if (!document.fullscreenElement) {
            containerRef.current.requestFullscreen();
            setIsFullscreen(true);
        } else {
            document.exitFullscreen();
            setIsFullscreen(false);
        }
    }, []);

    // Listen for fullscreen changes
    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };

        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    // Handle download
    const handleDownload = () => {
        if (onDownload) {
            onDownload(objectKey);
            toast.success('Download started');
        }
    };

    // Handle media error
    const handleMediaError = useCallback(() => {
        setStatus('error');
        setErrorMessage('Failed to load media. The file may be corrupted or in an unsupported format.');
    }, []);

    // Content type from metadata
    const contentType = metadata?.systemMetadata?.contentType;
    const fileSize = metadata?.systemMetadata?.contentLength ?? 0;

    const isVideo = mediaType === 'video';
    const Icon = isVideo ? Video : Music;
    const title = isVideo ? 'Video Player' : 'Audio Player';

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className={isVideo ? 'max-h-[90vh] sm:max-w-[900px]' : 'max-h-[90vh] sm:max-w-[600px]'} data-testid='media-preview-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Icon className='size-5 text-primary' />
                        {title}
                    </DialogTitle>
                    <DialogDescription className='truncate'>{displayName}</DialogDescription>
                </DialogHeader>

                {/* Loading state */}
                {status === 'loading' && (
                    <div className='flex flex-col items-center justify-center py-16'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Loading media...</p>
                    </div>
                )}

                {/* Error state */}
                {status === 'error' && (
                    <div className='space-y-4 py-4'>
                        <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                            <AlertTriangle className='size-5 shrink-0 text-destructive' />
                            <div>
                                <p className='text-sm font-medium text-destructive'>Failed to load media</p>
                                <p className='mt-1 text-xs text-destructive/80'>{errorMessage}</p>
                            </div>
                        </div>
                        <div className='flex justify-end'>
                            <Button variant='outline' onClick={fetchMediaData}>
                                Try again
                            </Button>
                        </div>
                    </div>
                )}

                {/* Media content */}
                {status === 'idle' && mediaUrl && (
                    <div className='space-y-4'>
                        {/* Media container */}
                        <div ref={containerRef} className='relative rounded-md border bg-black/90'>
                            {!mediaLoaded && (
                                <div className='absolute inset-0 flex items-center justify-center'>
                                    <Loader2 className='size-6 animate-spin text-white' />
                                </div>
                            )}

                            {isVideo ? (
                                <video
                                    ref={mediaRef as React.RefObject<HTMLVideoElement>}
                                    src={mediaUrl}
                                    className='mx-auto max-h-[400px] w-full object-contain'
                                    onTimeUpdate={handleTimeUpdate}
                                    onLoadedMetadata={handleLoadedMetadata}
                                    onPlay={() => setIsPlaying(true)}
                                    onPause={() => setIsPlaying(false)}
                                    onEnded={() => setIsPlaying(false)}
                                    onError={handleMediaError}
                                    preload='metadata'
                                    data-testid='video-player'
                                />
                            ) : (
                                <div className='flex flex-col items-center justify-center px-8 py-12'>
                                    <div className='flex size-24 items-center justify-center rounded-full bg-primary/10'>
                                        <Music className='size-12 text-primary' />
                                    </div>
                                    <audio
                                        ref={mediaRef as React.RefObject<HTMLAudioElement>}
                                        src={mediaUrl}
                                        onTimeUpdate={handleTimeUpdate}
                                        onLoadedMetadata={handleLoadedMetadata}
                                        onPlay={() => setIsPlaying(true)}
                                        onPause={() => setIsPlaying(false)}
                                        onEnded={() => setIsPlaying(false)}
                                        onError={handleMediaError}
                                        preload='metadata'
                                        data-testid='audio-player'
                                    />
                                </div>
                            )}
                        </div>

                        {/* Controls */}
                        <div className='space-y-3 rounded-md border bg-muted/30 p-3'>
                            {/* Progress bar */}
                            <div className='flex items-center gap-3'>
                                <span className='min-w-[4rem] text-xs text-muted-foreground'>{formatDuration(currentTime)}</span>
                                <Slider
                                    value={[currentTime]}
                                    max={duration || 100}
                                    step={0.1}
                                    onValueChange={handleSeek}
                                    className='flex-1'
                                    disabled={!mediaLoaded}
                                    data-testid='progress-slider'
                                />
                                <span className='min-w-[4rem] text-right text-xs text-muted-foreground'>{formatDuration(duration)}</span>
                            </div>

                            {/* Control buttons */}
                            <div className='flex items-center justify-between'>
                                <div className='flex items-center gap-2'>
                                    {/* Play/Pause */}
                                    <Button variant='ghost' size='sm' onClick={handlePlayPause} disabled={!mediaLoaded} data-testid='play-pause-btn'>
                                        {isPlaying ? <Pause className='size-5' /> : <Play className='size-5' />}
                                    </Button>

                                    {/* Volume */}
                                    <Button variant='ghost' size='sm' onClick={handleMuteToggle} disabled={!mediaLoaded} data-testid='mute-btn'>
                                        {isMuted || volume === 0 ? <VolumeX className='size-4' /> : <Volume2 className='size-4' />}
                                    </Button>
                                    <Slider
                                        value={[isMuted ? 0 : volume]}
                                        max={1}
                                        step={0.01}
                                        onValueChange={handleVolumeChange}
                                        className='w-24'
                                        disabled={!mediaLoaded}
                                        data-testid='volume-slider'
                                    />
                                </div>

                                <div className='flex items-center gap-2'>
                                    {/* Fullscreen (video only) */}
                                    {isVideo && (
                                        <Button variant='ghost' size='sm' onClick={handleFullscreenToggle} disabled={!mediaLoaded} data-testid='fullscreen-btn'>
                                            {isFullscreen ? <Minimize2 className='size-4' /> : <Maximize2 className='size-4' />}
                                        </Button>
                                    )}

                                    {/* Download */}
                                    {onDownload && (
                                        <Button variant='ghost' size='sm' onClick={handleDownload} data-testid='download-btn'>
                                            <Download className='mr-1 size-4' />
                                            Download
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Media info */}
                        <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
                            {duration > 0 && <Badge variant='secondary'>{formatDuration(duration)}</Badge>}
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
