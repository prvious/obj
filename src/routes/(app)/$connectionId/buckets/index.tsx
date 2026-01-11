import { createFileRoute, useNavigate, redirect } from '@tanstack/react-router';
import { invoke } from '@tauri-apps/api/core';
import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';

import type { S3Bucket, BucketAction, CreateBucketInput } from '@/types';

import { BucketList } from '@/components/bucket-list';
import { DeleteBucketDialog } from '@/components/delete-bucket-dialog';
import { validateConnection } from '@/lib/route-guards';

/** Response from list_buckets Tauri command */
interface S3BucketInfo {
    name: string;
    createdAt: string;
    region?: string;
}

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
    const { connection } = Route.useRouteContext();

    const [buckets, setBuckets] = useState<S3Bucket[]>([]);
    const [bucketsLoading, setBucketsLoading] = useState(false);
    const [bucketsError, setBucketsError] = useState<string | null>(null);
    const [deleteDialogState, setDeleteDialogState] = useState<{
        isOpen: boolean;
        bucket: S3Bucket | null;
    }>({ isOpen: false, bucket: null });

    // Fetch buckets when the component mounts
    const fetchBuckets = useCallback(async (connectionIdParam: string) => {
        setBucketsLoading(true);
        setBucketsError(null);
        setBuckets([]);

        try {
            const result = await invoke<S3BucketInfo[]>('list_buckets', {
                connectionId: connectionIdParam,
            });

            // Map S3BucketInfo to S3Bucket format
            const mappedBuckets: S3Bucket[] = result.map((bucket) => ({
                name: bucket.name,
                createdAt: bucket.createdAt,
                region: bucket.region,
            }));

            setBuckets(mappedBuckets);
            toast.success('Buckets loaded successfully');
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            setBucketsError(errorMessage);
            toast.error('Failed to load buckets', {
                description: errorMessage,
            });
            console.error('Failed to fetch buckets:', error);
        } finally {
            setBucketsLoading(false);
        }
    }, []);

    // Auto-fetch buckets when connection changes
    useEffect(() => {
        if (connectionId) {
            fetchBuckets(connectionId);
        }
    }, [connectionId, fetchBuckets]);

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
                console.log(`Properties for bucket: ${bucket.name}`, bucket);
                toast.info(`Bucket properties for ${bucket.name}`, {
                    description: 'Properties view coming soon',
                });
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
            await invoke('delete_bucket', {
                connectionId: connId,
                bucketName,
            });
            console.log(`Bucket "${bucketName}" deleted successfully`);
            toast.success(`Bucket "${bucketName}" deleted successfully`);
            // Refresh the bucket list after deletion
            fetchBuckets(connId);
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

    const handleCreateBucket = async (input: CreateBucketInput): Promise<void> => {
        console.log('Creating bucket:', input);

        try {
            // Call the Tauri backend to create the bucket
            await invoke('create_bucket', { input });

            console.log('Bucket created successfully:', input.bucketName);
            toast.success(`Bucket "${input.bucketName}" created successfully`);

            // Refresh the bucket list after successful creation
            fetchBuckets(connectionId);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            toast.error('Failed to create bucket', {
                description: errorMessage,
            });
            throw error;
        }
    };

    return (
        <div data-testid='buckets-page'>
            {/* Connection info */}
            <div className='mb-4'>
                <h2 className=''>{connection.name}</h2>
                <p className=''>
                    {connection.provider} • {connection.region}
                </p>
            </div>

            <BucketList
                buckets={buckets}
                loading={bucketsLoading}
                error={bucketsError}
                connectionId={connectionId}
                onBucketAction={handleBucketAction}
                onCreateBucket={handleCreateBucket}
                onRefresh={() => fetchBuckets(connectionId)}
            />

            {/* Delete Bucket Confirmation Dialog */}
            <DeleteBucketDialog
                isOpen={deleteDialogState.isOpen}
                bucket={deleteDialogState.bucket}
                connectionId={connectionId}
                onClose={handleCloseDeleteDialog}
                onDeleteBucket={handleDeleteBucket}
            />
        </div>
    );
}
