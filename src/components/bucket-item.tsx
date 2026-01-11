import { Database, FolderOpen, Settings, Copy, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

import type { S3Bucket, BucketViewMode, BucketAction } from '../types';

interface BucketItemProps {
    bucket: S3Bucket;
    viewMode: BucketViewMode;
    onAction?: (action: BucketAction) => void;
}

function formatBytes(bytes: number | undefined): string {
    if (bytes === undefined) return '—';
    if (bytes === 0) return '0 B';

    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const k = 1024;
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    const value = bytes / Math.pow(k, i);

    return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function formatDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}

export function BucketItem({ bucket, viewMode, onAction }: BucketItemProps) {
    const handleAction = (action: BucketAction) => {
        if (action === 'copy-name') {
            navigator.clipboard.writeText(bucket.name);
        }
        onAction?.(action);
    };

    if (viewMode === 'grid') {
        return (
            <Card className=''>
                <CardContent className=''>
                    <div className=''>
                        <div className=''>
                            <Database className='' />
                        </div>

                        <div className=''>
                            <div className='' title={bucket.name}>
                                {bucket.name}
                            </div>

                            <div className=''>
                                <div className=''>
                                    <span className='text-muted-foreground/60'>Created:</span>
                                    <span className='font-medium'>{formatDate(bucket.createdAt)}</span>
                                </div>

                                {bucket.region && (
                                    <Badge variant='secondary' className='text-xs'>
                                        {bucket.region}
                                    </Badge>
                                )}

                                {bucket.sizeBytes !== undefined && (
                                    <div className=''>
                                        <span className='text-muted-foreground/60'>Size:</span>
                                        <span className='font-medium'>{formatBytes(bucket.sizeBytes)}</span>
                                    </div>
                                )}

                                {bucket.objectCount !== undefined && (
                                    <div className=''>
                                        <span className='text-muted-foreground/60'>Objects:</span>
                                        <span className='font-medium'>{bucket.objectCount.toLocaleString()}</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className=''>
                        <Button
                            variant='default'
                            size='sm'
                            onClick={() => handleAction('open')}
                            title='Open bucket'
                            aria-label={`Open ${bucket.name}`}
                            className='text-xs'
                        >
                            <FolderOpen className='' />
                            Open
                        </Button>
                        <Button
                            variant='outline'
                            size='sm'
                            onClick={() => handleAction('properties')}
                            title='View properties'
                            aria-label={`View properties of ${bucket.name}`}
                            className='text-xs'
                        >
                            <Settings className='' />
                            Properties
                        </Button>
                        <Button
                            variant='outline'
                            size='sm'
                            onClick={() => handleAction('copy-name')}
                            title='Copy bucket name'
                            aria-label={`Copy name of ${bucket.name}`}
                            className='text-xs'
                        >
                            <Copy className='' />
                            Copy
                        </Button>
                        <Button
                            variant='outline'
                            size='sm'
                            onClick={() => handleAction('delete')}
                            title='Delete bucket'
                            aria-label={`Delete ${bucket.name}`}
                            className=''
                        >
                            <Trash2 className='' />
                            Delete
                        </Button>
                    </div>
                </CardContent>
            </Card>
        );
    }

    // List view
    return (
        <Card className=''>
            <CardContent className=''>
                <div className=''>
                    <Database className='' />
                </div>

                <div className=''>
                    <div className='' title={bucket.name}>
                        {bucket.name}
                    </div>

                    <div className=''>
                        <div className=''>
                            <span className='text-muted-foreground/60'>Created:</span>
                            <span className='font-medium'>{formatDate(bucket.createdAt)}</span>
                        </div>

                        {bucket.region && (
                            <div className=''>
                                <span className='text-muted-foreground/60'>Region:</span>
                                <Badge variant='secondary' className=''>
                                    {bucket.region}
                                </Badge>
                            </div>
                        )}

                        {bucket.sizeBytes !== undefined && (
                            <div className=''>
                                <span className='text-muted-foreground/60'>Size:</span>
                                <span className='font-medium'>{formatBytes(bucket.sizeBytes)}</span>
                            </div>
                        )}

                        {bucket.objectCount !== undefined && (
                            <div className=''>
                                <span className='text-muted-foreground/60'>Objects:</span>
                                <span className='font-medium'>{bucket.objectCount.toLocaleString()}</span>
                            </div>
                        )}
                    </div>
                </div>

                <div className=''>
                    <Button
                        variant='default'
                        size='sm'
                        onClick={() => handleAction('open')}
                        title='Open bucket'
                        aria-label={`Open ${bucket.name}`}
                        className='text-xs'
                    >
                        <FolderOpen className='' />
                        Open
                    </Button>
                    <Button
                        variant='outline'
                        size='sm'
                        onClick={() => handleAction('properties')}
                        title='View properties'
                        aria-label={`View properties of ${bucket.name}`}
                        className='text-xs'
                    >
                        <Settings className='' />
                        Properties
                    </Button>
                    <Button
                        variant='outline'
                        size='sm'
                        onClick={() => handleAction('copy-name')}
                        title='Copy bucket name'
                        aria-label={`Copy name of ${bucket.name}`}
                        className='text-xs'
                    >
                        <Copy className='' />
                        Copy
                    </Button>
                    <Button
                        variant='outline'
                        size='sm'
                        onClick={() => handleAction('delete')}
                        title='Delete bucket'
                        aria-label={`Delete ${bucket.name}`}
                        className=''
                    >
                        <Trash2 className='' />
                        Delete
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
