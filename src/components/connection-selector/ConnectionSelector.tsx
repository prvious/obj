import { useMemo } from 'react';

import type { S3ConnectionSanitized, S3Provider } from '../../types/connection';

import './ConnectionSelector.css';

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
    CUSTOM: '⚙️',
};

const PROVIDER_LABELS: Record<S3Provider, string> = {
    AWS_S3: 'Amazon S3',
    MINIO: 'MinIO',
    WASABI: 'Wasabi',
    DIGITALOCEAN_SPACES: 'DigitalOcean Spaces',
    BACKBLAZE: 'Backblaze B2',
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

    const handleSelectionChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const selectedId = event.target.value;
        if (selectedId === '') {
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
        <div className='connection-selector' data-testid='connection-selector'>
            <div className='connection-selector-status'>
                <span
                    className={` ${isConnected ? 'status-connected' : 'status-disconnected'}`}
                    title={isConnected ? 'Connected' : 'Disconnected'}
                    data-testid='connection-status-indicator'
                />
                <span className='status-label' data-testid='connection-status-label'>
                    {isConnected ? 'Connected' : 'Not connected'}
                </span>
            </div>

            <div className='connection-selector-controls'>
                <select
                    className='connection-selector-dropdown'
                    value={activeConnection?.id || ''}
                    onChange={handleSelectionChange}
                    disabled={disabled || connections.length === 0}
                    aria-label='Select S3 connection'
                    data-testid='connection-selector-dropdown'
                >
                    <option value=''>{connections.length === 0 ? 'No connections available' : 'Select a connection...'}</option>
                    {connectionOptions.map((option) => (
                        <option key={option.id} value={option.id}>
                            {option.providerIcon} {option.name} ({option.providerLabel} - {option.region})
                        </option>
                    ))}
                </select>

                {isConnected && (
                    <button
                        className='connection-selector-disconnect'
                        onClick={handleDisconnect}
                        disabled={disabled}
                        title='Disconnect from current connection'
                        aria-label='Disconnect'
                        data-testid='connection-selector-disconnect'
                    >
                        Disconnect
                    </button>
                )}
            </div>

            {isConnected && activeConnection && (
                <div className='connection-selector-details' data-testid='connection-selector-details'>
                    <span className='connection-detail'>
                        <span className='detail-label'>Endpoint:</span>
                        <span className='detail-value' title={activeConnection.endpoint}>
                            {activeConnection.endpoint}
                        </span>
                    </span>
                    <span className='connection-detail'>
                        <span className='detail-label'>Region:</span>
                        <span className='detail-value'>{activeConnection.region}</span>
                    </span>
                </div>
            )}
        </div>
    );
}
