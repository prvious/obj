import { useState, useEffect, useCallback, useRef } from 'react';
import { X, Upload, CheckCircle2, XCircle } from 'lucide-react';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress, ProgressTrack, ProgressIndicator } from '@/components/ui/progress';

import type { UploadProgress } from '@/types/upload';
import { cancelUpload, onUploadProgress, formatFileSize } from '@/types/upload';

interface UploadProgressDialogProps {
    isOpen: boolean;
    onClose: () => void;
    uploadId: string | null;
}

export function UploadProgressDialog({ isOpen, onClose, uploadId }: UploadProgressDialogProps) {
    const [progress, setProgress] = useState<UploadProgress | null>(null);
    const [isCancelling, setIsCancelling] = useState(false);

    // Use refs to track the latest uploadId and buffered progress
    // This solves the race condition where events arrive before uploadId is set
    const uploadIdRef = useRef<string | null>(null);
    const bufferedProgressRef = useRef<Map<string, UploadProgress>>(new Map());

    // Keep uploadIdRef in sync with prop
    useEffect(() => {
        uploadIdRef.current = uploadId;

        // If we have buffered progress for this uploadId, use it immediately
        if (uploadId && bufferedProgressRef.current.has(uploadId)) {
            setProgress(bufferedProgressRef.current.get(uploadId)!);
            bufferedProgressRef.current.delete(uploadId);
        }
    }, [uploadId]);

    // Subscribe to upload progress events when dialog opens
    // We subscribe even before uploadId is set to capture early events
    useEffect(() => {
        if (!isOpen) return;

        let unlisten: (() => void) | null = null;
        // Capture the ref value for use in cleanup
        const buffer = bufferedProgressRef.current;

        const setup = async () => {
            unlisten = await onUploadProgress((progressUpdate) => {
                const currentUploadId = uploadIdRef.current;

                if (currentUploadId && progressUpdate.uploadId === currentUploadId) {
                    // We have the uploadId and it matches - update progress
                    setProgress(progressUpdate);
                } else if (!currentUploadId) {
                    // uploadId not set yet - buffer this progress update
                    // We'll check it when uploadId becomes available
                    buffer.set(progressUpdate.uploadId, progressUpdate);
                }
                // If uploadId is set but doesn't match, ignore this event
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
        if (!uploadId || isCancelling) return;

        setIsCancelling(true);
        try {
            await cancelUpload(uploadId);
        } catch (error) {
            console.error('Failed to cancel upload:', error);
        } finally {
            setIsCancelling(false);
        }
    }, [uploadId, isCancelling]);

    const handleClose = useCallback(() => {
        // Only allow closing if upload is not in progress
        if (progress?.status === 'uploading') return;
        onClose();
    }, [progress?.status, onClose]);

    const isUploading = progress?.status === 'uploading';
    const isCompleted = progress?.status === 'completed';
    const isCancelled = progress?.status === 'cancelled';
    const isError = progress?.status === 'error';

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='sm:max-w-md' data-testid='upload-progress-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        {isUploading && (
                            <>
                                <Upload className='size-5 animate-pulse text-primary' />
                                Uploading
                            </>
                        )}
                        {isCompleted && (
                            <>
                                <CheckCircle2 className='size-5 text-green-500' />
                                Upload Complete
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
                        <DialogDescription className='truncate' data-testid='upload-filename'>
                            {progress.fileName}
                        </DialogDescription>
                    )}
                </DialogHeader>

                <div className='space-y-4'>
                    {/* Progress bar */}
                    <div className='space-y-2' data-testid='upload-progress-bar'>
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
                        <div className='grid grid-cols-2 gap-4 text-sm' data-testid='upload-stats'>
                            <div>
                                <span className='text-muted-foreground'>Uploaded:</span>
                                <span className='ml-2 font-medium' data-testid='uploaded-bytes'>
                                    {formatFileSize(progress.uploadedBytes)} / {formatFileSize(progress.totalBytes)}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>Speed:</span>
                                <span className='ml-2 font-medium' data-testid='upload-speed'>
                                    {progress.speed}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>ETA:</span>
                                <span className='ml-2 font-medium' data-testid='upload-eta'>
                                    {progress.eta}
                                </span>
                            </div>
                            <div>
                                <span className='text-muted-foreground'>Status:</span>
                                <span
                                    className={`ml-2 font-medium capitalize ${
                                        isCompleted ? 'text-green-500' : isError ? 'text-destructive' : isCancelled ? 'text-yellow-500' : 'text-primary'
                                    }`}
                                    data-testid='upload-status'
                                >
                                    {progress.status}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Completion message */}
                    {isCompleted && (
                        <div className='rounded-md bg-green-50 p-3 text-sm dark:bg-green-950' data-testid='upload-complete-message'>
                            <p className='font-medium text-green-700 dark:text-green-300'>File uploaded successfully!</p>
                            <p className='mt-1 truncate text-green-600 dark:text-green-400' title={progress?.objectKey}>
                                Destination: {progress?.objectKey}
                            </p>
                        </div>
                    )}

                    {/* Error message */}
                    {isError && progress?.errorMessage && (
                        <div className='rounded-md bg-destructive/10 p-3 text-sm' data-testid='upload-error-message'>
                            <p className='font-medium text-destructive'>Error</p>
                            <p className='mt-1 text-destructive/80'>{progress.errorMessage}</p>
                        </div>
                    )}

                    {/* Cancellation message */}
                    {isCancelled && (
                        <div className='rounded-md bg-yellow-50 p-3 text-sm dark:bg-yellow-950' data-testid='upload-cancelled-message'>
                            <p className='font-medium text-yellow-700 dark:text-yellow-300'>Upload was cancelled</p>
                        </div>
                    )}

                    {/* Actions */}
                    <div className='flex justify-end gap-2'>
                        {isUploading && (
                            <Button variant='destructive' size='sm' onClick={handleCancel} disabled={isCancelling} data-testid='cancel-upload-btn'>
                                <X className='mr-1 size-4' />
                                {isCancelling ? 'Cancelling...' : 'Cancel'}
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
