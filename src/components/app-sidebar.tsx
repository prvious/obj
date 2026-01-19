import { Link, useNavigate, useParams } from '@tanstack/react-router';
import {
    HardDrive,
    FolderOpen,
    Plus,
    RefreshCw,
    Command,
    ChevronsUpDown,
    Trash2,
    LogOut,
    Edit2,
    PaletteIcon,
    SunIcon,
    MoonIcon,
    MonitorIcon,
    Settings,
    Search,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';

import type { CreateBucketInput } from '@/types';
import { cn } from '@/lib/utils';
import { getProfileInfo } from '@/types/connection';

import { CreateBucketDialog } from '@/components/create-bucket-dialog';
import { GlobalSearchDialog } from '@/components/global-search-dialog';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuSeparator,
    DropdownMenuLabel,
    DropdownMenuGroup,
    DropdownMenuPortal,
    DropdownMenuSub,
    DropdownMenuSubTrigger,
    DropdownMenuSubContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
} from '@/components/ui/dropdown-menu';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarRail,
} from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { useBuckets, useCreateBucket, useDeleteConnection } from '@/hooks/queries';
import { getConnections } from '@/lib/route-guards';
import { useTheme } from '@/lib/theme-provider';
import { useIsMobile } from '@/hooks/use-mobile';
import { getProviderLogo, PROVIDER_CONFIG } from '@/config/providers';
import { clearActiveConnection, saveActiveConnection } from '@/lib/active-connection';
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

