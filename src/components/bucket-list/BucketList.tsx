import { useState, useMemo } from 'react';

import type { S3Bucket, BucketSortConfig, BucketViewMode, BucketFilterConfig, BucketAction, CreateBucketInput } from '../../types';

import { CreateBucketDialog } from '../create-bucket-dialog';
import { BucketItem } from './BucketItem';
import './BucketList.css';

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

    const handleSortChange = (field: BucketSortConfig['field']) => {
        setSortConfig((prev) => ({
            field,
            direction: prev.field === field && prev.direction === 'asc' ? 'desc' : 'asc',
        }));
    };

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFilterConfig((prev) => ({
            ...prev,
            searchText: e.target.value,
        }));
    };

    const handleRegionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setFilterConfig((prev) => ({
            ...prev,
            region: e.target.value || undefined,
        }));
    };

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
            <div className='bucket-list-container'>
                <div className='bucket-list-loading'>
                    <div className='loading-spinner' />
                    <span>Loading buckets...</span>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className='bucket-list-container'>
                <div className='bucket-list-error'>
                    <span className='error-icon'>!</span>
                    <span>{error}</span>
                </div>
            </div>
        );
    }

    return (
        <div className='bucket-list-container'>
            <div className='bucket-list-header'>
                <h2>S3 Buckets ({buckets.length})</h2>
                <div className='bucket-list-header-actions'>
                    {onRefresh && (
                        <button className='refresh-bucket-btn' onClick={onRefresh} data-testid='refresh-bucket-btn' title='Refresh bucket list'>
                            ↻ Refresh
                        </button>
                    )}
                    {connectionId && onCreateBucket && (
                        <button className='create-bucket-btn' onClick={handleOpenCreateDialog} data-testid='open-create-bucket-btn'>
                            + Create Bucket
                        </button>
                    )}
                </div>
            </div>

            <div className='bucket-list-toolbar'>
                <div className='bucket-list-filters'>
                    <input
                        type='text'
                        className='bucket-search-input'
                        placeholder='Search buckets...'
                        value={filterConfig.searchText}
                        onChange={handleSearchChange}
                        aria-label='Search buckets'
                    />
                    {uniqueRegions.length > 0 && (
                        <select className='bucket-region-filter' value={filterConfig.region || ''} onChange={handleRegionChange} aria-label='Filter by region'>
                            <option value=''>All regions</option>
                            {uniqueRegions.map((region) => (
                                <option key={region} value={region}>
                                    {region}
                                </option>
                            ))}
                        </select>
                    )}
                </div>

                <div className='bucket-list-controls'>
                    <div className='bucket-sort-controls'>
                        <label>Sort by:</label>
                        <button
                            className={` ${sortConfig.field === 'name' ? 'active' : ''}`}
                            onClick={() => handleSortChange('name')}
                            aria-label='Sort by name'
                        >
                            Name {sortConfig.field === 'name' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                        </button>
                        <button
                            className={` ${sortConfig.field === 'createdAt' ? 'active' : ''}`}
                            onClick={() => handleSortChange('createdAt')}
                            aria-label='Sort by date'
                        >
                            Date {sortConfig.field === 'createdAt' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                        </button>
                        <button
                            className={` ${sortConfig.field === 'sizeBytes' ? 'active' : ''}`}
                            onClick={() => handleSortChange('sizeBytes')}
                            aria-label='Sort by size'
                        >
                            Size {sortConfig.field === 'sizeBytes' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                        </button>
                    </div>

                    <div className='bucket-view-controls'>
                        <button
                            className={` ${viewMode === 'list' ? 'active' : ''}`}
                            onClick={() => setViewMode('list')}
                            aria-label='List view'
                            title='List view'
                        >
                            ☰
                        </button>
                        <button
                            className={` ${viewMode === 'grid' ? 'active' : ''}`}
                            onClick={() => setViewMode('grid')}
                            aria-label='Grid view'
                            title='Grid view'
                        >
                            ▦
                        </button>
                    </div>
                </div>
            </div>

            {filteredAndSortedBuckets.length === 0 ? (
                <div className='bucket-list-empty'>
                    {filterConfig.searchText || filterConfig.region ? <p>No buckets match your filters.</p> : <p>No buckets found.</p>}
                </div>
            ) : (
                <div className={` bucket-list--${viewMode}`}>
                    {filteredAndSortedBuckets.map((bucket) => (
                        <BucketItem key={bucket.name} bucket={bucket} viewMode={viewMode} onAction={(action) => onBucketAction?.(bucket, action)} />
                    ))}
                </div>
            )}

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
