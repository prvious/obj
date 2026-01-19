import { useState, useEffect, useCallback, useRef } from 'react';
import { X, Upload, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress, ProgressTrack, ProgressIndicator } from '@/components/ui/progress';

import type { BulkUploadProgress } from '@/types/upload';
import { cancelBulkUpload, onBulkUploadProgress, formatFileSize } from '@/types/upload';

interface BulkUploadProgressDialogProps {
    isOpen: boolean;
    onClose: () => void;
    bulkUploadId: string | null;
}

export function BulkUploadProgressDialog({ isOpen, onClose, bulkUploadId }: BulkUploadProgressDialogProps) {
    const [progress, setProgress] = useState<BulkUploadProgress | null>(null);
    const [isCancelling, setIsCancelling] = useState(false);

    // Use refs to track the latest bulkUploadId and buffered progress
    // This solves the race condition where events arrive before bulkUploadId is set
    const bulkUploadIdRef = useRef<string | null>(null);
    const bufferedProgressRef = useRef<Map<string, BulkUploadProgress>>(new Map());

    // Keep bulkUploadIdRef in sync with prop
    useEffect(() => {
        bulkUploadIdRef.current = bulkUploadId;

        // If we have buffered progress for this bulkUploadId, use it immediately
        if (bulkUploadId && bufferedProgressRef.current.has(bulkUploadId)) {
            setProgress(bufferedProgressRef.current.get(bulkUploadId)!);
            bufferedProgressRef.current.delete(bulkUploadId);
        }
    }, [bulkUploadId]);

    // Subscribe to bulk upload progress events when dialog opens
    // We subscribe even before bulkUploadId is set to capture early events
    useEffect(() => {
        if (!isOpen) return;

        let unlisten: (() => void) | null = null;
        // Capture the ref value for use in cleanup
        const buffer = bufferedProgressRef.current;

        const setup = async () => {
            unlisten = await onBulkUploadProgress((progressUpdate) => {
                const currentBulkUploadId = bulkUploadIdRef.current;

                if (currentBulkUploadId && progressUpdate.bulkUploadId === currentBulkUploadId) {
                    // We have the bulkUploadId and it matches - update progress
                    setProgress(progressUpdate);
                } else if (!currentBulkUploadId) {
                    // bulkUploadId not set yet - buffer this progress update
                    // We'll check it when bulkUploadId becomes available
                    buffer.set(progressUpdate.bulkUploadId, progressUpdate);
                }
                // If bulkUploadId is set but doesn't match, ignore this event
            });
        };

        setup();

        return () => {
            if (unlisten) {
                unlisten();
            }
            // Clear buffer when dialog closes
            buffer.clear();
        };
    }, [isOpen]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            setProgress(null);
            setIsCancelling(false);
        }
    }, [isOpen]);

    const handleCancel = useCallback(async () => {
        if (!bulkUploadId || isCancelling) return;

        setIsCancelling(true);
        try {
            await cancelBulkUpload(bulkUploadId);
        } catch (error) {
            console.error('Failed to cancel bulk upload:', error);
        } finally {
            setIsCancelling(false);
        }
    }, [bulkUploadId, isCancelling]);

    const handleClose = useCallback(() => {
        // Only allow closing if upload is not in progress
        if (progress?.status === 'uploading') return;
        onClose();
    }, [progress?.status, onClose]);

    const isUploading = progress?.status === 'uploading';
    const isCompleted = progress?.status === 'completed';
    const isCompletedWithErrors = progress?.status === 'completed_with_errors';
    const isCancelled = progress?.status === 'cancelled';
    const isError = progress?.status === 'error';
    const isDone = isCompleted || isCompletedWithErrors || isCancelled || isError;

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='sm:max-w-lg' data-testid='bulk-upload-progress-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        {isUploading && (
                            <>
                                <Upload className='size-5 animate-pulse text-primary' />
                                Uploading {progress?.totalFiles ?? 0} Files
                            </>
                        )}
                        {isCompleted && (
                            <>
                                <CheckCircle2 className='size-5 text-green-500' />
                                Upload Complete
                            </>
                        )}
                        {isCompletedWithErrors && (
                            <>
                                <AlertTriangle className='size-5 text-yellow-500' />
                                Upload Completed with Errors
                            </>
                        )}
                        {isCancelled && (
                            <>
                                <XCircle className='size-5 text-yellow-500' />
                                Upload Cancelled
                            </>
                        )}
                        {isError && (
                            <>
                                <XCircle className='size-5 text-destructive' />
                                Upload Failed
                            </>
                        )}
                        {!progress && (
                            <>
                                <Upload className='size-5 text-primary' />
                                Starting Upload...
                            </>
                        )}
                    </DialogTitle>
                    {progress && (
                        <DialogDescription data-testid='bulk-upload-description'>
                            {progress.currentIndex} of {progress.totalFiles} files
                        </DialogDescription>
                    )}
                </DialogHeader>

                <div className='space-y-4'>
                    {/* Overall progress bar */}
                    <div className='space-y-2' data-testid='bulk-upload-overall-progress'>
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
                    {progress && isUploading && (
                        <div className='space-y-2' data-testid='bulk-upload-current-file'>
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
                        <div className='grid grid-cols-2 gap-4 text-sm' data-testid='bulk-upload-stats'>
                            <div>
                                <span className='text-muted-foreground'>Uploaded:</span>
                                <span className='ml-2 font-medium' data-testid='bulk-uploaded-bytes'>
                                    {formatFileSize(progress.totalUploadedBytes)} / {formatFileSize(progress.totalBytes)}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>Speed:</span>
                                <span className='ml-2 font-medium' data-testid='bulk-upload-speed'>
                                    {progress.speed}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>ETA:</span>
                                <span className='ml-2 font-medium' data-testid='bulk-upload-eta'>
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
                                    data-testid='bulk-upload-status'
                                >
                                    {progress.status.replace('_', ' ')}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Completion message */}
                    {isCompleted && (
                        <div className='rounded-md bg-green-50 p-3 text-sm dark:bg-green-950' data-testid='bulk-upload-complete-message'>
                            <p className='font-medium text-green-700 dark:text-green-300'>All {progress?.totalFiles} files uploaded successfully!</p>
                        </div>
                    )}

                    {/* Completed with errors message */}
                    {isCompletedWithErrors && progress && (
                        <div className='rounded-md bg-yellow-50 p-3 text-sm dark:bg-yellow-950' data-testid='bulk-upload-partial-message'>
                            <p className='font-medium text-yellow-700 dark:text-yellow-300'>
                                Upload completed with {progress.failedFiles.length} failed file(s)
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
                        <div className='rounded-md bg-destructive/10 p-3 text-sm' data-testid='bulk-upload-error-message'>
                            <p className='font-medium text-destructive'>Error</p>
                            <p className='mt-1 text-destructive/80'>{progress.errorMessage}</p>
                        </div>
                    )}

                    {/* Cancellation message */}
                    {isCancelled && (
                        <div className='rounded-md bg-yellow-50 p-3 text-sm dark:bg-yellow-950' data-testid='bulk-upload-cancelled-message'>
                            <p className='font-medium text-yellow-700 dark:text-yellow-300'>Upload was cancelled</p>
                            <p className='mt-1 text-yellow-600 dark:text-yellow-400'>
                                {progress?.currentIndex && progress.currentIndex > 1
                                    ? `${progress.currentIndex - 1} file(s) were uploaded before cancellation.`
                                    : 'No files were uploaded.'}
                            </p>
                        </div>
                    )}

                    {/* Skipped files info */}
                    {isDone && progress && progress.skippedFiles.length > 0 && !isCompletedWithErrors && (
                        <div className='rounded-md bg-muted p-3 text-sm' data-testid='bulk-upload-skipped-message'>
                            <p className='font-medium'>{progress.skippedFiles.length} file(s) were skipped</p>
                            <p className='mt-1 text-muted-foreground'>Files already existed in the destination.</p>
                        </div>
                    )}

                    {/* Actions */}
                    <div className='flex justify-end gap-2'>
                        {isUploading && (
                            <Button variant='destructive' size='sm' onClick={handleCancel} disabled={isCancelling} data-testid='cancel-bulk-upload-btn'>
                                <X className='mr-1 size-4' />
                                {isCancelling ? 'Cancelling...' : 'Cancel'}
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
