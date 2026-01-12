import { useMemo } from 'react';

import type { S3ConnectionSanitized, S3Provider } from '@/types/connection';

import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface ConnectionSelectorProps {
    connections: S3ConnectionSanitized[];
    activeConnection: S3ConnectionSanitized | null;
    onConnectionChange: (connection: S3ConnectionSanitized | null) => void;
    disabled?: boolean;
}

const PROVIDER_ICONS: Record<S3Provider, string> = {
    AWS_S3: '☁️',
    MINIO: '🦩',
    WASABI: '🌿',
    DIGITALOCEAN_SPACES: '🌊',
    BACKBLAZE: '🔥',
    CLOUDFLARE_R2: '🟠',
    CUSTOM: '⚙️',
};

const PROVIDER_LABELS: Record<S3Provider, string> = {
    AWS_S3: 'Amazon S3',
    MINIO: 'MinIO',
    WASABI: 'Wasabi',
    DIGITALOCEAN_SPACES: 'DigitalOcean Spaces',
    BACKBLAZE: 'Backblaze B2',
    CLOUDFLARE_R2: 'Cloudflare R2',
    CUSTOM: 'Custom S3',
};

export function ConnectionSelector({ connections, activeConnection, onConnectionChange, disabled = false }: ConnectionSelectorProps) {
    const isConnected = activeConnection !== null;

    const connectionOptions = useMemo(() => {
        return connections.map((conn) => ({
            id: conn.id,
            name: conn.name,
            provider: conn.provider,
            providerLabel: PROVIDER_LABELS[conn.provider],
            providerIcon: PROVIDER_ICONS[conn.provider],
            region: conn.region,
        }));
    }, [connections]);

    const handleSelectionChange = (selectedId: string | null) => {
        if (!selectedId || selectedId === '') {
            onConnectionChange(null);
        } else {
            const selectedConnection = connections.find((conn) => conn.id === selectedId);
            if (selectedConnection) {
                onConnectionChange(selectedConnection);
            }
        }
    };

    const handleDisconnect = () => {
        onConnectionChange(null);
    };

    return (
        <div className='' data-testid='connection-selector'>
            <div className=''>
                <span className={cn('', isConnected ? '' : '')} title={isConnected ? 'Connected' : 'Disconnected'} data-testid='connection-status-indicator' />
                <span className='' data-testid='connection-status-label'>
                    {isConnected ? 'Connected' : 'Not connected'}
                </span>
            </div>

            <div className=''>
                <Select value={activeConnection?.id || ''} onValueChange={handleSelectionChange} disabled={disabled || connections.length === 0}>
                    <SelectTrigger className='' aria-label='Select S3 connection' data-testid='connection-selector-dropdown'>
                        <SelectValue>{connections.length === 0 ? 'No connections available' : 'Select a connection...'}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                        {connectionOptions.map((option) => (
                            <SelectItem key={option.id} value={option.id}>
                                {option.providerIcon} {option.name} ({option.providerLabel} - {option.region})
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                {isConnected && (
                    <Button
                        variant='outline'
                        size='sm'
                        onClick={handleDisconnect}
                        disabled={disabled}
                        title='Disconnect from current connection'
                        aria-label='Disconnect'
                        data-testid='connection-selector-disconnect'
                        className={cn('', '', 'whitespace-nowrap')}
                    >
                        Disconnect
                    </Button>
                )}
            </div>

            {isConnected && activeConnection && (
                <div className='' data-testid='connection-selector-details'>
                    <span className=''>
                        <span className=''>Endpoint:</span>
                        <span className='' title={activeConnection.endpoint}>
                            {activeConnection.endpoint}
                        </span>
                    </span>
                    <span className=''>
                        <span className=''>Region:</span>
                        <span className=''>{activeConnection.region}</span>
                    </span>
                </div>
            )}
        </div>
    );
}
