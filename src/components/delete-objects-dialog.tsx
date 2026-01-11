import { useState, useEffect } from 'react';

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
import { Button } from '@/components/ui/button';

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
            <AlertDialogContent className='' data-testid='delete-objects-dialog'>
                <AlertDialogHeader>
                    <AlertDialogTitle className='text-destructive'>Delete {isSingleObject ? 'Object' : 'Objects'}</AlertDialogTitle>
                    <AlertDialogDescription asChild>
                        <div className='space-y-4'>
                            {/* Warning Banner */}
                            <div className='' data-testid='warning-banner'>
                                <div className=''>⚠️</div>
                                <div className='flex-1'>
                                    <strong className=''>Warning: This action cannot be undone</strong>
                                    <p className=''>
                                        You are about to permanently delete{' '}
                                        {isSingleObject ? (
                                            <>
                                                the object <code className=''>{objects[0].key}</code>
                                            </>
                                        ) : (
                                            <>
                                                <strong>{objectCount} objects</strong>
                                            </>
                                        )}{' '}
                                        from bucket <code className=''>{bucketName}</code>.
                                    </p>
                                </div>
                            </div>

                            {/* Selection Summary */}
                            <div className='' data-testid='selection-summary'>
                                <div className=''>
                                    <span className=''>Selected items:</span>
                                    <span className='' data-testid='selected-count'>
                                        {objectCount} {isSingleObject ? 'object' : 'objects'}
                                    </span>
                                </div>
                                <div className=''>
                                    <span className=''>Total size:</span>
                                    <span className='' data-testid='total-size'>
                                        {formatFileSize(totalSize)}
                                    </span>
                                </div>
                            </div>

                            {/* Object List (up to 10 items) */}
                            {!isSingleObject && objects.length <= 10 && (
                                <div className='' data-testid='object-list'>
                                    <span className=''>Objects to delete:</span>
                                    <ul className=''>
                                        {objects.map((obj) => (
                                            <li key={obj.key} className=''>
                                                <code className=''>{obj.key}</code>
                                                <span className=''>({formatFileSize(obj.size)})</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {/* Object List (truncated for >10 items) */}
                            {!isSingleObject && objects.length > 10 && (
                                <div className='' data-testid='object-list-truncated'>
                                    <span className=''>Objects to delete:</span>
                                    <ul className=''>
                                        {objects.slice(0, 5).map((obj) => (
                                            <li key={obj.key} className=''>
                                                <code className=''>{obj.key}</code>
                                                <span className=''>({formatFileSize(obj.size)})</span>
                                            </li>
                                        ))}
                                    </ul>
                                    <div className=''>... and {objects.length - 5} more objects</div>
                                </div>
                            )}

                            {/* Progress Message */}
                            {deleteProgress && !deleteError && (
                                <div className={` ${deleteProgress.includes('Successfully') ? '' : ''}`} data-testid='progress-message'>
                                    {!deleteProgress.includes('Successfully') && <div className=''></div>}
                                    <span>{deleteProgress}</span>
                                </div>
                            )}

                            {/* Error Message */}
                            {deleteError && (
                                <div className='' data-testid='delete-error'>
                                    {deleteError}
                                </div>
                            )}
                        </div>
                    </AlertDialogDescription>
                </AlertDialogHeader>

                <AlertDialogFooter className=''>
                    <AlertDialogCancel asChild>
                        <Button type='button' variant='secondary' onClick={handleClose} disabled={isDeleting} data-testid='cancel-btn'>
                            Cancel
                        </Button>
                    </AlertDialogCancel>
                    <AlertDialogAction asChild>
                        <Button
                            type='button'
                            variant='destructive'
                            onClick={handleSubmit}
                            disabled={isDeleting || deleteResult?.deletedCount === objectCount}
                            data-testid='delete-objects-btn'
                        >
                            {isDeleting ? 'Deleting...' : `Delete ${isSingleObject ? 'Object' : `${objectCount} Objects`}`}
                        </Button>
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
