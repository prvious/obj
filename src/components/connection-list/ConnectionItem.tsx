import { Cloud, Trash2, Pencil, Server, MapPin, Link as LinkIcon, Flame, Database, ArrowRight } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

import type { S3ConnectionSanitized, S3Provider } from '../../types/connection';

export type ConnectionAction = 'edit' | 'delete' | 'connect';

interface ConnectionItemProps {
    connection: S3ConnectionSanitized;
    viewMode: 'list' | 'grid';
    onAction?: (action: ConnectionAction) => void;
}

const PROVIDER_ICONS: Record<S3Provider, React.ElementType> = {
    AWS_S3: Cloud,
    MINIO: Database,
    WASABI: Server,
    DIGITALOCEAN_SPACES: Cloud,
    BACKBLAZE: Flame,
    CUSTOM: Server,
};

const PROVIDER_LABELS: Record<S3Provider, string> = {
    AWS_S3: 'Amazon S3',
    MINIO: 'MinIO',
    WASABI: 'Wasabi',
    DIGITALOCEAN_SPACES: 'DigitalOcean Spaces',
    BACKBLAZE: 'Backblaze B2',
    CUSTOM: 'Custom S3',
};

export function ConnectionItem({ connection, onAction }: ConnectionItemProps) {
    const ProviderIcon = PROVIDER_ICONS[connection.provider];
    const providerLabel = PROVIDER_LABELS[connection.provider];

    return (
        <Card className='' data-testid='connection-item'>
            <div className='' />

            <CardContent className='p-6'>
                <div className=''>
                    <div className=''>
                        <div className=''>
                            <ProviderIcon className='' />
                        </div>

                        <div className=''>
                            <div className='space-y-1.5'>
                                <div className=''>
                                    <h3 className=''>{connection.name}</h3>
                                </div>
                                <Badge variant='outline' className='font-normal'>
                                    {providerLabel}
                                </Badge>
                            </div>

                            <div className=''>
                                <div className=''>
                                    <MapPin className='' />
                                    <span className='truncate'>{connection.region}</span>
                                </div>
                                <div className=''>
                                    <LinkIcon className='' />
                                    <span className='' title={connection.endpoint}>
                                        {connection.endpoint}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className=''>
                        <Button
                            variant='ghost'
                            size='icon'
                            onClick={() => onAction?.('edit')}
                            title='Edit connection'
                            aria-label={`Edit ${connection.name}`}
                            data-testid='connection-edit-btn'
                            className=''
                        >
                            <Pencil className='' />
                        </Button>
                        <Button
                            variant='ghost'
                            size='icon'
                            onClick={() => onAction?.('delete')}
                            title='Delete connection'
                            aria-label={`Delete ${connection.name}`}
                            data-testid='connection-delete-btn'
                            className=''
                        >
                            <Trash2 className='' />
                        </Button>
                    </div>
                </div>

                <Separator className='my-4' />

                <div className=''>
                    <div className=''>
                        <div className='' />
                        <span>Ready to connect</span>
                    </div>

                    <Button
                        variant='default'
                        size='sm'
                        onClick={() => onAction?.('connect')}
                        className=''
                        title='Connect'
                        aria-label={`Connect to ${connection.name}`}
                        data-testid='connection-connect-btn'
                    >
                        <Server className='' />
                        Connect
                        <ArrowRight className='' />
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