// Navigation items for the inset sidebar
export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
    const params = useParams({ strict: false });

    // Extract connectionId from params (works for both bucket list and bucket view routes)
    const connectionId = (params as { connectionId?: string }).connectionId;

    // Get the current bucket name if we're on a bucket view page
    const currentBucketName = (params as { bucketName?: string }).bucketName;

    const [showCreateDialog, setShowCreateDialog] = useState(false);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showSearchDialog, setShowSearchDialog] = useState(false);
    const navigate = useNavigate();

    // Get connection info
    const connections = getConnections();
    const connection = connectionId ? connections.find((c) => c.id === connectionId) : null;
    const { theme, setTheme } = useTheme();

    // Fetch buckets using TanStack Query
    const { data: buckets = [], isLoading: loading, error, refetch: fetchBuckets } = useBuckets(connectionId);

    // Show toast notification when bucket loading fails
    useEffect(() => {
        if (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            let parsedError = null;

            // Try to parse JSON error response
            try {
                parsedError = JSON.parse(errorMessage);
            } catch {
                // Not JSON, use raw message
            }

            if (parsedError && parsedError.code) {
                toast.error(`Failed to load buckets (${parsedError.code})`, {
                    description: parsedError.message,
                });
            } else {
                toast.error('Failed to load buckets', {
                    description: errorMessage,
                });
            }
        }
    }, [error]);

    // Create bucket mutation
    const createBucketMutation = useCreateBucket();

    // Delete connection mutation
    const deleteConnectionMutation = useDeleteConnection();

    const handleCreateBucket = async (input: CreateBucketInput): Promise<void> => {
        try {
            await createBucketMutation.mutateAsync(input);
            toast.success(`Bucket "${input.bucketName}" created successfully`);
            setShowCreateDialog(false);
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            toast.error('Failed to create bucket', {
                description: errorMessage,
            });
            throw err;
        }
    };

    const handleCloseConnection = async () => {
        await clearActiveConnection();
        navigate({ to: '/' });
    };

    const handleUpdateConnection = () => {
        if (connectionId) {
            navigate({
                to: '/connections/$connectionId/edit',
                params: { connectionId },
            });
        }
    };

    const handleDeleteConnection = async () => {
        if (!connectionId || !connection) return;

        try {
            await deleteConnectionMutation.mutateAsync(connectionId);
            toast.success(`Connection "${connection.name}" deleted successfully`);
            await clearActiveConnection();
            navigate({ to: '/' });
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            toast.error('Failed to delete connection', {
                description: errorMessage,
            });
        } finally {
            setShowDeleteDialog(false);
        }
    };

    const isMobile = useIsMobile();

    // Keyboard shortcut for search (Ctrl+K / Cmd+K)
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
                event.preventDefault();
                if (connectionId) {
                    setShowSearchDialog(true);
                }
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [connectionId]);

    return (
        <Sidebar variant='inset' {...props}>
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size='lg' className='flex items-center justify-center gap-2'>
                            <div className='flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground'>
                                <Command className='size-4' />
                            </div>
                            <div className='grid flex-1 text-left text-sm leading-tight'>
                                <span className='truncate font-semibold'>Obj</span>
                                <span className='truncate text-xs'>S3 Manager</span>
                            </div>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent>
                {/* Buckets Group with Tree Structure */}
                {connectionId && (
                    <SidebarGroup>
                        <div className='flex items-center justify-between'>
                            <SidebarGroupLabel>Buckets</SidebarGroupLabel>
                            <div className='flex items-center gap-1'>
                                <SidebarMenuButton
                                    variant='default'
                                    size='sm'
                                    title='Search All Buckets (Ctrl+K)'
                                    onClick={() => setShowSearchDialog(true)}
                                    data-testid='sidebar-search-button'
                                >
                                    <Search />
                                </SidebarMenuButton>
                                <SidebarMenuButton variant='default' size='sm' title='New Bucket' onClick={() => setShowCreateDialog(true)}>
                                    <Plus />
                                </SidebarMenuButton>
                                <SidebarMenuButton variant='default' size='sm' title='Refresh' onClick={() => fetchBuckets()}>
                                    <RefreshCw className={cn(loading && 'animate-spin')} />
                                </SidebarMenuButton>
                            </div>
                        </div>
                        <SidebarMenu>
                            {/* Loading State */}
                            {loading && (
                                <div className='space-y-1 px-2 py-1'>
                                    <Skeleton className='h-8 w-full' />
                                    <Skeleton className='h-8 w-full' />
                                    <Skeleton className='h-8 w-full' />
                                </div>
                            )}

                            {/* Error State */}
                            {error && !loading && (
                                <div className='px-2 py-2 text-xs text-destructive'>
                                    <p className='mb-2'>Failed to load buckets</p>
                                    <Button size='sm' variant='outline' onClick={() => fetchBuckets()} className='h-7 w-full'>
                                        Retry
                                    </Button>
                                </div>
                            )}

                            {/* Empty State */}
                            {!loading && !error && buckets.length === 0 && (
                                <div className='px-4 py-8 text-center text-xs text-muted-foreground'>
                                    <p>No buckets found</p>
                                </div>
                            )}

                            {/* Buckets Tree */}
                            {!loading && !error && buckets.length > 0 && (
                                <>
                                    {buckets.map((bucket) => {
                                        const isActive = currentBucketName === bucket.name;
                                        return (
                                            <SidebarMenuItem key={bucket.name}>
                                                <SidebarMenuButton
                                                    isActive={isActive}
                                                    render={
                                                        <Link
                                                            to='/$connectionId/buckets/$bucketName'
                                                            params={{
                                                                connectionId: connectionId,
                                                                bucketName: bucket.name,
                                                            }}
                                                            className='flex w-full items-center gap-2'
                                                        >
                                                            <FolderOpen className='size-4 shrink-0' />
                                                            <span className='truncate'>{bucket.name}</span>
                                                        </Link>
                                                    }
                                                />
                                            </SidebarMenuItem>
                                        );
                                    })}
                                </>
                            )}
                        </SidebarMenu>
                    </SidebarGroup>
                )}
            </SidebarContent>

            <SidebarFooter>
                {connectionId && connection && (
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <DropdownMenu>
                                <DropdownMenuTrigger className='w-full'>
                                    <Button
                                        variant='outline'
                                        className='flex h-12 w-full items-center gap-2 overflow-hidden rounded-md px-2 text-left text-sm ring-sidebar-ring transition-[width,height,padding] outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground'
                                    >
                                        <div className='flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary/10'>
                                            {getProviderLogo(connection.provider) ? (
                                                <img
                                                    src={getProviderLogo(connection.provider)}
                                                    alt={PROVIDER_CONFIG[connection.provider]?.label || connection.provider}
                                                    className='size-5 object-contain'
                                                />
                                            ) : (
                                                <HardDrive className='size-4' />
                                            )}
                                        </div>
                                        <div className='grid flex-1 text-left text-sm leading-tight'>
                                            <span className='flex items-center gap-1.5 truncate font-semibold'>
                                                {connection.name}
                                                {connection.profile && connection.profile !== 'NONE' && (
                                                    <span
                                                        className={cn(
                                                            'inline-flex items-center rounded px-1 py-0.5 text-[10px] leading-none font-medium',
                                                            getProfileInfo(connection.profile).bgColor,
                                                            getProfileInfo(connection.profile).color,
                                                            'border',
                                                            getProfileInfo(connection.profile).borderColor,
                                                        )}
                                                    >
                                                        {getProfileInfo(connection.profile).label}
                                                    </span>
                                                )}
                                            </span>
                                            <span className='truncate text-xs'>{PROVIDER_CONFIG[connection.provider]?.label || connection.provider}</span>
                                        </div>
                                        <ChevronsUpDown className='ml-auto size-4' />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                    className='w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg'
                                    side={isMobile ? 'bottom' : 'top'}
                                    align='end'
                                    sideOffset={4}
                                >
                                    <DropdownMenuGroup>
                                        <DropdownMenuLabel className='p-0 font-normal'>
                                            <div className='flex items-center gap-2 px-1 py-1.5 text-left text-sm'>
                                                <div className='flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary/10'>
                                                    {getProviderLogo(connection.provider) ? (
                                                        <img
                                                            src={getProviderLogo(connection.provider)}
                                                            alt={PROVIDER_CONFIG[connection.provider]?.label || connection.provider}
                                                            className='size-5 object-contain'
                                                        />
                                                    ) : (
                                                        <HardDrive className='size-4' />
                                                    )}
                                                </div>
                                                <div className='grid flex-1 text-left text-sm leading-tight'>
                                                    <span className='flex items-center gap-1.5 truncate font-semibold'>
                                                        {connection.name}
                                                        {connection.profile && connection.profile !== 'NONE' && (
                                                            <span
                                                                className={cn(
                                                                    'inline-flex items-center rounded px-1 py-0.5 text-[10px] leading-none font-medium',
                                                                    getProfileInfo(connection.profile).bgColor,
                                                                    getProfileInfo(connection.profile).color,
                                                                    'border',
                                                                    getProfileInfo(connection.profile).borderColor,
                                                                )}
                                                            >
                                                                {getProfileInfo(connection.profile).label}
                                                            </span>
                                                        )}
                                                    </span>
                                                    <span className='truncate text-xs'>
                                                        {PROVIDER_CONFIG[connection.provider]?.label || connection.provider}
                                                    </span>
                                                </div>
                                            </div>
                                        </DropdownMenuLabel>
                                    </DropdownMenuGroup>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuGroup>
                                        <DropdownMenuItem onClick={handleUpdateConnection}>
                                            <Edit2 />
                                            Update Connection
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => setShowDeleteDialog(true)} className='text-destructive focus:text-destructive'>
                                            <Trash2 />
                                            Delete Connection
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={handleCloseConnection}>
                                            <LogOut />
                                            Close Connection
                                        </DropdownMenuItem>
                                    </DropdownMenuGroup>
                                    <DropdownMenuSeparator />
                                    {connections.filter((c) => c.id !== connectionId).length > 0 && (
                                        <>
                                            <DropdownMenuGroup>
                                                <DropdownMenuLabel className='text-xs text-muted-foreground'>Switch Connection</DropdownMenuLabel>
                                                {connections
                                                    .filter((c) => c.id !== connectionId)
                                                    .map((conn) => (
                                                        <DropdownMenuItem
                                                            key={conn.id}
                                                            onClick={async () => {
                                                                await saveActiveConnection(conn.id);
                                                                navigate({
                                                                    to: '/$connectionId/buckets',
                                                                    params: { connectionId: conn.id },
                                                                });
                                                            }}
                                                        >
                                                            <div className='flex items-center gap-2'>
                                                                <div className='flex aspect-square size-4 items-center justify-center'>
                                                                    {getProviderLogo(conn.provider) ? (
                                                                        <img
                                                                            src={getProviderLogo(conn.provider)}
                                                                            alt={PROVIDER_CONFIG[conn.provider]?.label || conn.provider}
                                                                            className='size-4 object-contain'
                                                                        />
                                                                    ) : (
                                                                        <HardDrive className='size-3' />
                                                                    )}
                                                                </div>
                                                                <div className='flex flex-col'>
                                                                    <span className='flex items-center gap-1.5 text-sm'>
                                                                        {conn.name}
                                                                        {conn.profile && conn.profile !== 'NONE' && (
                                                                            <span
                                                                                className={cn(
                                                                                    'inline-flex items-center rounded px-1 py-0.5 text-[10px] leading-none font-medium',
                                                                                    getProfileInfo(conn.profile).bgColor,
                                                                                    getProfileInfo(conn.profile).color,
                                                                                    'border',
                                                                                    getProfileInfo(conn.profile).borderColor,
                                                                                )}
                                                                            >
                                                                                {getProfileInfo(conn.profile).label}
                                                                            </span>
                                                                        )}
                                                                    </span>
                                                                    <span className='text-xs text-muted-foreground'>
                                                                        {PROVIDER_CONFIG[conn.provider]?.label || conn.provider}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </DropdownMenuItem>
                                                    ))}
                                            </DropdownMenuGroup>
                                            <DropdownMenuSeparator />
                                        </>
                                    )}
                                    <DropdownMenuGroup>
                                        <DropdownMenuSub>
                                            <DropdownMenuSubTrigger>
                                                <PaletteIcon />
                                                Theme
                                            </DropdownMenuSubTrigger>
                                            <DropdownMenuPortal>
                                                <DropdownMenuSubContent>
                                                    <DropdownMenuGroup>
                                                        <DropdownMenuRadioGroup
                                                            value={theme}
                                                            onValueChange={(value) => setTheme(value as 'light' | 'dark' | 'system')}
                                                        >
                                                            <DropdownMenuRadioItem value='light'>
                                                                <SunIcon />
                                                                Light
                                                            </DropdownMenuRadioItem>
                                                            <DropdownMenuRadioItem value='dark'>
                                                                <MoonIcon />
                                                                Dark
                                                            </DropdownMenuRadioItem>
                                                            <DropdownMenuRadioItem value='system'>
                                                                <MonitorIcon />
                                                                System
                                                            </DropdownMenuRadioItem>
                                                        </DropdownMenuRadioGroup>
                                                    </DropdownMenuGroup>
                                                </DropdownMenuSubContent>
                                            </DropdownMenuPortal>
                                        </DropdownMenuSub>
                                        <DropdownMenuItem onClick={() => navigate({ to: '/settings' })} data-testid='sidebar-settings-link'>
                                            <Settings />
                                            Settings
                                        </DropdownMenuItem>
                                    </DropdownMenuGroup>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </SidebarMenuItem>
                    </SidebarMenu>
                )}
            </SidebarFooter>
            <SidebarRail />

            {/* Create Bucket Dialog */}
            {connectionId && (
                <CreateBucketDialog
                    isOpen={showCreateDialog}
                    connectionId={connectionId}
                    onClose={() => setShowCreateDialog(false)}
                    onCreateBucket={handleCreateBucket}
                />
            )}

            {/* Global Search Dialog */}
            {connectionId && <GlobalSearchDialog isOpen={showSearchDialog} connectionId={connectionId} onClose={() => setShowSearchDialog(false)} />}

            {/* Delete Connection Dialog */}
            <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Connection</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete the connection <strong>"{connection?.name}"</strong>?
                            <br />
                            <span className='text-destructive'>This action cannot be undone.</span>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteConnection}>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Sidebar>
    );
}
