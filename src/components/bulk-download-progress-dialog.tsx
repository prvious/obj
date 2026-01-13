import { useState, useEffect, useCallback } from 'react';
import { X, Download, CheckCircle2, XCircle, FolderOpen, AlertTriangle } from 'lucide-react';
import { revealItemInDir } from '@tauri-apps/plugin-opener';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress, ProgressTrack, ProgressIndicator } from '@/components/ui/progress';

import type { BulkDownloadProgress } from '@/types/download';
import { cancelBulkDownload, onBulkDownloadProgress, formatFileSize } from '@/types/download';

interface BulkDownloadProgressDialogProps {
    isOpen: boolean;
    onClose: () => void;
    bulkDownloadId: string | null;
}

export function BulkDownloadProgressDialog({ isOpen, onClose, bulkDownloadId }: BulkDownloadProgressDialogProps) {
    const [progress, setProgress] = useState<BulkDownloadProgress | null>(null);
    const [isCancelling, setIsCancelling] = useState(false);

    // Subscribe to bulk download progress events
    useEffect(() => {
        if (!isOpen || !bulkDownloadId) return;

        let unlisten: (() => void) | null = null;

        const setup = async () => {
            unlisten = await onBulkDownloadProgress((progressUpdate) => {
                if (progressUpdate.bulkDownloadId === bulkDownloadId) {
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
    }, [isOpen, bulkDownloadId]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            setProgress(null);
            setIsCancelling(false);
        }
    }, [isOpen]);

    const handleCancel = useCallback(async () => {
        if (!bulkDownloadId || isCancelling) return;

        setIsCancelling(true);
        try {
            await cancelBulkDownload(bulkDownloadId);
        } catch (error) {
            console.error('Failed to cancel bulk download:', error);
        } finally {
            setIsCancelling(false);
        }
    }, [bulkDownloadId, isCancelling]);

    const handleOpenFolder = useCallback(async () => {
        if (!progress?.savedPath) return;

        try {
            // Reveal the folder in the file explorer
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
    const isCompletedWithErrors = progress?.status === 'completed_with_errors';
    const isCancelled = progress?.status === 'cancelled';
    const isError = progress?.status === 'error';
    const isDone = isCompleted || isCompletedWithErrors || isCancelled || isError;

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='sm:max-w-lg' data-testid='bulk-download-progress-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        {isDownloading && (
                            <>
                                <Download className='size-5 animate-pulse text-primary' />
                                Downloading {progress?.totalFiles ?? 0} Files
                            </>
                        )}
                        {isCompleted && (
                            <>
                                <CheckCircle2 className='size-5 text-green-500' />
                                Download Complete
                            </>
                        )}
                        {isCompletedWithErrors && (
                            <>
                                <AlertTriangle className='size-5 text-yellow-500' />
                                Download Completed with Errors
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
                        <DialogDescription data-testid='bulk-download-description'>
                            {progress.currentIndex} of {progress.totalFiles} files
                        </DialogDescription>
                    )}
                </DialogHeader>

                <div className='space-y-4'>
                    {/* Overall progress bar */}
                    <div className='space-y-2' data-testid='bulk-download-overall-progress'>
                        <div className='flex justify-between text-sm'>
                            <span className='font-medium'>Overall Progress</span>
                            <span className='text-muted-foreground'>{progress ? `${progress.overallPercentage.toFixed(1)}%` : '0%'}</span>
                        </div>
                        <Progress value={progress?.overallPercentage ?? 0}>
                            <ProgressTrack>
                                <ProgressIndicator />
                            </ProgressTrack>
                        </Progress>
                    </div>

                    {/* Current file progress */}
                    {progress && isDownloading && (
                        <div className='space-y-2' data-testid='bulk-download-current-file'>
                            <div className='flex justify-between text-sm'>
                                <span className='truncate font-medium' title={progress.currentFileName}>
                                    {progress.currentFileName || 'Preparing...'}
                                </span>
                                <span className='text-muted-foreground'>{progress.currentPercentage.toFixed(1)}%</span>
                            </div>
                            <Progress value={progress.currentPercentage}>
                                <ProgressTrack>
                                    <ProgressIndicator />
                                </ProgressTrack>
                            </Progress>
                        </div>
                    )}

                    {/* Stats */}
                    {progress && (
                        <div className='grid grid-cols-2 gap-4 text-sm' data-testid='bulk-download-stats'>
                            <div>
                                <span className='text-muted-foreground'>Downloaded:</span>
                                <span className='ml-2 font-medium' data-testid='bulk-downloaded-bytes'>
                                    {formatFileSize(progress.totalDownloadedBytes)} / {formatFileSize(progress.totalBytes)}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>Speed:</span>
                                <span className='ml-2 font-medium' data-testid='bulk-download-speed'>
                                    {progress.speed}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>ETA:</span>
                                <span className='ml-2 font-medium' data-testid='bulk-download-eta'>
                                    {progress.eta}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>Status:</span>
                                <span
                                    className={`ml-2 font-medium capitalize ${
                                        isCompleted
                                            ? 'text-green-500'
                                            : isError
                                              ? 'text-destructive'
                                              : isCancelled || isCompletedWithErrors
                                                ? 'text-yellow-500'
                                                : 'text-primary'
                                    }`}
                                    data-testid='bulk-download-status'
                                >
                                    {progress.status.replace('_', ' ')}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Completion message */}
                    {isCompleted && progress?.savedPath && (
                        <div className='rounded-md bg-green-50 p-3 text-sm dark:bg-green-950' data-testid='bulk-download-complete-message'>
                            <p className='font-medium text-green-700 dark:text-green-300'>All {progress.totalFiles} files downloaded successfully!</p>
                            <p className='mt-1 truncate text-green-600 dark:text-green-400' title={progress.savedPath}>
                                {progress.savedPath}
                            </p>
                        </div>
                    )}

                    {/* Completed with errors message */}
                    {isCompletedWithErrors && progress && (
                        <div className='rounded-md bg-yellow-50 p-3 text-sm dark:bg-yellow-950' data-testid='bulk-download-partial-message'>
                            <p className='font-medium text-yellow-700 dark:text-yellow-300'>
                                Download completed with {progress.failedFiles.length} failed file(s)
                                {progress.skippedFiles.length > 0 && ` and ${progress.skippedFiles.length} skipped file(s)`}
                            </p>
                            {progress.failedFiles.length > 0 && (
                                <details className='mt-2'>
                                    <summary className='cursor-pointer text-yellow-600 dark:text-yellow-400'>Show failed files</summary>
                                    <ul className='mt-1 list-inside list-disc text-yellow-600 dark:text-yellow-400'>
                                        {progress.failedFiles.slice(0, 5).map((file) => (
                                            <li key={file} className='truncate' title={file}>
                                                {file.split('/').pop()}
                                            </li>
                                        ))}
                                        {progress.failedFiles.length > 5 && <li>...and {progress.failedFiles.length - 5} more</li>}
                                    </ul>
                                </details>
                            )}
                        </div>
                    )}

                    {/* Error message */}
                    {isError && progress?.errorMessage && (
                        <div className='rounded-md bg-destructive/10 p-3 text-sm' data-testid='bulk-download-error-message'>
                            <p className='font-medium text-destructive'>Error</p>
                            <p className='mt-1 text-destructive/80'>{progress.errorMessage}</p>
                        </div>
                    )}

                    {/* Cancellation message */}
                    {isCancelled && (
                        <div className='rounded-md bg-yellow-50 p-3 text-sm dark:bg-yellow-950' data-testid='bulk-download-cancelled-message'>
                            <p className='font-medium text-yellow-700 dark:text-yellow-300'>Download was cancelled</p>
                            <p className='mt-1 text-yellow-600 dark:text-yellow-400'>
                                {progress?.currentIndex && progress.currentIndex > 1
                                    ? `${progress.currentIndex - 1} file(s) were downloaded before cancellation.`
                                    : 'No files were downloaded.'}
                            </p>
                        </div>
                    )}

                    {/* Skipped files info */}
                    {isDone && progress && progress.skippedFiles.length > 0 && !isCompletedWithErrors && (
                        <div className='rounded-md bg-muted p-3 text-sm' data-testid='bulk-download-skipped-message'>
                            <p className='font-medium'>{progress.skippedFiles.length} file(s) were skipped</p>
                            <p className='mt-1 text-muted-foreground'>Files already existed in the destination.</p>
                        </div>
                    )}

                    {/* Actions */}
                    <div className='flex justify-end gap-2'>
                        {isDownloading && (
                            <Button variant='destructive' size='sm' onClick={handleCancel} disabled={isCancelling} data-testid='cancel-bulk-download-btn'>
                                <X className='mr-1 size-4' />
                                {isCancelling ? 'Cancelling...' : 'Cancel'}
                            </Button>
                        )}
                        {(isCompleted || isCompletedWithErrors) && (
                            <Button variant='outline' size='sm' onClick={handleOpenFolder} data-testid='open-folder-btn'>
                                <FolderOpen className='mr-1 size-4' />
                                Open Folder
                            </Button>
                        )}
                        {isDone && (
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
