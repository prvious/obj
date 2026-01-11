import { Plus, Search, LayoutList, LayoutGrid, ArrowUpDown, Database } from 'lucide-react';
import { useState, useMemo } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';

import type { S3ConnectionSanitized, S3Provider } from '../../types/connection';

import { ConnectionItem, ConnectionAction } from './ConnectionItem';

type ViewMode = 'list' | 'grid';
type SortField = 'name' | 'provider' | 'region';
type SortDirection = 'asc' | 'desc';

interface SortConfig {
    field: SortField;
    direction: SortDirection;
}

interface FilterConfig {
    searchText: string;
    provider?: S3Provider;
}

interface ConnectionListProps {
    connections: S3ConnectionSanitized[];
    loading?: boolean;
    error?: string | null;
    onConnectionAction?: (connection: S3ConnectionSanitized, action: ConnectionAction) => void;
    onAddNew?: () => void;
}

const PROVIDER_LABELS: Record<S3Provider, string> = {
    AWS_S3: 'Amazon S3',
    MINIO: 'MinIO',
    WASABI: 'Wasabi',
    DIGITALOCEAN_SPACES: 'DigitalOcean Spaces',
    BACKBLAZE: 'Backblaze B2',
    CUSTOM: 'Custom S3',
};

export function ConnectionList({ connections, loading = false, error = null, onConnectionAction, onAddNew }: ConnectionListProps) {
    const [viewMode, setViewMode] = useState<ViewMode>('list');
    const [sortConfig, setSortConfig] = useState<SortConfig>({
        field: 'name',
        direction: 'asc',
    });
    const [filterConfig, setFilterConfig] = useState<FilterConfig>({
        searchText: '',
    });

    const filteredAndSortedConnections = useMemo(() => {
        let result = [...connections];

        if (filterConfig.searchText) {
            const searchLower = filterConfig.searchText.toLowerCase();
            result = result.filter(
                (conn) =>
                    conn.name.toLowerCase().includes(searchLower) ||
                    conn.endpoint.toLowerCase().includes(searchLower) ||
                    conn.region.toLowerCase().includes(searchLower),
            );
        }

        if (filterConfig.provider) {
            result = result.filter((conn) => conn.provider === filterConfig.provider);
        }

        result.sort((a, b) => {
            let comparison = 0;

            switch (sortConfig.field) {
                case 'name':
                    comparison = a.name.localeCompare(b.name);
                    break;
                case 'provider':
                    comparison = a.provider.localeCompare(b.provider);
                    break;
                case 'region':
                    comparison = a.region.localeCompare(b.region);
                    break;
            }

            return sortConfig.direction === 'asc' ? comparison : -comparison;
        });

        return result;
    }, [connections, filterConfig, sortConfig]);

    const uniqueProviders = useMemo(() => {
        const providers = new Set<S3Provider>();
        connections.forEach((conn) => {
            providers.add(conn.provider);
        });
        return Array.from(providers).sort();
    }, [connections]);

    if (loading) {
        return (
            <div className=''>
                <div className=''>
                    <div className='relative'>
                        <div className='' />
                        <Database className='' />
                    </div>
                    <div className=''>
                        <span className=''>Loading connections</span>
                        <span className=''>Please wait...</span>
                    </div>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className=''>
                <div className=''>
                    <div className=''>
                        <span className='text-2xl'>⚠</span>
                    </div>
                    <div className=''>
                        <span className=''>Error Loading Connections</span>
                        <span className=''>{error}</span>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className='' data-testid='connection-list'>
            <div className=''>
                <div className=''>
                    <div className='space-y-1'>
                        <h1 className=''>S3 Connections</h1>
                        <p className=''>
                            Manage your S3-compatible storage connections
                            {connections.length > 0 && ` · ${connections.length} ${connections.length === 1 ? 'connection' : 'connections'}`}
                        </p>
                    </div>
                    {onAddNew && (
                        <Button onClick={onAddNew} size='lg' data-testid='add-connection-btn' className='shadow-sm'>
                            <Plus className='' />
                            Add Connection
                        </Button>
                    )}
                </div>

                <Separator />

                <div className=''>
                    <div className=''>
                        <Search className='' />
                        <Input
                            type='text'
                            placeholder='Search by name, endpoint, or region...'
                            value={filterConfig.searchText}
                            onChange={(e) =>
                                setFilterConfig((prev) => ({
                                    ...prev,
                                    searchText: e.target.value,
                                }))
                            }
                            className=''
                            aria-label='Search connections'
                            data-testid='connection-search-input'
                        />
                    </div>

                    <div className=''>
                        {uniqueProviders.length > 1 && (
                            <Select
                                value={filterConfig.provider || 'all'}
                                onValueChange={(value) =>
                                    setFilterConfig((prev) => ({
                                        ...prev,
                                        provider: value === 'all' ? undefined : (value as S3Provider),
                                    }))
                                }
                            >
                                <SelectTrigger className='' data-testid='connection-provider-filter'>
                                    <SelectValue placeholder='All providers' />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value='all'>All providers</SelectItem>
                                    {uniqueProviders.map((provider) => (
                                        <SelectItem key={provider} value={provider}>
                                            {PROVIDER_LABELS[provider]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}

                        <Select
                            value={`${sortConfig.field}-${sortConfig.direction}`}
                            onValueChange={(value: string) => {
                                const [field, direction] = value.split('-') as [SortField, SortDirection];
                                setSortConfig({ field, direction });
                            }}
                        >
                            <SelectTrigger className=''>
                                <ArrowUpDown className='' />
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value='name-asc'>Name (A-Z)</SelectItem>
                                <SelectItem value='name-desc'>Name (Z-A)</SelectItem>
                                <SelectItem value='provider-asc'>Provider (A-Z)</SelectItem>
                                <SelectItem value='provider-desc'>Provider (Z-A)</SelectItem>
                                <SelectItem value='region-asc'>Region (A-Z)</SelectItem>
                                <SelectItem value='region-desc'>Region (Z-A)</SelectItem>
                            </SelectContent>
                        </Select>

                        <div className=''>
                            <Button
                                variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                                size='sm'
                                onClick={() => setViewMode('list')}
                                aria-label='List view'
                                title='List view'
                                className=''
                            >
                                <LayoutList className='' />
                            </Button>
                            <Button
                                variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                                size='sm'
                                onClick={() => setViewMode('grid')}
                                aria-label='Grid view'
                                title='Grid view'
                                className=''
                            >
                                <LayoutGrid className='' />
                            </Button>
                        </div>
                    </div>
                </div>
            </div>

            <div className=''>
                {filteredAndSortedConnections.length === 0 ? (
                    <div className=''>
                        <div className=''>
                            {filterConfig.searchText || filterConfig.provider ? (
                                <>
                                    <div className=''>
                                        <Search className='' />
                                    </div>
                                    <div className='space-y-2'>
                                        <p className=''>No matches found</p>
                                        <p className=''>Try adjusting your search or filter criteria</p>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className=''>
                                        <Database className='' />
                                    </div>
                                    <div className='space-y-2'>
                                        <p className=''>No connections yet</p>
                                        <p className=''>Get started by adding your first S3 storage connection</p>
                                    </div>
                                    {onAddNew && (
                                        <Button onClick={onAddNew} size='lg' data-testid='add-first-connection-btn' className='mt-2'>
                                            <Plus className='' />
                                            Add Your First Connection
                                        </Button>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className={viewMode === 'grid' ? '' : ''}>
                        {filteredAndSortedConnections.map((connection, index) => (
                            <div
                                key={connection.id}
                                className=''
                                style={{
                                    animationDelay: `${index * 50}ms`,
                                    animationFillMode: 'both',
                                }}
                            >
                                <ConnectionItem connection={connection} viewMode={viewMode} onAction={(action) => onConnectionAction?.(connection, action)} />
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
