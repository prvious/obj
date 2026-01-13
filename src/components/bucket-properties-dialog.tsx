import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Check, Copy, Lock, Tag, MapPin, Calendar, History, AlertCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import type { GetBucketPropertiesInput, GetBucketPropertiesResponse, S3Bucket } from '@/types';

interface BucketPropertiesDialogProps {
    isOpen: boolean;
    bucket: S3Bucket | null;
    connectionId: string;
    onClose: () => void;
}

export function BucketPropertiesDialog({ isOpen, bucket, connectionId, onClose }: BucketPropertiesDialogProps) {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [properties, setProperties] = useState<GetBucketPropertiesResponse | null>(null);
    const [copiedField, setCopiedField] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen && bucket) {
            fetchProperties();
        } else {
            setProperties(null);
            setError(null);
        }
    }, [isOpen, bucket]);

    const fetchProperties = async () => {
        if (!bucket) return;

        setIsLoading(true);
        setError(null);

        try {
            const input: GetBucketPropertiesInput = {
                bucketName: bucket.name,
                connectionId,
            };

            const response = await invoke<GetBucketPropertiesResponse>('get_bucket_properties', { input });

            // Merge with bucket data for createdAt
            setProperties({
                ...response,
                createdAt: response.createdAt || bucket.createdAt,
            });
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            setError(errorMessage);
        } finally {
            setIsLoading(false);
        }
    };

    const handleCopyToClipboard = async (value: string, fieldName: string) => {
        try {
            await navigator.clipboard.writeText(value);
            setCopiedField(fieldName);
            toast.success(`${fieldName} copied to clipboard`);
            setTimeout(() => setCopiedField(null), 2000);
        } catch {
            toast.error('Failed to copy to clipboard');
        }
    };

    const getVersioningBadge = () => {
        if (!properties) return null;

        switch (properties.versioning) {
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
                return <Badge variant='outline'>Disabled</Badge>;
        }
    };

    const getEncryptionBadge = () => {
        if (!properties) return null;

        if (properties.encryption.enabled) {
            return (
                <Badge variant='default' className='bg-blue-500/10 text-blue-600 dark:text-blue-400'>
                    {properties.encryption.algorithm || 'Enabled'}
                </Badge>
            );
        }
        return <Badge variant='outline'>Not configured</Badge>;
    };

    const formatDate = (dateString: string | undefined) => {
        if (!dateString) return 'Unknown';
        try {
            return new Date(dateString).toLocaleString();
        } catch {
            return dateString;
        }
    };

    const handleOpenChange = (open: boolean) => {
        if (!open) {
            onClose();
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogContent className='sm:max-w-[500px]' data-testid='bucket-properties-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>Bucket Properties</DialogTitle>
                    <DialogDescription>{bucket?.name || 'Loading...'}</DialogDescription>
                </DialogHeader>

                {isLoading ? (
                    <div className='flex h-[300px] items-center justify-center'>
                        <div className='flex flex-col items-center gap-3'>
                            <Loader2 className='size-8 animate-spin text-primary' />
                            <span className='text-sm text-muted-foreground'>Loading bucket properties...</span>
                        </div>
                    </div>
                ) : error ? (
                    <div className='flex h-[300px] items-center justify-center'>
                        <div className='flex flex-col items-center gap-3 text-center'>
                            <AlertCircle className='size-8 text-destructive' />
                            <div className='space-y-1'>
                                <p className='font-medium text-destructive'>Failed to load properties</p>
                                <p className='text-sm text-muted-foreground'>{error}</p>
                            </div>
                            <Button variant='outline' size='sm' onClick={fetchProperties}>
                                Try again
                            </Button>
                        </div>
                    </div>
                ) : properties ? (
                    <div className='space-y-4'>
                        {/* Bucket Name */}
                        <PropertyRow
                            icon={<Copy className='size-4' />}
                            label='Bucket Name'
                            value={properties.bucketName}
                            copyable
                            onCopy={() => handleCopyToClipboard(properties.bucketName, 'Bucket name')}
                            copied={copiedField === 'Bucket name'}
                        />

                        <Separator />

                        {/* Region */}
                        <PropertyRow
                            icon={<MapPin className='size-4' />}
                            label='Region'
                            value={properties.region || 'Unknown'}
                            copyable={!!properties.region}
                            onCopy={() => properties.region && handleCopyToClipboard(properties.region, 'Region')}
                            copied={copiedField === 'Region'}
                        />

                        {/* Creation Date */}
                        <PropertyRow icon={<Calendar className='size-4' />} label='Created' value={formatDate(properties.createdAt)} />

                        <Separator />

                        {/* Versioning */}
                        <div className='flex items-center justify-between'>
                            <div className='flex items-center gap-2'>
                                <History className='size-4 text-muted-foreground' />
                                <span className='text-sm font-medium'>Versioning</span>
                            </div>
                            {getVersioningBadge()}
                        </div>

                        {/* Encryption */}
                        <div className='flex items-center justify-between'>
                            <div className='flex items-center gap-2'>
                                <Lock className='size-4 text-muted-foreground' />
                                <span className='text-sm font-medium'>Encryption</span>
                            </div>
                            <div className='flex items-center gap-2'>
                                {getEncryptionBadge()}
                                {properties.encryption.kmsKeyId && <span className='text-xs text-muted-foreground'>(KMS)</span>}
                            </div>
                        </div>

                        <Separator />

                        {/* Tags */}
                        <div className='space-y-2'>
                            <div className='flex items-center gap-2'>
                                <Tag className='size-4 text-muted-foreground' />
                                <span className='text-sm font-medium'>Tags</span>
                                <Badge variant='secondary' className='ml-auto'>
                                    {properties.tags.length}
                                </Badge>
                            </div>
                            {properties.tags.length > 0 ? (
                                <div className='ml-6 max-h-[150px] space-y-1 overflow-y-auto rounded-md border bg-muted/30 p-2'>
                                    {properties.tags.map((tag, index) => (
                                        <div key={index} className='flex items-center justify-between text-sm'>
                                            <span className='font-mono text-muted-foreground'>{tag.key}</span>
                                            <span className='font-mono'>{tag.value}</span>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className='ml-6 text-sm text-muted-foreground'>No tags configured</p>
                            )}
                        </div>
                    </div>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}

interface PropertyRowProps {
    icon: React.ReactNode;
    label: string;
    value: string;
    copyable?: boolean;
    onCopy?: () => void;
    copied?: boolean;
}

function PropertyRow({ icon, label, value, copyable, onCopy, copied }: PropertyRowProps) {
    return (
        <div className='flex items-center justify-between'>
            <div className='flex items-center gap-2'>
                <span className='text-muted-foreground'>{icon}</span>
                <span className='text-sm font-medium'>{label}</span>
            </div>
            <div className='flex items-center gap-2'>
                <span className='text-sm text-muted-foreground'>{value}</span>
                {copyable && onCopy && (
                    <Button variant='ghost' size='icon' className='size-6' onClick={onCopy} title='Copy to clipboard'>
                        {copied ? <Check className='size-3 text-green-500' /> : <Copy className='size-3' />}
                    </Button>
                )}
            </div>
        </div>
    );
}
