import { useState, useEffect } from 'react';

import type { S3Bucket } from '@/types/bucket';

import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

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

    if (!bucket) return null;

    return (
        <AlertDialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
            <AlertDialogContent className='max-w-[500px]' data-testid='delete-bucket-dialog'>
                <AlertDialogHeader>
                    <AlertDialogTitle className='text-destructive'>Delete Bucket</AlertDialogTitle>
                    <AlertDialogDescription asChild>
                        <div className=''>
                            {/* Warning Banner */}
                            <div className='' data-testid='warning-banner'>
                                <div className=''>⚠️</div>
                                <div className=''>
                                    <strong className=''>Warning: This action cannot be undone</strong>
                                    <p className=''>
                                        You are about to permanently delete the bucket <code className=''>{bucket.name}</code>. All data in this bucket will be
                                        lost forever.
                                    </p>
                                </div>
                            </div>

                            {/* Requirement Notice */}
                            <div className='' data-testid='requirement-notice'>
                                <strong className=''>Requirement:</strong> The bucket must be empty before it can be deleted. If the bucket contains objects,
                                you must delete all objects first.
                            </div>

                            {/* Confirmation Input */}
                            <form onSubmit={handleSubmit} data-testid='delete-bucket-form' className='space-y-4'>
                                <div className='space-y-2'>
                                    <label htmlFor='confirmationInput' className=''>
                                        To confirm deletion, type the bucket name: <code className=''>{bucket.name}</code>
                                    </label>
                                    <Input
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
                                        className='focus-visible:ring-destructive'
                                    />
                                    {confirmationInput && !isConfirmationValid && (
                                        <div className='' data-testid='mismatch-error'>
                                            Bucket name does not match
                                        </div>
                                    )}
                                </div>

                                {/* Progress Message */}
                                {deleteProgress && !deleteError && (
                                    <div className={` ${deleteProgress.includes('successfully') ? '' : ''}`} data-testid='progress-message'>
                                        {!deleteProgress.includes('successfully') && <div className=''></div>}
                                        <span>{deleteProgress}</span>
                                    </div>
                                )}

                                {/* Error Message */}
                                {deleteError && (
                                    <div className='' data-testid='delete-error'>
                                        {deleteError}
                                    </div>
                                )}
                            </form>
                        </div>
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className=''>
                    <AlertDialogCancel onClick={handleClose} disabled={isDeleting} data-testid='cancel-btn'>
                        Cancel
                    </AlertDialogCancel>
                    <Button variant='destructive' onClick={handleSubmit} disabled={isDeleting || !isConfirmationValid} data-testid='delete-bucket-btn'>
                        {isDeleting ? 'Deleting...' : 'Delete Bucket'}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
