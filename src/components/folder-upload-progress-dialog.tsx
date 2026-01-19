import { useState, useEffect, useCallback, useRef } from 'react';
import { X, CheckCircle2, XCircle, AlertTriangle, FolderUp } from 'lucide-react';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress, ProgressTrack, ProgressIndicator } from '@/components/ui/progress';

import type { FolderUploadProgress } from '@/types/upload';
import { cancelFolderUpload, onFolderUploadProgress, formatFileSize } from '@/types/upload';

interface FolderUploadProgressDialogProps {
    isOpen: boolean;
    onClose: () => void;
    folderUploadId: string | null;
}

export function FolderUploadProgressDialog({ isOpen, onClose, folderUploadId }: FolderUploadProgressDialogProps) {
    const [progress, setProgress] = useState<FolderUploadProgress | null>(null);
    const [isCancelling, setIsCancelling] = useState(false);

    // Use refs to track the latest folderUploadId and buffered progress
    // This solves the race condition where events arrive before folderUploadId is set
    const folderUploadIdRef = useRef<string | null>(null);
    const bufferedProgressRef = useRef<Map<string, FolderUploadProgress>>(new Map());

    // Keep folderUploadIdRef in sync with prop
    useEffect(() => {
        folderUploadIdRef.current = folderUploadId;

        // If we have buffered progress for this folderUploadId, use it immediately
        if (folderUploadId && bufferedProgressRef.current.has(folderUploadId)) {
            setProgress(bufferedProgressRef.current.get(folderUploadId)!);
            bufferedProgressRef.current.delete(folderUploadId);
        }
    }, [folderUploadId]);

    // Subscribe to folder upload progress events when dialog opens
    // We subscribe even before folderUploadId is set to capture early events
    useEffect(() => {
        if (!isOpen) return;

        let unlisten: (() => void) | null = null;
        // Capture the ref value for use in cleanup
        const buffer = bufferedProgressRef.current;

        const setup = async () => {
            unlisten = await onFolderUploadProgress((progressUpdate) => {
                const currentFolderUploadId = folderUploadIdRef.current;

                if (currentFolderUploadId && progressUpdate.folderUploadId === currentFolderUploadId) {
                    // We have the folderUploadId and it matches - update progress
                    setProgress(progressUpdate);
                } else if (!currentFolderUploadId) {
                    // folderUploadId not set yet - buffer this progress update
                    // We'll check it when folderUploadId becomes available
                    buffer.set(progressUpdate.folderUploadId, progressUpdate);
                }
                // If folderUploadId is set but doesn't match, ignore this event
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
        if (!folderUploadId || isCancelling) return;

        setIsCancelling(true);
        try {
            await cancelFolderUpload(folderUploadId);
        } catch (error) {
            console.error('Failed to cancel folder upload:', error);
        } finally {
            setIsCancelling(false);
        }
    }, [folderUploadId, isCancelling]);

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
            <DialogContent className='sm:max-w-lg' data-testid='folder-upload-progress-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        {isUploading && (
                            <>
                                <FolderUp className='size-5 animate-pulse text-primary' />
                                Uploading Folder
                            </>
                        )}
                        {isCompleted && (
                            <>
                                <CheckCircle2 className='size-5 text-green-500' />
                                Folder Upload Complete
                            </>
                        )}
                        {isCompletedWithErrors && (
                            <>
                                <AlertTriangle className='size-5 text-yellow-500' />
                                Folder Upload Completed with Errors
                            </>
                        )}
                        {isCancelled && (
                            <>
                                <XCircle className='size-5 text-yellow-500' />
                                Folder Upload Cancelled
                            </>
                        )}
                        {isError && (
                            <>
                                <XCircle className='size-5 text-destructive' />
                                Folder Upload Failed
                            </>
                        )}
                        {!progress && (
                            <>
                                <FolderUp className='size-5 text-primary' />
                                Starting Folder Upload...
                            </>
                        )}
                    </DialogTitle>
                    {progress && (
                        <DialogDescription data-testid='folder-upload-description'>
                            {progress.currentIndex} of {progress.totalFiles} files
                        </DialogDescription>
                    )}
                </DialogHeader>

                <div className='space-y-4'>
                    {/* Overall progress bar */}
                    <div className='space-y-2' data-testid='folder-upload-overall-progress'>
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
                        <div className='space-y-2' data-testid='folder-upload-current-file'>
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
                            <p className='truncate text-xs text-muted-foreground' title={progress.currentObjectKey}>
                                {progress.currentObjectKey}
                            </p>
                        </div>
                    )}

                    {/* Stats */}
                    {progress && (
                        <div className='grid grid-cols-2 gap-4 text-sm' data-testid='folder-upload-stats'>
                            <div>
                                <span className='text-muted-foreground'>Uploaded:</span>
                                <span className='ml-2 font-medium' data-testid='folder-uploaded-bytes'>
                                    {formatFileSize(progress.totalUploadedBytes)} / {formatFileSize(progress.totalBytes)}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>Speed:</span>
                                <span className='ml-2 font-medium' data-testid='folder-upload-speed'>
                                    {progress.speed}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>ETA:</span>
                                <span className='ml-2 font-medium' data-testid='folder-upload-eta'>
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
                                    data-testid='folder-upload-status'
                                >
                                    {progress.status.replace('_', ' ')}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Completion message */}
                    {isCompleted && (
                        <div className='rounded-md bg-green-50 p-3 text-sm dark:bg-green-950' data-testid='folder-upload-complete-message'>
                            <p className='font-medium text-green-700 dark:text-green-300'>All {progress?.totalFiles} files uploaded successfully!</p>
                        </div>
                    )}

                    {/* Completed with errors message */}
                    {isCompletedWithErrors && progress && (
                        <div className='rounded-md bg-yellow-50 p-3 text-sm dark:bg-yellow-950' data-testid='folder-upload-partial-message'>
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
                        <div className='rounded-md bg-destructive/10 p-3 text-sm' data-testid='folder-upload-error-message'>
                            <p className='font-medium text-destructive'>Error</p>
                            <p className='mt-1 text-destructive/80'>{progress.errorMessage}</p>
                        </div>
                    )}

                    {/* Cancellation message */}
                    {isCancelled && (
                        <div className='rounded-md bg-yellow-50 p-3 text-sm dark:bg-yellow-950' data-testid='folder-upload-cancelled-message'>
                            <p className='font-medium text-yellow-700 dark:text-yellow-300'>Folder upload was cancelled</p>
                            <p className='mt-1 text-yellow-600 dark:text-yellow-400'>
                                {progress?.currentIndex && progress.currentIndex > 1
                                    ? `${progress.currentIndex - 1} file(s) were uploaded before cancellation.`
                                    : 'No files were uploaded.'}
                            </p>
                        </div>
                    )}

                    {/* Skipped files info */}
                    {isDone && progress && progress.skippedFiles.length > 0 && !isCompletedWithErrors && (
                        <div className='rounded-md bg-muted p-3 text-sm' data-testid='folder-upload-skipped-message'>
                            <p className='font-medium'>{progress.skippedFiles.length} file(s) were skipped</p>
                            <p className='mt-1 text-muted-foreground'>Files already existed in the destination.</p>
                        </div>
                    )}

                    {/* Actions */}
                    <div className='flex justify-end gap-2'>
                        {isUploading && (
                            <Button variant='destructive' size='sm' onClick={handleCancel} disabled={isCancelling} data-testid='cancel-folder-upload-btn'>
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
