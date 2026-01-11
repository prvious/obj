import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import type { S3ConnectionSanitized } from '@/types/connection';

import { ConnectionList, ConnectionAction } from '@/components/connection-list';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useConnections, useDeleteConnection } from '@/hooks/queries';
import { setConnectionsCache } from '@/lib/route-guards';

export const Route = createFileRoute('/(credential-manager)/')({
    component: CredentialManagerPage,
});

function CredentialManagerPage() {
    const navigate = useNavigate();
    const [deleteConfirm, setDeleteConfirm] = useState<S3ConnectionSanitized | null>(null);

    // Fetch connections using TanStack Query
    const { data: connections = [], isLoading, error } = useConnections();

    // Delete connection mutation
    const deleteConnectionMutation = useDeleteConnection();

    // Update the cache whenever connections change
    useEffect(() => {
        setConnectionsCache(connections);
    }, [connections]);

    const handleConnect = (connection: S3ConnectionSanitized) => {
        navigate({
            to: '/$connectionId/buckets',
            params: { connectionId: connection.id },
        });
    };

    const handleAddNew = () => {
        navigate({ to: '/connections/new' });
    };

    const handleConnectionAction = (connection: S3ConnectionSanitized, action: ConnectionAction) => {
        switch (action) {
            case 'connect':
                handleConnect(connection);
                break;
            case 'edit':
                navigate({
                    to: '/connections/$connectionId/edit',
                    params: { connectionId: connection.id },
                });
                break;
            case 'delete':
                setDeleteConfirm(connection);
                break;
        }
    };

    const handleConfirmDelete = async () => {
        if (deleteConfirm) {
            try {
                await deleteConnectionMutation.mutateAsync(deleteConfirm.id);
                toast.success(`Connection "${deleteConfirm.name}" deleted successfully`);
                setDeleteConfirm(null);
            } catch (error) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                toast.error('Failed to delete connection', {
                    description: errorMessage,
                });
            }
        }
    };

    const handleCancelDelete = () => {
        setDeleteConfirm(null);
    };

    return (
        <div className='flex h-screen flex-col' data-testid='connection-manager'>
            <ConnectionList
                connections={connections}
                loading={isLoading}
                error={error instanceof Error ? error.message : error ? String(error) : null}
                onConnectionAction={handleConnectionAction}
                onAddNew={handleAddNew}
            />

            <AlertDialog open={!!deleteConfirm} onOpenChange={(open) => !open && handleCancelDelete()}>
                <AlertDialogContent data-testid='delete-modal'>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Connection</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete the connection <strong>"{deleteConfirm?.name}"</strong>?
                            <br />
                            <span className='text-destructive'>This action cannot be undone.</span>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={handleCancelDelete} data-testid='cancel-delete-btn'>
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction onClick={handleConfirmDelete} data-testid='confirm-delete-btn'>
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
