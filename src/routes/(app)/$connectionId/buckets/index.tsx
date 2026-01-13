import { createFileRoute, useNavigate, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';

import type { S3Bucket, BucketAction, CreateBucketInput } from '@/types';

import { BucketList } from '@/components/bucket-list';
import { BucketPropertiesDialog } from '@/components/bucket-properties-dialog';
import { BucketEncryptionDialog } from '@/components/bucket-encryption-dialog';
import { BucketTaggingDialog } from '@/components/bucket-tagging-dialog';
import { BucketVersioningDialog } from '@/components/bucket-versioning-dialog';
import { DeleteBucketDialog } from '@/components/delete-bucket-dialog';
import { useBuckets, useCreateBucket, useDeleteBucket } from '@/hooks/queries';
import { validateConnection } from '@/lib/route-guards';

export const Route = createFileRoute('/(app)/$connectionId/buckets/')({
    beforeLoad: ({ params }) => {
        const connection = validateConnection(params.connectionId);
        if (!connection) {
            // Connection not found - redirect to connections page
            throw redirect({
                to: '/',
            });
        }
        return { connection };
    },
    component: BucketsPage,
});

function BucketsPage() {
    const navigate = useNavigate();
    const { connectionId } = Route.useParams();

    const [deleteDialogState, setDeleteDialogState] = useState<{
        isOpen: boolean;
        bucket: S3Bucket | null;
    }>({ isOpen: false, bucket: null });

    const [propertiesDialogState, setPropertiesDialogState] = useState<{
        isOpen: boolean;
        bucket: S3Bucket | null;
    }>({ isOpen: false, bucket: null });

    const [encryptionDialogState, setEncryptionDialogState] = useState<{
        isOpen: boolean;
        bucket: S3Bucket | null;
    }>({ isOpen: false, bucket: null });

    const [taggingDialogState, setTaggingDialogState] = useState<{
        isOpen: boolean;
        bucket: S3Bucket | null;
    }>({ isOpen: false, bucket: null });

    const [versioningDialogState, setVersioningDialogState] = useState<{
        isOpen: boolean;
        bucket: S3Bucket | null;
    }>({ isOpen: false, bucket: null });

    // Fetch buckets using TanStack Query
    const { data: bucketsData = [], isLoading: bucketsLoading, error: bucketsError, refetch: fetchBuckets } = useBuckets(connectionId);

    // Map to S3Bucket format
    const buckets: S3Bucket[] = bucketsData.map((bucket) => ({
        name: bucket.name,
        createdAt: bucket.createdAt,
        region: bucket.region,
    }));

    // Mutations
    const createBucketMutation = useCreateBucket();
    const deleteBucketMutation = useDeleteBucket();

    const handleBucketAction = async (bucket: S3Bucket, action: BucketAction) => {
        switch (action) {
            case 'open':
                // Navigate to individual bucket view
                navigate({
                    to: '/$connectionId/buckets/$bucketName',
                    params: { connectionId, bucketName: bucket.name },
                });
                console.log(`Opening bucket: ${bucket.name}`);
                break;
            case 'delete':
                // Open delete confirmation dialog
                setDeleteDialogState({ isOpen: true, bucket });
                break;
            case 'properties':
                setPropertiesDialogState({ isOpen: true, bucket });
                break;
            case 'encryption':
                setEncryptionDialogState({ isOpen: true, bucket });
                break;
            case 'tagging':
                setTaggingDialogState({ isOpen: true, bucket });
                break;
            case 'versioning':
                setVersioningDialogState({ isOpen: true, bucket });
                break;
            case 'copy-name':
                console.log(`Copied bucket name: ${bucket.name}`);
                // Copy to clipboard if available
                if (navigator.clipboard) {
                    navigator.clipboard.writeText(bucket.name);
                    toast.success('Bucket name copied to clipboard');
                }
                break;
        }
    };

    const handleDeleteBucket = async (bucketName: string, connId: string): Promise<void> => {
        try {
            await deleteBucketMutation.mutateAsync({ connectionId: connId, bucketName });
            toast.success(`Bucket "${bucketName}" deleted successfully`);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            toast.error('Failed to delete bucket', {
                description: errorMessage,
            });
            throw error;
        }
    };

    const handleCloseDeleteDialog = () => {
        setDeleteDialogState({ isOpen: false, bucket: null });
    };

    const handleClosePropertiesDialog = () => {
        setPropertiesDialogState({ isOpen: false, bucket: null });
    };

    const handleCloseEncryptionDialog = () => {
        setEncryptionDialogState({ isOpen: false, bucket: null });
    };

    const handleCloseTaggingDialog = () => {
        setTaggingDialogState({ isOpen: false, bucket: null });
    };

    const handleCloseVersioningDialog = () => {
        setVersioningDialogState({ isOpen: false, bucket: null });
    };

    const handleCreateBucket = async (input: CreateBucketInput): Promise<void> => {
        try {
            await createBucketMutation.mutateAsync(input);
            toast.success(`Bucket "${input.bucketName}" created successfully`);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            toast.error('Failed to create bucket', {
                description: errorMessage,
            });
            throw error;
        }
    };

    return (
        <div data-testid='buckets-page' className='flex h-full flex-col'>
            <div className='flex-1 overflow-auto'>
                <BucketList
                    buckets={buckets}
                    loading={bucketsLoading}
                    error={bucketsError instanceof Error ? bucketsError.message : bucketsError ? String(bucketsError) : null}
                    connectionId={connectionId}
                    onBucketAction={handleBucketAction}
                    onCreateBucket={handleCreateBucket}
                    onRefresh={() => fetchBuckets()}
                />

                {/* Delete Bucket Confirmation Dialog */}
                <DeleteBucketDialog
                    isOpen={deleteDialogState.isOpen}
                    bucket={deleteDialogState.bucket}
                    connectionId={connectionId}
                    onClose={handleCloseDeleteDialog}
                    onDeleteBucket={handleDeleteBucket}
                />

                {/* Bucket Properties Dialog */}
                <BucketPropertiesDialog
                    isOpen={propertiesDialogState.isOpen}
                    bucket={propertiesDialogState.bucket}
                    connectionId={connectionId}
                    onClose={handleClosePropertiesDialog}
                />

                {/* Bucket Encryption Dialog */}
                <BucketEncryptionDialog
                    isOpen={encryptionDialogState.isOpen}
                    bucket={encryptionDialogState.bucket}
                    connectionId={connectionId}
                    onClose={handleCloseEncryptionDialog}
                />

                {/* Bucket Tagging Dialog */}
                <BucketTaggingDialog
                    isOpen={taggingDialogState.isOpen}
                    bucket={taggingDialogState.bucket}
                    connectionId={connectionId}
                    onClose={handleCloseTaggingDialog}
                />

                {/* Bucket Versioning Dialog */}
                <BucketVersioningDialog
                    isOpen={versioningDialogState.isOpen}
                    bucket={versioningDialogState.bucket}
                    connectionId={connectionId}
                    onClose={handleCloseVersioningDialog}
                />
            </div>
        </div>
    );
}
