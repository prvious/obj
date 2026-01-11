import { Plus, Search, Database } from 'lucide-react';
import { useState, useMemo } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ItemGroup, ItemSeparator } from '@/components/ui/item';

import type { S3ConnectionSanitized } from '../../types/connection';

import { ConnectionItem, ConnectionAction } from './connection-item';

interface FilterConfig {
    searchText: string;
}

interface ConnectionListProps {
    connections: S3ConnectionSanitized[];
    loading?: boolean;
    error?: string | null;
    onConnectionAction?: (connection: S3ConnectionSanitized, action: ConnectionAction) => void;
    onAddNew?: () => void;
}

export function ConnectionList({ connections, loading = false, error = null, onConnectionAction, onAddNew }: ConnectionListProps) {
    const [filterConfig, setFilterConfig] = useState<FilterConfig>({
        searchText: '',
    });

    const filteredConnections = useMemo(() => {
        if (!filterConfig.searchText) {
            return connections;
        }

        const searchLower = filterConfig.searchText.toLowerCase();
        return connections.filter(
            (conn) =>
                conn.name.toLowerCase().includes(searchLower) ||
                conn.endpoint.toLowerCase().includes(searchLower) ||
                conn.region.toLowerCase().includes(searchLower),
        );
    }, [connections, filterConfig]);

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
            {/* Header */}
            <div className='flex shrink-0 items-center justify-between border-b px-6 py-4'>
                <div>
                    <h1 className='text-lg font-semibold'>Connections</h1>
                    {connections.length > 0 && (
                        <p className='text-sm text-muted-foreground'>
                            {connections.length} {connections.length === 1 ? 'connection' : 'connections'}
                        </p>
                    )}
                </div>
                {onAddNew && (
                    <Button onClick={onAddNew} size='sm' data-testid='add-connection-btn'>
                        <Plus className='size-4' />
                        Add
                    </Button>
                )}
            </div>

            {/* Search */}
            {connections.length > 0 && (
                <div className='shrink-0 border-b px-6 py-3'>
                    <div className='relative'>
                        <Search className='absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground' />
                        <Input
                            type='text'
                            placeholder='Search connections...'
                            value={filterConfig.searchText}
                            onChange={(e) =>
                                setFilterConfig({
                                    searchText: e.target.value,
                                })
                            }
                            className='h-9 pl-9'
                            aria-label='Search connections'
                            data-testid='connection-search-input'
                        />
                    </div>
                </div>
            )}

            {/* List */}
            <div className='flex-1 overflow-y-auto'>
                {filteredConnections.length === 0 ? (
                    <div className='flex h-full items-center justify-center p-8'>
                        <div className='flex flex-col items-center gap-4 text-center'>
                            {filterConfig.searchText ? (
                                <>
                                    <Search className='size-12 text-muted-foreground/50' />
                                    <div className='space-y-2'>
                                        <p className='text-sm font-medium'>No matches found</p>
                                        <p className='text-sm text-muted-foreground'>Try a different search term</p>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <Database className='size-12 text-muted-foreground/50' />
                                    <div className='space-y-2'>
                                        <p className='text-sm font-medium'>No connections yet</p>
                                        <p className='text-sm text-muted-foreground'>Add your first S3 storage connection to get started</p>
                                    </div>
                                    {onAddNew && (
                                        <Button onClick={onAddNew} size='sm' data-testid='add-first-connection-btn' className='mt-2'>
                                            <Plus className='size-4' />
                                            Add Connection
                                        </Button>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                ) : (
                    <ItemGroup className='gap-0 p-2'>
                        {filteredConnections.map((connection, index) => (
                            <>
                                {index > 0 && <ItemSeparator key={`sep-${connection.id}`} />}
                                <ConnectionItem key={connection.id} connection={connection} onAction={(action) => onConnectionAction?.(connection, action)} />
                            </>
                        ))}
                    </ItemGroup>
                )}
            </div>
        </div>
    );
}
