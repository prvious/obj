import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { History, AlertCircle, Loader2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import type {
    GetBucketVersioningInput,
    GetBucketVersioningResponse,
    PutBucketVersioningInput,
    PutBucketVersioningResponse,
    S3Bucket,
    VersioningStatus,
} from '@/types';

interface BucketVersioningDialogProps {
    isOpen: boolean;
    bucket: S3Bucket | null;
    connectionId: string;
    onClose: () => void;
    onVersioningChanged?: () => void;
}

export function BucketVersioningDialog({ isOpen, bucket, connectionId, onClose, onVersioningChanged }: BucketVersioningDialogProps) {
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [currentStatus, setCurrentStatus] = useState<VersioningStatus>('disabled');

    useEffect(() => {
        if (isOpen && bucket) {
            fetchVersioningStatus();
        } else {
            setCurrentStatus('disabled');
            setError(null);
        }
    }, [isOpen, bucket]);

    const fetchVersioningStatus = async () => {
        if (!bucket) return;

        setIsLoading(true);
        setError(null);

        try {
            const input: GetBucketVersioningInput = {
                bucketName: bucket.name,
                connectionId,
            };

            const response = await invoke<GetBucketVersioningResponse>('get_bucket_versioning', { input });
            setCurrentStatus(response.status);
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            setError(errorMessage);
        } finally {
            setIsLoading(false);
        }
    };

    const handleEnableVersioning = async () => {
        if (!bucket) return;

        setIsSaving(true);
        try {
            const input: PutBucketVersioningInput = {
                bucketName: bucket.name,
                connectionId,
                enable: true,
            };

            const response = await invoke<PutBucketVersioningResponse>('put_bucket_versioning', { input });
            setCurrentStatus(response.status);
            toast.success('Versioning enabled successfully');
            onVersioningChanged?.();
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            toast.error(`Failed to enable versioning: ${errorMessage}`);
        } finally {
            setIsSaving(false);
        }
    };

    const handleSuspendVersioning = async () => {
        if (!bucket) return;

        setIsSaving(true);
        try {
            const input: PutBucketVersioningInput = {
                bucketName: bucket.name,
                connectionId,
                enable: false,
            };

            const response = await invoke<PutBucketVersioningResponse>('put_bucket_versioning', { input });
            setCurrentStatus(response.status);
            toast.success('Versioning suspended successfully');
            onVersioningChanged?.();
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            toast.error(`Failed to suspend versioning: ${errorMessage}`);
        } finally {
            setIsSaving(false);
        }
    };

    const getStatusBadge = () => {
        switch (currentStatus) {
            case 'enabled':
                return (
                    <Badge variant='default' className='bg-green-500/10 text-green-600 dark:text-green-400'>
                        Enabled
                    </Badge>
                );
            case 'suspended':
                return (
                    <Badge variant='secondary' className='bg-yellow-500/10 text-yellow-600 dark:text-yellow-400'>
                        Suspended
                    </Badge>
                );
            case 'disabled':
            default:
                return <Badge variant='outline'>Never enabled</Badge>;
        }
    };

    const handleOpenChange = (open: boolean) => {
        if (!open) {
            onClose();
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogContent className='sm:max-w-[500px]' data-testid='bucket-versioning-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <History className='size-5' />
                        Bucket Versioning
                    </DialogTitle>
                    <DialogDescription>{bucket?.name || 'Loading...'}</DialogDescription>
                </DialogHeader>

                {isLoading ? (
                    <div className='flex h-[200px] items-center justify-center'>
                        <div className='flex flex-col items-center gap-3'>
                            <Loader2 className='size-8 animate-spin text-primary' />
                            <span className='text-sm text-muted-foreground'>Loading versioning status...</span>
                        </div>
                    </div>
                ) : error ? (
                    <div className='flex h-[200px] items-center justify-center'>
                        <div className='flex flex-col items-center gap-3 text-center'>
                            <AlertCircle className='size-8 text-destructive' />
                            <div className='space-y-1'>
                                <p className='font-medium text-destructive'>Failed to load versioning status</p>
                                <p className='text-sm text-muted-foreground'>{error}</p>
                            </div>
                            <Button variant='outline' size='sm' onClick={fetchVersioningStatus}>
                                Try again
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className='space-y-4'>
                        {/* Current Status */}
                        <div className='flex items-center justify-between rounded-lg border p-4'>
                            <div className='space-y-1'>
                                <p className='text-sm font-medium'>Current Status</p>
                                <p className='text-xs text-muted-foreground'>
                                    {currentStatus === 'enabled'
                                        ? 'All objects are versioned'
                                        : currentStatus === 'suspended'
                                          ? 'New objects are not versioned'
                                          : 'Versioning has never been enabled'}
                                </p>
                            </div>
                            {getStatusBadge()}
                        </div>

                        {/* Warning for suspended state */}
                        {currentStatus === 'suspended' && (
                            <Alert variant='default' className='border-yellow-500/50 bg-yellow-500/10'>
                                <AlertTriangle className='size-4 text-yellow-600' />
                                <AlertTitle className='text-yellow-600'>Versioning Suspended</AlertTitle>
                                <AlertDescription className='text-yellow-600/80'>
                                    Existing versions are preserved but new uploads will not create versions. You can re-enable versioning at any time.
                                </AlertDescription>
                            </Alert>
                        )}

                        {/* Info about versioning */}
                        <div className='rounded-lg bg-muted/50 p-4'>
                            <h4 className='mb-2 text-sm font-medium'>About Versioning</h4>
                            <ul className='space-y-1 text-xs text-muted-foreground'>
                                <li>• Versioning keeps multiple variants of an object in the same bucket</li>
                                <li>• You can restore previous versions of an object</li>
                                <li>• Once enabled, versioning cannot be disabled - only suspended</li>
                                <li>• Versioning may increase storage costs</li>
                            </ul>
                        </div>
                    </div>
                )}

                <DialogFooter className='gap-2 sm:gap-0'>
                    <Button variant='outline' onClick={onClose} disabled={isSaving}>
                        Close
                    </Button>
                    {!isLoading && !error && (
                        <>
                            {currentStatus === 'disabled' && (
                                <Button onClick={handleEnableVersioning} disabled={isSaving}>
                                    {isSaving ? (
                                        <>
                                            <Loader2 className='mr-2 size-4 animate-spin' />
                                            Enabling...
                                        </>
                                    ) : (
                                        'Enable Versioning'
                                    )}
                                </Button>
                            )}
                            {currentStatus === 'enabled' && (
                                <Button variant='secondary' onClick={handleSuspendVersioning} disabled={isSaving}>
                                    {isSaving ? (
                                        <>
                                            <Loader2 className='mr-2 size-4 animate-spin' />
                                            Suspending...
                                        </>
                                    ) : (
                                        'Suspend Versioning'
                                    )}
                                </Button>
                            )}
                            {currentStatus === 'suspended' && (
                                <Button onClick={handleEnableVersioning} disabled={isSaving}>
                                    {isSaving ? (
                                        <>
                                            <Loader2 className='mr-2 size-4 animate-spin' />
                                            Enabling...
                                        </>
                                    ) : (
                                        'Re-enable Versioning'
                                    )}
                                </Button>
                            )}
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
