import { Link, useParams } from '@tanstack/react-router';
import { HardDrive, FolderOpen, Settings, ArrowLeft, Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import type { CreateBucketInput } from '@/types';

import { CreateBucketDialog } from '@/components/create-bucket-dialog';
import { Button } from '@/components/ui/button';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarRail,
} from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { useBuckets, useCreateBucket } from '@/hooks/queries';
import { getConnections } from '@/lib/route-guards';

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
    const params = useParams({ strict: false });

    // Extract connectionId from params (works for both bucket list and bucket view routes)
    const connectionId = (params as { connectionId?: string }).connectionId;

    // Get the current bucket name if we're on a bucket view page
    const currentBucketName = (params as { bucketName?: string }).bucketName;

    const [showCreateDialog, setShowCreateDialog] = useState(false);

    // Get connection info
    const connection = connectionId ? getConnections().find((c) => c.id === connectionId) : null;

    // Fetch buckets using TanStack Query
    const { data: buckets = [], isLoading: loading, error, refetch: fetchBuckets } = useBuckets(connectionId);

    // Create bucket mutation
    const createBucketMutation = useCreateBucket();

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

    return (
        <Sidebar variant='floating' collapsible='icon' {...props}>
            {/* Header: Branding + Connection + Back */}
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size='lg' asChild>
                            <div className=''>
                                <div className=''>
                                    <div className=''>
                                        <HardDrive className='size-4' />
                                    </div>
                                    <div className=''>
                                        <span className='font-semibold'>Obj</span>
                                        <span className=''>S3 Storage Manager</span>
                                    </div>
                                </div>

                                {/* Connection info + Back button */}
                                {connection && (
                                    <div className=''>
                                        <div className=''>
                                            <span className=''>{connection.name}</span>
                                            <span className=''>{connection.provider}</span>
                                        </div>
                                        <Link to='/'>
                                            <Button variant='ghost' size='sm' className=''>
                                                <ArrowLeft className='size-3' />
                                            </Button>
                                        </Link>
                                    </div>
                                )}
                            </div>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            {/* Content: Actions + Bucket List */}
            <SidebarContent>
                {/* Action Buttons */}
                <SidebarGroup>
                    <SidebarGroupLabel>Actions</SidebarGroupLabel>
                    <SidebarGroupContent>
                        <div className=''>
                            <Button size='sm' onClick={() => setShowCreateDialog(true)} className='flex-1' disabled={!connectionId}>
                                <Plus className='' />
                                Create
                            </Button>
                            <Button size='sm' variant='outline' onClick={() => fetchBuckets()} disabled={!connectionId || loading}>
                                <RefreshCw className={` ${loading ? 'animate-spin' : ''}`} />
                            </Button>
                        </div>
                    </SidebarGroupContent>
                </SidebarGroup>

                {/* Bucket List */}
                <SidebarGroup>
                    <SidebarGroupLabel>Buckets</SidebarGroupLabel>
                    <SidebarGroupContent>
                        {loading && (
                            // Skeleton loaders
                            <div className=''>
                                <Skeleton className='' />
                                <Skeleton className='' />
                                <Skeleton className='' />
                                <Skeleton className='' />
                            </div>
                        )}

                        {error && !loading && (
                            <div className=''>
                                <p className=''>{error instanceof Error ? error.message : String(error)}</p>
                                <Button size='sm' variant='outline' onClick={() => fetchBuckets()} className='w-full'>
                                    <RefreshCw className='' />
                                    Retry
                                </Button>
                            </div>
                        )}

                        {!loading && !error && buckets.length === 0 && (
                            <div className=''>
                                <p className=''>No buckets found</p>
                                <Button size='sm' variant='outline' onClick={() => setShowCreateDialog(true)} className='mt-2'>
                                    <Plus className='' />
                                    Create your first bucket
                                </Button>
                            </div>
                        )}

                        {!loading && !error && buckets.length > 0 && (
                            <SidebarMenu>
                                {buckets.map((bucket) => {
                                    const isActive = currentBucketName === bucket.name;
                                    return (
                                        <SidebarMenuItem key={bucket.name}>
                                            <SidebarMenuButton asChild isActive={isActive} tooltip={bucket.name}>
                                                <Link
                                                    to='/$connectionId/buckets/$bucketName'
                                                    params={{
                                                        connectionId: connectionId!,
                                                        bucketName: bucket.name,
                                                    }}
                                                >
                                                    <FolderOpen className='size-4' />
                                                    <span className='truncate'>{bucket.name}</span>
                                                </Link>
                                            </SidebarMenuButton>
                                        </SidebarMenuItem>
                                    );
                                })}
                            </SidebarMenu>
                        )}
                    </SidebarGroupContent>
                </SidebarGroup>
            </SidebarContent>

            {/* Footer: Settings */}
            <SidebarFooter>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton asChild tooltip='Settings'>
                            <button
                                type='button'
                                onClick={() => {
                                    // Settings functionality can be added later
                                    console.log('Settings clicked');
                                    toast.info('Settings', {
                                        description: 'Settings panel coming soon',
                                    });
                                }}
                            >
                                <Settings className='size-4' />
                                <span>Settings</span>
                            </button>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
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
        </Sidebar>
    );
}
