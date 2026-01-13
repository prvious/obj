import { Database, Search } from 'lucide-react';
import { useMemo } from 'react';

import { EmptyState } from '@/components/empty-state';
import { ItemGroup } from '@/components/ui/item';

import type { S3ConnectionSanitized } from '../../types/connection';

import { ConnectionItem, ConnectionAction } from './connection-item';

interface ConnectionListProps {
    connections: S3ConnectionSanitized[];
    loading?: boolean;
    error?: string | null;
    onConnectionAction?: (connection: S3ConnectionSanitized, action: ConnectionAction) => void;
    onAddNew?: () => void;
    searchText?: string;
}

export function ConnectionList({ connections, loading = false, error = null, onConnectionAction, onAddNew, searchText = '' }: ConnectionListProps) {
    const filteredConnections = useMemo(() => {
        if (!searchText) {
            return connections;
        }

        const searchLower = searchText.toLowerCase();
        return connections.filter(
            (conn) =>
                conn.name.toLowerCase().includes(searchLower) ||
                conn.endpoint.toLowerCase().includes(searchLower) ||
                conn.region.toLowerCase().includes(searchLower),
        );
    }, [connections, searchText]);

    if (loading) {
        return (
            <div className='flex h-full items-center justify-center p-8'>
                <div className='flex items-center gap-3 text-muted-foreground'>
                    <Database className='size-5 animate-pulse' />
                    <span className='text-sm'>Loading connections...</span>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className='flex h-full items-center justify-center p-8'>
                <div className='flex flex-col items-center gap-3 text-center'>
                    <span className='text-2xl'>⚠️</span>
                    <div className='space-y-1'>
                        <p className='text-sm font-medium'>Error Loading Connections</p>
                        <p className='text-sm text-muted-foreground'>{error}</p>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className='flex h-full flex-col' data-testid='connection-list'>
            {/* List */}
            <div className='flex-1 overflow-y-auto'>
                {filteredConnections.length === 0 ? (
                    searchText ? (
                        <EmptyState
                            variant='no-results'
                            icon={Search}
                            title='No matches found'
                            description='Try a different search term to find your connections.'
                            tips={undefined}
                            data-testid='connection-search-empty-state'
                        />
                    ) : (
                        <EmptyState
                            variant='no-connections'
                            action={onAddNew ? { label: 'Add Connection', onClick: onAddNew } : undefined}
                            data-testid='add-first-connection-btn'
                        />
                    )
                ) : (
                    <ItemGroup className='gap-4 p-4'>
                        {filteredConnections.map((connection) => (
                            <ConnectionItem key={connection.id} connection={connection} onAction={(action) => onConnectionAction?.(connection, action)} />
                        ))}
                    </ItemGroup>
                )}
            </div>
        </div>
    );
}
