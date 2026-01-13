import { useState, useEffect, useCallback } from 'react';
import { X, Download, CheckCircle2, XCircle, FolderOpen } from 'lucide-react';
import { revealItemInDir } from '@tauri-apps/plugin-opener';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress, ProgressTrack, ProgressIndicator } from '@/components/ui/progress';

import type { DownloadProgress } from '@/types/download';
import { cancelDownload, onDownloadProgress, formatFileSize } from '@/types/download';

interface DownloadProgressDialogProps {
    isOpen: boolean;
    onClose: () => void;
    downloadId: string | null;
}

export function DownloadProgressDialog({ isOpen, onClose, downloadId }: DownloadProgressDialogProps) {
    const [progress, setProgress] = useState<DownloadProgress | null>(null);
    const [isCancelling, setIsCancelling] = useState(false);

    // Subscribe to download progress events
    useEffect(() => {
        if (!isOpen || !downloadId) return;

        let unlisten: (() => void) | null = null;

        const setup = async () => {
            unlisten = await onDownloadProgress((progressUpdate) => {
                if (progressUpdate.downloadId === downloadId) {
                    setProgress(progressUpdate);
                }
            });
        };

        setup();

        return () => {
            if (unlisten) {
                unlisten();
            }
        };
    }, [isOpen, downloadId]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            setProgress(null);
            setIsCancelling(false);
        }
    }, [isOpen]);

    const handleCancel = useCallback(async () => {
        if (!downloadId || isCancelling) return;

        setIsCancelling(true);
        try {
            await cancelDownload(downloadId);
        } catch (error) {
            console.error('Failed to cancel download:', error);
        } finally {
            setIsCancelling(false);
        }
    }, [downloadId, isCancelling]);

    const handleOpenFolder = useCallback(async () => {
        if (!progress?.savedPath) return;

        try {
            // Reveal the file in the file explorer
            await revealItemInDir(progress.savedPath);
        } catch (error) {
            console.error('Failed to open folder:', error);
        }
    }, [progress?.savedPath]);

    const handleClose = useCallback(() => {
        // Only allow closing if download is not in progress
        if (progress?.status === 'downloading') return;
        onClose();
    }, [progress?.status, onClose]);

    const isDownloading = progress?.status === 'downloading';
    const isCompleted = progress?.status === 'completed';
    const isCancelled = progress?.status === 'cancelled';
    const isError = progress?.status === 'error';

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='sm:max-w-md' data-testid='download-progress-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        {isDownloading && (
                            <>
                                <Download className='size-5 animate-pulse text-primary' />
                                Downloading
                            </>
                        )}
                        {isCompleted && (
                            <>
                                <CheckCircle2 className='size-5 text-green-500' />
                                Download Complete
                            </>
                        )}
                        {isCancelled && (
                            <>
                                <XCircle className='size-5 text-yellow-500' />
                                Download Cancelled
                            </>
                        )}
                        {isError && (
                            <>
                                <XCircle className='size-5 text-destructive' />
                                Download Failed
                            </>
                        )}
                        {!progress && (
                            <>
                                <Download className='size-5 text-primary' />
                                Starting Download...
                            </>
                        )}
                    </DialogTitle>
                    {progress && (
                        <DialogDescription className='truncate' data-testid='download-filename'>
                            {progress.fileName}
                        </DialogDescription>
                    )}
                </DialogHeader>

                <div className='space-y-4'>
                    {/* Progress bar */}
                    <div className='space-y-2' data-testid='download-progress-bar'>
                        <div className='flex justify-between text-sm'>
                            <span className='font-medium'>{progress?.fileName || 'Preparing...'}</span>
                            <span className='text-muted-foreground'>{progress ? `${progress.percentage.toFixed(1)}%` : '0%'}</span>
                        </div>
                        <Progress value={progress?.percentage ?? 0}>
                            <ProgressTrack>
                                <ProgressIndicator />
                            </ProgressTrack>
                        </Progress>
                    </div>

                    {/* Stats */}
                    {progress && (
                        <div className='grid grid-cols-2 gap-4 text-sm' data-testid='download-stats'>
                            <div>
                                <span className='text-muted-foreground'>Downloaded:</span>
                                <span className='ml-2 font-medium' data-testid='downloaded-bytes'>
                                    {formatFileSize(progress.downloadedBytes)} / {formatFileSize(progress.totalBytes)}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>Speed:</span>
                                <span className='ml-2 font-medium' data-testid='download-speed'>
                                    {progress.speed}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>ETA:</span>
                                <span className='ml-2 font-medium' data-testid='download-eta'>
                                    {progress.eta}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>Status:</span>
                                <span
                                    className={`ml-2 font-medium capitalize ${
                                        isCompleted ? 'text-green-500' : isError ? 'text-destructive' : isCancelled ? 'text-yellow-500' : 'text-primary'
                                    }`}
                                    data-testid='download-status'
                                >
                                    {progress.status}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Completion message */}
                    {isCompleted && progress?.savedPath && (
                        <div className='rounded-md bg-green-50 p-3 text-sm dark:bg-green-950' data-testid='download-complete-message'>
                            <p className='font-medium text-green-700 dark:text-green-300'>File saved successfully!</p>
                            <p className='mt-1 truncate text-green-600 dark:text-green-400' title={progress.savedPath}>
                                {progress.savedPath}
                            </p>
                        </div>
                    )}

                    {/* Error message */}
                    {isError && progress?.errorMessage && (
                        <div className='rounded-md bg-destructive/10 p-3 text-sm' data-testid='download-error-message'>
                            <p className='font-medium text-destructive'>Error</p>
                            <p className='mt-1 text-destructive/80'>{progress.errorMessage}</p>
                        </div>
                    )}

                    {/* Cancellation message */}
                    {isCancelled && (
                        <div className='rounded-md bg-yellow-50 p-3 text-sm dark:bg-yellow-950' data-testid='download-cancelled-message'>
                            <p className='font-medium text-yellow-700 dark:text-yellow-300'>Download was cancelled</p>
                            <p className='mt-1 text-yellow-600 dark:text-yellow-400'>The partial file has been removed.</p>
                        </div>
                    )}

                    {/* Actions */}
                    <div className='flex justify-end gap-2'>
                        {isDownloading && (
                            <Button variant='destructive' size='sm' onClick={handleCancel} disabled={isCancelling} data-testid='cancel-download-btn'>
                                <X className='mr-1 size-4' />
                                {isCancelling ? 'Cancelling...' : 'Cancel'}
                            </Button>
                        )}
                        {isCompleted && (
                            <Button variant='outline' size='sm' onClick={handleOpenFolder} data-testid='open-folder-btn'>
                                <FolderOpen className='mr-1 size-4' />
                                Open Folder
                            </Button>
                        )}
                        {(isCompleted || isCancelled || isError) && (
                            <Button variant='default' size='sm' onClick={onClose} data-testid='close-dialog-btn'>
                                Close
                            </Button>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
