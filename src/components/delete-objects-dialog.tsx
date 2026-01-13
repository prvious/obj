import { useState, useEffect } from 'react';
import { AlertTriangle, Loader2, CheckCircle2 } from 'lucide-react';

import type { S3ObjectInfo, DeleteObjectsResponse } from '@/types/object';

import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogCancel,
    AlertDialogAction,
} from '@/components/ui/alert-dialog';

interface DeleteObjectsDialogProps {
    isOpen: boolean;
    objects: S3ObjectInfo[];
    bucketName: string;
    connectionId: string;
    onClose: () => void;
    onDeleteObjects: (bucketName: string, objectKeys: string[], connectionId: string) => Promise<DeleteObjectsResponse>;
}

/**
 * Formats bytes into human-readable size string
 */
function formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

export function DeleteObjectsDialog({ isOpen, objects, bucketName, connectionId, onClose, onDeleteObjects }: DeleteObjectsDialogProps) {
    const [isDeleting, setIsDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleteProgress, setDeleteProgress] = useState<string | null>(null);
    const [deleteResult, setDeleteResult] = useState<DeleteObjectsResponse | null>(null);

    // Reset state when dialog opens/closes
    useEffect(() => {
        if (isOpen) {
            setDeleteError(null);
            setDeleteProgress(null);
            setDeleteResult(null);
            setIsDeleting(false);
        }
    }, [isOpen, objects]);

    const totalSize = objects.reduce((sum, obj) => sum + obj.size, 0);
    const objectCount = objects.length;
    const isSingleObject = objectCount === 1;

    const handleSubmit = async () => {
        if (objects.length === 0) return;

        setIsDeleting(true);
        setDeleteError(null);
        setDeleteProgress(`Deleting ${objectCount} ${isSingleObject ? 'object' : 'objects'}...`);

        try {
            const objectKeys = objects.map((obj) => obj.key);
            const result = await onDeleteObjects(bucketName, objectKeys, connectionId);

            setDeleteResult(result);

            if (result.failedCount === 0) {
                setDeleteProgress(`Successfully deleted ${result.deletedCount} ${result.deletedCount === 1 ? 'object' : 'objects'}!`);
                // Close dialog after success
                setTimeout(() => {
                    handleClose();
                }, 1500);
            } else {
                // Some deletions failed
                setDeleteProgress(null);
                const failedKeys = result.results
                    .filter((r) => !r.success)
                    .map((r) => r.objectKey)
                    .slice(0, 3);
                const moreCount = result.failedCount - failedKeys.length;
                const failedList = failedKeys.join(', ') + (moreCount > 0 ? ` and ${moreCount} more` : '');
                setDeleteError(`Deleted ${result.deletedCount}, but ${result.failedCount} failed: ${failedList}`);
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            setDeleteError(`Failed to delete objects: ${errorMessage}`);
            setDeleteProgress(null);
        } finally {
            setIsDeleting(false);
        }
    };

    const handleClose = () => {
        if (isDeleting) return;
        setDeleteError(null);
        setDeleteProgress(null);
        setDeleteResult(null);
        setIsDeleting(false);
        onClose();
    };

    if (!isOpen || objects.length === 0) return null;

    return (
        <AlertDialog open={isOpen} onOpenChange={handleClose}>
            <AlertDialogContent className='max-w-lg' data-testid='delete-objects-dialog'>
                <AlertDialogHeader>
                    <AlertDialogTitle className='text-destructive'>Delete {isSingleObject ? 'Object' : 'Objects'}</AlertDialogTitle>
                    <AlertDialogDescription className='sr-only'>
                        Confirm deletion of {objectCount} {isSingleObject ? 'object' : 'objects'} from bucket {bucketName}
                    </AlertDialogDescription>
                </AlertDialogHeader>

                <div className='space-y-4'>
                    {/* Warning Banner */}
                    <div
                        className='flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950'
                        data-testid='warning-banner'
                    >
                        <AlertTriangle className='size-5 shrink-0 text-amber-600 dark:text-amber-500' />
                        <div className='flex-1'>
                            <p className='font-semibold text-amber-800 dark:text-amber-200'>Warning: This action cannot be undone</p>
                            <p className='mt-1 text-sm text-amber-700 dark:text-amber-300'>
                                You are about to permanently delete{' '}
                                {isSingleObject ? (
                                    <>
                                        the object <code className='rounded bg-amber-100 px-1 font-mono text-xs dark:bg-amber-900'>{objects[0].key}</code>
                                    </>
                                ) : (
                                    <strong>{objectCount} objects</strong>
                                )}{' '}
                                from bucket <code className='rounded bg-amber-100 px-1 font-mono text-xs dark:bg-amber-900'>{bucketName}</code>.
                            </p>
                        </div>
                    </div>

                    {/* Selection Summary */}
                    <div className='rounded-md border bg-muted/50 p-3' data-testid='selection-summary'>
                        <div className='flex items-center justify-between text-sm'>
                            <span className='text-muted-foreground'>Selected items:</span>
                            <span className='font-medium' data-testid='selected-count'>
                                {objectCount} {isSingleObject ? 'object' : 'objects'}
                            </span>
                        </div>
                        <div className='flex items-center justify-between text-sm'>
                            <span className='text-muted-foreground'>Total size:</span>
                            <span className='font-medium' data-testid='total-size'>
                                {formatFileSize(totalSize)}
                            </span>
                        </div>
                    </div>

                    {/* Object List (up to 10 items) */}
                    {!isSingleObject && objects.length <= 10 && (
                        <div className='space-y-2' data-testid='object-list'>
                            <span className='text-sm font-medium'>Objects to delete:</span>
                            <ul className='max-h-40 space-y-1 overflow-y-auto rounded-md border bg-muted/30 p-2'>
                                {objects.map((obj) => (
                                    <li key={obj.key} className='flex items-center justify-between text-sm'>
                                        <code className='truncate font-mono text-xs'>{obj.key}</code>
                                        <span className='ml-2 shrink-0 text-muted-foreground'>({formatFileSize(obj.size)})</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Object List (truncated for >10 items) */}
                    {!isSingleObject && objects.length > 10 && (
                        <div className='space-y-2' data-testid='object-list-truncated'>
                            <span className='text-sm font-medium'>Objects to delete:</span>
                            <ul className='max-h-40 space-y-1 overflow-y-auto rounded-md border bg-muted/30 p-2'>
                                {objects.slice(0, 5).map((obj) => (
                                    <li key={obj.key} className='flex items-center justify-between text-sm'>
                                        <code className='truncate font-mono text-xs'>{obj.key}</code>
                                        <span className='ml-2 shrink-0 text-muted-foreground'>({formatFileSize(obj.size)})</span>
                                    </li>
                                ))}
                            </ul>
                            <p className='text-center text-sm text-muted-foreground'>... and {objects.length - 5} more objects</p>
                        </div>
                    )}

                    {/* Progress Message */}
                    {deleteProgress && !deleteError && (
                        <div
                            className={`flex items-center gap-2 rounded-md p-3 ${deleteProgress.includes('Successfully') ? 'border border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950 dark:text-green-300' : 'border bg-muted/50 text-muted-foreground'}`}
                            data-testid='progress-message'
                        >
                            {deleteProgress.includes('Successfully') ? (
                                <CheckCircle2 className='size-4 text-green-600 dark:text-green-400' />
                            ) : (
                                <Loader2 className='size-4 animate-spin' />
                            )}
                            <span className='text-sm'>{deleteProgress}</span>
                        </div>
                    )}

                    {/* Error Message */}
                    {deleteError && (
                        <div className='rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive' data-testid='delete-error'>
                            {deleteError}
                        </div>
                    )}
                </div>

                <AlertDialogFooter className='gap-2 sm:gap-0'>
                    <AlertDialogCancel onClick={handleClose} disabled={isDeleting} data-testid='cancel-btn'>
                        Cancel
                    </AlertDialogCancel>
                    <AlertDialogAction
                        onClick={handleSubmit}
                        disabled={isDeleting || deleteResult?.deletedCount === objectCount}
                        className='text-destructive-foreground bg-destructive hover:bg-destructive/90'
                        data-testid='delete-objects-btn'
                    >
                        {isDeleting ? (
                            <>
                                <Loader2 className='mr-2 size-4 animate-spin' />
                                Deleting...
                            </>
                        ) : (
                            `Delete ${isSingleObject ? 'Object' : `${objectCount} Objects`}`
                        )}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
