import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState, useMemo } from 'react';
import { toast } from 'sonner';
import { Database, Plus, Settings, Download, Upload, Search, Filter } from 'lucide-react';

import type { ConnectionProfile, S3ConnectionSanitized } from '@/types/connection';
import { getAvailableProfiles, PROFILE_CONFIGS } from '@/types/connection';

import { ConnectionList, ConnectionAction } from '@/components/connection-list';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
import { ExportConnectionsDialog } from '@/components/export-connections-dialog';
import { ImportConnectionsDialog } from '@/components/import-connections-dialog';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { ListThemeToggle } from '@/components/list-theme-toggle';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/(credential-manager)/')({
    component: CredentialManagerPage,
});

function CredentialManagerPage() {
    const navigate = useNavigate();
    const [deleteConfirm, setDeleteConfirm] = useState<S3ConnectionSanitized | null>(null);
    const [searchText, setSearchText] = useState('');
    const [profileFilter, setProfileFilter] = useState<ConnectionProfile | 'ALL'>('ALL');
    const [exportDialogOpen, setExportDialogOpen] = useState(false);
    const [importDialogOpen, setImportDialogOpen] = useState(false);

    // Fetch connections using TanStack Query
    const { data: connections = [], isLoading, error, refetch } = useConnections();

    // Filter connections by profile
    const filteredByProfile = useMemo(() => {
        if (profileFilter === 'ALL') {
            return connections;
        }
        return connections.filter((conn) => conn.profile === profileFilter);
    }, [connections, profileFilter]);

    // Delete connection mutation
    const deleteConnectionMutation = useDeleteConnection();

    // Handle import completion - refetch connections
    const handleImportComplete = () => {
        refetch();
    };

    // Update the cache whenever connections change
    useEffect(() => {
        setConnectionsCache(connections);
    }, [connections]);

    const handleConnect = async (connection: S3ConnectionSanitized) => {
        await saveActiveConnection(connection.id);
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
                const activeConnectionId = await getActiveConnection();
                if (activeConnectionId === deleteConfirm.id) {
                    await clearActiveConnection();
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
                        <CardHeader className='flex w-full flex-col gap-3 border-b'>
                            {connections.length > 0 ? (
                                <div className='flex w-full items-center gap-2'>
                                    <InputGroup className='flex-1'>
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
                                    <Select value={profileFilter} onValueChange={(value) => setProfileFilter(value as ConnectionProfile | 'ALL')}>
                                        <SelectTrigger className='w-[140px]' data-testid='profile-filter'>
                                            <SelectValue>
                                                {(value: ConnectionProfile | 'ALL' | null) => {
                                                    if (!value || value === 'ALL') {
                                                        return (
                                                            <span className='flex items-center gap-2'>
                                                                <Filter className='size-3.5' />
                                                                All Profiles
                                                            </span>
                                                        );
                                                    }
                                                    const profileInfo = PROFILE_CONFIGS[value];
                                                    return (
                                                        <span className='flex items-center gap-2'>
                                                            <span
                                                                className={cn(
                                                                    'inline-block size-2 rounded-full',
                                                                    profileInfo.bgColor,
                                                                    'border',
                                                                    profileInfo.borderColor,
                                                                )}
                                                            />
                                                            {profileInfo.label}
                                                        </span>
                                                    );
                                                }}
                                            </SelectValue>
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value='ALL'>
                                                <span className='flex items-center gap-2'>
                                                    <Filter className='size-3.5 text-muted-foreground' />
                                                    All Profiles
                                                </span>
                                            </SelectItem>
                                            {getAvailableProfiles()
                                                .filter((p) => p.value !== 'NONE')
                                                .map((profileInfo) => (
                                                    <SelectItem key={profileInfo.value} value={profileInfo.value}>
                                                        <span className='flex items-center gap-2'>
                                                            <span
                                                                className={cn(
                                                                    'inline-block size-2 rounded-full',
                                                                    profileInfo.bgColor,
                                                                    'border',
                                                                    profileInfo.borderColor,
                                                                )}
                                                            />
                                                            {profileInfo.label}
                                                        </span>
                                                    </SelectItem>
                                                ))}
                                            <SelectItem value='NONE'>
                                                <span className='text-muted-foreground'>No Profile</span>
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <Button size='icon' onClick={handleAddNew} title='Add New Connection' className='shrink-0'>
                                        <Plus className='size-4' />
                                    </Button>
                                </div>
                            ) : (
                                <CardTitle className='text-base'>Saved Connections</CardTitle>
                            )}
                        </CardHeader>
                        <CardContent className='flex-1 overflow-hidden p-0'>
                            <ScrollArea className='h-100'>
                                <ConnectionList
                                    connections={filteredByProfile}
                                    loading={isLoading}
                                    error={error instanceof Error ? error.message : error ? String(error) : null}
                                    onConnectionAction={handleConnectionAction}
                                    onAddNew={handleAddNew}
                                    searchText={searchText}
                                />
                            </ScrollArea>
                        </CardContent>
                    </Card>
                    <div className='mt-8 flex flex-col items-center gap-4'>
                        <div className='flex items-center gap-2'>
                            <Button
                                variant='outline'
                                size='sm'
                                onClick={() => setExportDialogOpen(true)}
                                disabled={connections.length === 0}
                                className='gap-1.5'
                                data-testid='export-connections-btn'
                            >
                                <Download className='size-3.5' />
                                Export
                            </Button>
                            <Button
                                variant='outline'
                                size='sm'
                                onClick={() => setImportDialogOpen(true)}
                                className='gap-1.5'
                                data-testid='import-connections-btn'
                            >
                                <Upload className='size-3.5' />
                                Import
                            </Button>
                        </div>
                        <div className='flex items-center gap-4'>
                            <p className='text-xs text-muted-foreground'>Protected by Argon2 encryption.</p>
                            <span className='text-muted-foreground'>|</span>
                            <Link
                                to='/settings'
                                className='inline-flex items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline'
                                data-testid='settings-link'
                            >
                                <Settings className='size-3' />
                                Settings
                            </Link>
                        </div>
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

            <ExportConnectionsDialog open={exportDialogOpen} onOpenChange={setExportDialogOpen} connections={connections} />

            <ImportConnectionsDialog open={importDialogOpen} onOpenChange={setImportDialogOpen} onImportComplete={handleImportComplete} />
        </div>
    );
}
