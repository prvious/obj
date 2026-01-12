import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Database, Plus } from 'lucide-react';

import type { S3ConnectionSanitized } from '@/types/connection';

import { ConnectionList, ConnectionAction } from '@/components/connection-list';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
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
import { saveActiveConnection, getActiveConnection, clearActiveConnection } from '@/lib/active-connection';

export const Route = createFileRoute('/(credential-manager)/')({
    component: CredentialManagerPage,
});

import { Search } from 'lucide-react';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { ListThemeToggle } from '@/components/list-theme-toggle';

function CredentialManagerPage() {
    const navigate = useNavigate();
    const [deleteConfirm, setDeleteConfirm] = useState<S3ConnectionSanitized | null>(null);
    const [searchText, setSearchText] = useState('');

    // Fetch connections using TanStack Query
    const { data: connections = [], isLoading, error } = useConnections();

    // Delete connection mutation
    const deleteConnectionMutation = useDeleteConnection();

    // Update the cache whenever connections change
    useEffect(() => {
        setConnectionsCache(connections);
    }, [connections]);

    // Auto-navigate to active connection on mount
    useEffect(() => {
        const activeConnectionId = getActiveConnection();
        if (activeConnectionId && connections.length > 0) {
            const activeConnection = connections.find((conn) => conn.id === activeConnectionId);
            if (activeConnection) {
                navigate({
                    to: '/$connectionId/buckets',
                    params: { connectionId: activeConnectionId },
                });
            }
        }
    }, [connections, navigate]);

    const handleConnect = (connection: S3ConnectionSanitized) => {
        saveActiveConnection(connection.id);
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

                // Clear active connection if we're deleting the active one
                const activeConnectionId = getActiveConnection();
                if (activeConnectionId === deleteConfirm.id) {
                    clearActiveConnection();
                }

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
        <div className='flex min-h-svh w-full items-center justify-center bg-muted p-6 md:p-10' data-testid='connection-manager'>
            <div className='flex w-full max-w-md flex-col items-center justify-center gap-6'>
                <div className='flex flex-col items-center gap-3 text-center'>
                    <div className='flex size-14 items-center justify-center rounded-xl border bg-background'>
                        <Database className='size-8' />
                    </div>
                    <div className='flex flex-col gap-2'>
                        <h1 className='text-2xl font-bold tracking-tight text-foreground'>Connections</h1>
                        <p className='text-sm text-muted-foreground'>Manage your S3-compatible storage connections.</p>
                    </div>
                </div>

                <div className='w-full'>
                    <Card className='flex flex-col gap-1 overflow-hidden'>
                        <CardHeader className='flex w-full flex-row items-center justify-between border-b'>
                            {connections.length > 0 ? (
                                <InputGroup>
                                    <InputGroupInput
                                        type='text'
                                        placeholder='Search connections...'
                                        value={searchText}
                                        onChange={(e) => setSearchText(e.target.value)}
                                        aria-label='Search connections'
                                    />
                                    <InputGroupAddon align='inline-start'>
                                        <Search />
                                    </InputGroupAddon>
                                </InputGroup>
                            ) : (
                                <CardTitle className='text-base'>Saved Connections</CardTitle>
                            )}
                            {connections.length > 0 && (
                                <Button size='icon' onClick={handleAddNew} title='Add New Connection' className='ml-4 shrink-0'>
                                    <Plus className='size-4' />
                                </Button>
                            )}
                        </CardHeader>
                        <CardContent className='flex-1 overflow-hidden p-0'>
                            <ScrollArea className='h-100'>
                                <ConnectionList
                                    connections={connections}
                                    loading={isLoading}
                                    error={error instanceof Error ? error.message : error ? String(error) : null}
                                    onConnectionAction={handleConnectionAction}
                                    onAddNew={handleAddNew}
                                    searchText={searchText}
                                />
                            </ScrollArea>
                        </CardContent>
                    </Card>
                    <div className='mt-8 text-center'>
                        <p className='text-xs text-muted-foreground'>Protected by Argon2 encryption.</p>
                    </div>
                </div>
            </div>

            <ListThemeToggle />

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
