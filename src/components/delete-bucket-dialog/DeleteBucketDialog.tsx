import { useState, useEffect } from 'react';

import type { S3Bucket } from '../../types/bucket';

import './DeleteBucketDialog.css';

interface DeleteBucketDialogProps {
    isOpen: boolean;
    bucket: S3Bucket | null;
    connectionId: string;
    onClose: () => void;
    onDeleteBucket: (bucketName: string, connectionId: string) => Promise<void>;
}

export function DeleteBucketDialog({ isOpen, bucket, connectionId, onClose, onDeleteBucket }: DeleteBucketDialogProps) {
    const [confirmationInput, setConfirmationInput] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleteProgress, setDeleteProgress] = useState<string | null>(null);

    // Reset form state when dialog opens/closes or bucket changes
    useEffect(() => {
        if (isOpen) {
            setConfirmationInput('');
            setDeleteError(null);
            setDeleteProgress(null);
            setIsDeleting(false);
        }
    }, [isOpen, bucket]);

    const isConfirmationValid = bucket && confirmationInput === bucket.name;

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setConfirmationInput(e.target.value);
        setDeleteError(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!bucket || !isConfirmationValid) return;

        setIsDeleting(true);
        setDeleteError(null);
        setDeleteProgress('Deleting bucket...');

        try {
            await onDeleteBucket(bucket.name, connectionId);

            setDeleteProgress('Bucket deleted successfully!');

            // Close dialog after success
            setTimeout(() => {
                handleClose();
            }, 1500);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            setDeleteError(`Failed to delete bucket: ${errorMessage}`);
            setDeleteProgress(null);
        } finally {
            setIsDeleting(false);
        }
    };

    const handleClose = () => {
        if (isDeleting) return;
        setConfirmationInput('');
        setDeleteError(null);
        setDeleteProgress(null);
        setIsDeleting(false);
        onClose();
    };

    const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if (e.target === e.currentTarget && !isDeleting) {
            handleClose();
        }
    };

    if (!isOpen || !bucket) return null;

    return (
        <div className='delete-bucket-overlay' onClick={handleOverlayClick} data-testid='delete-bucket-dialog'>
            <div className='delete-bucket-modal'>
                <div className='delete-bucket-header'>
                    <h3>Delete Bucket</h3>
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

                <form onSubmit={handleSubmit} data-testid='delete-bucket-form'>
                    <div className='warning-banner' data-testid='warning-banner'>
                        <div className='warning-icon'>⚠️</div>
                        <div className='warning-content'>
                            <strong>Warning: This action cannot be undone</strong>
                            <p>
                                You are about to permanently delete the bucket <code>{bucket.name}</code>. All data in this bucket will be lost forever.
                            </p>
                        </div>
                    </div>

                    <div className='requirement-notice' data-testid='requirement-notice'>
                        <strong>Requirement:</strong> The bucket must be empty before it can be deleted. If the bucket contains objects, you must delete all
                        objects first.
                    </div>

                    <div className='form-group'>
                        <label htmlFor='confirmationInput'>
                            To confirm deletion, type the bucket name: <code>{bucket.name}</code>
                        </label>
                        <input
                            type='text'
                            id='confirmationInput'
                            name='confirmationInput'
                            value={confirmationInput}
                            onChange={handleInputChange}
                            placeholder={`Type "${bucket.name}" to confirm`}
                            disabled={isDeleting}
                            data-testid='confirmation-input'
                            autoFocus
                            autoComplete='off'
                        />
                        {confirmationInput && !isConfirmationValid && (
                            <div className='error-message' data-testid='mismatch-error'>
                                Bucket name does not match
                            </div>
                        )}
                    </div>

                    {deleteProgress && !deleteError && (
                        <div className={` ${deleteProgress.includes('successfully') ? 'success' : ''}`} data-testid='progress-message'>
                            {!deleteProgress.includes('successfully') && <div className='spinner'></div>}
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
                        <button type='submit' className='btn-danger' disabled={isDeleting || !isConfirmationValid} data-testid='delete-bucket-btn'>
                            {isDeleting ? 'Deleting...' : 'Delete Bucket'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
