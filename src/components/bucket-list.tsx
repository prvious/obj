import { Plus, Search, LayoutList, LayoutGrid, ArrowUpDown, RefreshCw, Database } from 'lucide-react';
import { useState, useMemo } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';

import type { S3Bucket, BucketSortConfig, BucketViewMode, BucketFilterConfig, BucketAction, CreateBucketInput } from '../types';

import { BucketItem } from './bucket-item';
import { CreateBucketDialog } from './create-bucket-dialog';

interface BucketListProps {
    buckets: S3Bucket[];
    loading?: boolean;
    error?: string | null;
    connectionId?: string;
    onBucketAction?: (bucket: S3Bucket, action: BucketAction) => void;
    onCreateBucket?: (input: CreateBucketInput) => Promise<void>;
    onRefresh?: () => void;
}

export function BucketList({ buckets, loading = false, error = null, connectionId, onBucketAction, onCreateBucket, onRefresh }: BucketListProps) {
    const [viewMode, setViewMode] = useState<BucketViewMode>('list');
    const [sortConfig, setSortConfig] = useState<BucketSortConfig>({
        field: 'name',
        direction: 'asc',
    });
    const [filterConfig, setFilterConfig] = useState<BucketFilterConfig>({
        searchText: '',
    });
    const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);

    const filteredAndSortedBuckets = useMemo(() => {
        let result = [...buckets];

        // Apply search filter
        if (filterConfig.searchText) {
            const searchLower = filterConfig.searchText.toLowerCase();
            result = result.filter((bucket) => bucket.name.toLowerCase().includes(searchLower));
        }

        // Apply region filter
        if (filterConfig.region) {
            result = result.filter((bucket) => bucket.region === filterConfig.region);
        }

        // Apply sorting
        result.sort((a, b) => {
            let comparison = 0;

            switch (sortConfig.field) {
                case 'name':
                    comparison = a.name.localeCompare(b.name);
                    break;
                case 'createdAt':
                    comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
                    break;
                case 'sizeBytes':
                    comparison = (a.sizeBytes ?? 0) - (b.sizeBytes ?? 0);
                    break;
            }

            return sortConfig.direction === 'asc' ? comparison : -comparison;
        });

        return result;
    }, [buckets, filterConfig, sortConfig]);

    const uniqueRegions = useMemo(() => {
        const regions = new Set<string>();
        buckets.forEach((bucket) => {
            if (bucket.region) {
                regions.add(bucket.region);
            }
        });
        return Array.from(regions).sort();
    }, [buckets]);

    const handleOpenCreateDialog = () => {
        setIsCreateDialogOpen(true);
    };

    const handleCloseCreateDialog = () => {
        setIsCreateDialogOpen(false);
    };

    const handleCreateBucket = async (input: CreateBucketInput) => {
        if (onCreateBucket) {
            await onCreateBucket(input);
        }
    };

    if (loading) {
        return (
            <div className=''>
                <div className=''>
                    <div className='relative'>
                        <div className='' />
                        <Database className='' />
                    </div>
                    <div className=''>
                        <span className=''>Loading buckets</span>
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
                    <div className='space-y-1'>
                        <span className=''>Error Loading Buckets</span>
                        <span className=''>{error}</span>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className=''>
            <div className='space-y-6'>
                <div className=''>
                    <div className='space-y-1'>
                        <h1 className=''>S3 Buckets</h1>
                        <p className=''>
                            Manage your S3 storage buckets
                            {buckets.length > 0 && ` · ${buckets.length} ${buckets.length === 1 ? 'bucket' : 'buckets'}`}
                        </p>
                    </div>
                    <div className=''>
                        {onRefresh && (
                            <Button
                                variant='outline'
                                size='lg'
                                onClick={onRefresh}
                                data-testid='refresh-bucket-btn'
                                title='Refresh bucket list'
                                className='shadow-sm'
                            >
                                <RefreshCw className='' />
                                Refresh
                            </Button>
                        )}
                        {connectionId && onCreateBucket && (
                            <Button onClick={handleOpenCreateDialog} size='lg' data-testid='open-create-bucket-btn' className='shadow-sm'>
                                <Plus className='' />
                                Create Bucket
                            </Button>
                        )}
                    </div>
                </div>

                <Separator />

                <div className=''>
                    <div className=''>
                        <Search className='' />
                        <Input
                            type='text'
                            placeholder='Search buckets...'
                            value={filterConfig.searchText}
                            onChange={(e) =>
                                setFilterConfig((prev) => ({
                                    ...prev,
                                    searchText: e.target.value,
                                }))
                            }
                            className='pl-9'
                            aria-label='Search buckets'
                        />
                    </div>

                    <div className=''>
                        {uniqueRegions.length > 1 && (
                            <Select
                                value={filterConfig.region || 'all'}
                                onValueChange={(value) =>
                                    setFilterConfig((prev) => ({
                                        ...prev,
                                        region: value === 'all' || !value ? undefined : value,
                                    }))
                                }
                            >
                                <SelectTrigger className='w-[180px]' aria-label='Filter by region'>
                                    <SelectValue>All regions</SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value='all'>All regions</SelectItem>
                                    {uniqueRegions.map((region) => (
                                        <SelectItem key={region} value={region}>
                                            {region}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}

                        <Select
                            value={`${sortConfig.field}-${sortConfig.direction}`}
                            onValueChange={(value) => {
                                if (!value) return;
                                const [field, direction] = value.split('-') as [BucketSortConfig['field'], 'asc' | 'desc'];
                                setSortConfig({ field, direction });
                            }}
                        >
                            <SelectTrigger className='w-[180px]'>
                                <ArrowUpDown className='' />
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value='name-asc'>Name (A-Z)</SelectItem>
                                <SelectItem value='name-desc'>Name (Z-A)</SelectItem>
                                <SelectItem value='createdAt-asc'>Date (Oldest)</SelectItem>
                                <SelectItem value='createdAt-desc'>Date (Newest)</SelectItem>
                                <SelectItem value='sizeBytes-asc'>Size (Smallest)</SelectItem>
                                <SelectItem value='sizeBytes-desc'>Size (Largest)</SelectItem>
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

            <div className='mt-6'>
                {filteredAndSortedBuckets.length === 0 ? (
                    <div className=''>
                        <div className=''>
                            {filterConfig.searchText || filterConfig.region ? (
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
                                        <p className=''>No buckets found</p>
                                        <p className=''>Create your first bucket to get started</p>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className={viewMode === 'grid' ? '' : 'space-y-3'}>
                        {filteredAndSortedBuckets.map((bucket, index) => (
                            <div
                                key={bucket.name}
                                className=''
                                style={{
                                    animationDelay: `${index * 50}ms`,
                                    animationFillMode: 'both',
                                }}
                            >
                                <BucketItem key={bucket.name} bucket={bucket} viewMode={viewMode} onAction={(action) => onBucketAction?.(bucket, action)} />
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {connectionId && (
                <CreateBucketDialog
                    isOpen={isCreateDialogOpen}
                    connectionId={connectionId}
                    onClose={handleCloseCreateDialog}
                    onCreateBucket={handleCreateBucket}
                />
            )}
        </div>
    );
}
