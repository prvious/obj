import { useState, useEffect } from 'react';

import type { S3ObjectInfo, DeleteObjectsResponse } from '../../types/object';

import './DeleteObjectsDialog.css';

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

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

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

    const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if (e.target === e.currentTarget && !isDeleting) {
            handleClose();
        }
    };

    if (!isOpen || objects.length === 0) return null;

    return (
        <div className='delete-objects-overlay' onClick={handleOverlayClick} data-testid='delete-objects-dialog'>
            <div className='delete-objects-modal'>
                <div className='delete-objects-header'>
                    <h3>Delete {isSingleObject ? 'Object' : 'Objects'}</h3>
                    <button
                        type='button'
                        className='close-button'
                        onClick={handleClose}
                        disabled={isDeleting}
                        aria-label='Close dialog'
                        data-testid='close-dialog-btn'
                    >
                        ×
                    </button>
                </div>

                <form onSubmit={handleSubmit} data-testid='delete-objects-form'>
                    <div className='warning-banner' data-testid='warning-banner'>
                        <div className='warning-icon'>⚠️</div>
                        <div className='warning-content'>
                            <strong>Warning: This action cannot be undone</strong>
                            <p>
                                You are about to permanently delete{' '}
                                {isSingleObject ? (
                                    <>
                                        the object <code>{objects[0].key}</code>
                                    </>
                                ) : (
                                    <>
                                        <strong>{objectCount} objects</strong>
                                    </>
                                )}{' '}
                                from bucket <code>{bucketName}</code>.
                            </p>
                        </div>
                    </div>

                    <div className='selection-summary' data-testid='selection-summary'>
                        <div className='summary-row'>
                            <span className='summary-label'>Selected items:</span>
                            <span className='summary-value' data-testid='selected-count'>
                                {objectCount} {isSingleObject ? 'object' : 'objects'}
                            </span>
                        </div>
                        <div className='summary-row'>
                            <span className='summary-label'>Total size:</span>
                            <span className='summary-value' data-testid='total-size'>
                                {formatFileSize(totalSize)}
                            </span>
                        </div>
                    </div>

                    {!isSingleObject && objects.length <= 10 && (
                        <div className='object-list' data-testid='object-list'>
                            <span className='list-label'>Objects to delete:</span>
                            <ul>
                                {objects.map((obj) => (
                                    <li key={obj.key}>
                                        <code>{obj.key}</code>
                                        <span className='object-size'>({formatFileSize(obj.size)})</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {!isSingleObject && objects.length > 10 && (
                        <div className='object-list-truncated' data-testid='object-list-truncated'>
                            <span className='list-label'>Objects to delete:</span>
                            <ul>
                                {objects.slice(0, 5).map((obj) => (
                                    <li key={obj.key}>
                                        <code>{obj.key}</code>
                                        <span className='object-size'>({formatFileSize(obj.size)})</span>
                                    </li>
                                ))}
                            </ul>
                            <div className='truncation-notice'>... and {objects.length - 5} more objects</div>
                        </div>
                    )}

                    {deleteProgress && !deleteError && (
                        <div className={` ${deleteProgress.includes('Successfully') ? 'success' : ''}`} data-testid='progress-message'>
                            {!deleteProgress.includes('Successfully') && <div className='spinner'></div>}
                            <span>{deleteProgress}</span>
                        </div>
                    )}

                    {deleteError && (
                        <div className='form-error' data-testid='delete-error'>
                            {deleteError}
                        </div>
                    )}

                    <div className='form-actions'>
                        <button type='button' className='btn-secondary' onClick={handleClose} disabled={isDeleting} data-testid='cancel-btn'>
                            Cancel
                        </button>
                        <button
                            type='submit'
                            className='btn-danger'
                            disabled={isDeleting || deleteResult?.deletedCount === objectCount}
                            data-testid='delete-objects-btn'
                        >
                            {isDeleting ? 'Deleting...' : `Delete ${isSingleObject ? 'Object' : `${objectCount} Objects`}`}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
