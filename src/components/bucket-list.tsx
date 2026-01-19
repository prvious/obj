import {
    Plus,
    Search,
    LayoutList,
    LayoutGrid,
    RefreshCw,
    Database,
    MoreHorizontal,
    FolderOpen,
    Settings,
    Copy,
    Trash2,
    ArrowUp,
    ArrowDown,
    Lock,
    Tags,
    History,
} from 'lucide-react';
import { useState, useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';

import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

import type { S3Bucket, BucketSortConfig, BucketViewMode, BucketFilterConfig, BucketAction, CreateBucketInput } from '../types';

import { CreateBucketDialog } from './create-bucket-dialog';
import { InputGroup, InputGroupAddon, InputGroupInput } from './ui/input-group';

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
    const navigate = useNavigate();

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

    const handleRowClick = (bucket: S3Bucket) => {
        if (onBucketAction) {
            onBucketAction(bucket, 'open');
        } else {
            navigate({
                to: '/$connectionId/buckets/$bucketName',
                params: { connectionId: connectionId!, bucketName: bucket.name },
            });
        }
    };

    const toggleSort = (field: BucketSortConfig['field']) => {
        setSortConfig((current) => ({
            field,
            direction: current.field === field && current.direction === 'asc' ? 'desc' : 'asc',
        }));
    };

    const renderSortIcon = (field: BucketSortConfig['field']) => {
        if (sortConfig.field !== field) return null;
        return sortConfig.direction === 'asc' ? <ArrowUp className='ml-2 size-4' /> : <ArrowDown className='ml-2 size-4' />;
    };

    if (loading) {
        return (
            <div className='flex h-100 w-full items-center justify-center rounded-lg border border-dashed'>
                <div className='flex flex-col items-center gap-2 text-muted-foreground'>
                    <div className='relative'>
                        <div className='absolute inset-0 animate-ping rounded-full bg-primary/20' />
                        <Database className='size-8 animate-pulse text-primary' />
                    </div>
                    <div className='flex flex-col items-center gap-1'>
                        <span className='font-semibold text-foreground'>Loading buckets</span>
                        <span className='text-xs'>Please wait...</span>
                    </div>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className='flex h-100 w-full items-center justify-center rounded-lg border border-dashed border-destructive/50 bg-destructive/5'>
                <div className='flex flex-col items-center gap-2 text-destructive'>
                    <div className='flex size-12 items-center justify-center rounded-full bg-destructive/10'>
                        <span className='text-2xl'>⚠</span>
                    </div>
                    <div className='space-y-1 text-center'>
                        <span className='block font-semibold'>Error Loading Buckets</span>
                        <span className='text-sm text-destructive/80'>{error}</span>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className='flex h-full flex-col gap-4'>
            <div className='flex flex-col justify-between gap-4 sm:flex-row sm:items-center'>
                <div className='flex items-center gap-2'>
                    <InputGroup className='relative flex-1 sm:w-64'>
                        <InputGroupAddon align='inline-start'>
                            <Search />
                        </InputGroupAddon>

                        <InputGroupInput
                            type='text'
                            placeholder='Search buckets...'
                            value={filterConfig.searchText}
                            onChange={(e) =>
                                setFilterConfig((prev) => ({
                                    ...prev,
                                    searchText: e.target.value,
                                }))
                            }
                            aria-label='Search buckets'
                        />
                    </InputGroup>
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
                            <SelectTrigger className='w-45' aria-label='Filter by region'>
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
                </div>

                <div className='flex items-center gap-2'>
                    {onRefresh && (
                        <Button
                            variant='outline'
                            size='icon'
                            onClick={onRefresh}
                            data-testid='refresh-bucket-btn'
                            title='Refresh bucket list'
                            className='shadow-sm'
                        >
                            <RefreshCw className='size-4' />
                        </Button>
                    )}
                    <div className='flex items-center rounded-md border p-1 shadow-sm'>
                        <Button
                            variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                            size='icon'
                            onClick={() => setViewMode('list')}
                            aria-label='List view'
                            title='List view'
                            className='h-7 w-7 rounded-sm'
                        >
                            <LayoutList className='size-4' />
                        </Button>
                        <Button
                            variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                            size='icon'
                            onClick={() => setViewMode('grid')}
                            aria-label='Grid view'
                            title='Grid view'
                            className='h-7 w-7 rounded-sm'
                        >
                            <LayoutGrid className='size-4' />
                        </Button>
                    </div>
                    {connectionId && onCreateBucket && (
                        <Button onClick={handleOpenCreateDialog} data-testid='open-create-bucket-btn' className='shadow-sm'>
                            <Plus className='mr-2 size-4' />
                            Create Bucket
                        </Button>
                    )}
                </div>
            </div>

            <div className='flex-1 rounded-md border bg-card'>
                {filteredAndSortedBuckets.length === 0 ? (
                    filterConfig.searchText || filterConfig.region ? (
                        <EmptyState
                            variant='no-results'
                            icon={Search}
                            title='No buckets match'
                            description='Try adjusting your search or filter criteria to find your buckets.'
                            tips={undefined}
                            data-testid='bucket-search-empty-state'
                        />
                    ) : (
                        <EmptyState
                            variant='no-buckets'
                            action={
                                connectionId && onCreateBucket
                                    ? {
                                          label: 'Create Bucket',
                                          onClick: handleOpenCreateDialog,
                                      }
                                    : undefined
                            }
                            data-testid='bucket-empty-state'
                        />
                    )
                ) : viewMode === 'list' ? (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className='w-100 cursor-pointer' onClick={() => toggleSort('name')}>
                                    <div className='flex items-center'>Name {renderSortIcon('name')}</div>
                                </TableHead>
                                <TableHead>Region</TableHead>
                                <TableHead className='cursor-pointer' onClick={() => toggleSort('createdAt')}>
                                    <div className='flex items-center'>Created {renderSortIcon('createdAt')}</div>
                                </TableHead>
                                <TableHead className='w-25 text-right'>Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredAndSortedBuckets.map((bucket) => (
                                <TableRow key={bucket.name} className='cursor-pointer hover:bg-muted/50' onClick={() => handleRowClick(bucket)}>
                                    <TableCell className='font-medium'>
                                        <div className='flex items-center gap-2'>
                                            <Database className='size-4 text-muted-foreground' />
                                            {bucket.name}
                                        </div>
                                    </TableCell>
                                    <TableCell>{bucket.region || '-'}</TableCell>
                                    <TableCell>{new Date(bucket.createdAt).toLocaleDateString()}</TableCell>
                                    <TableCell className='text-right'>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger
                                                className='inline-flex h-8 w-8 items-center justify-center rounded-md p-0 text-sm font-medium ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50'
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <span className='sr-only'>Open menu</span>
                                                <MoreHorizontal className='size-4' />
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align='end' onClick={(e) => e.stopPropagation()}>
                                                <DropdownMenuItem onClick={() => onBucketAction?.(bucket, 'open')}>
                                                    <FolderOpen className='mr-2 size-4' />
                                                    Open
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onBucketAction?.(bucket, 'properties')}>
                                                    <Settings className='mr-2 size-4' />
                                                    Properties
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onBucketAction?.(bucket, 'encryption')}>
                                                    <Lock className='mr-2 size-4' />
                                                    Encryption
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onBucketAction?.(bucket, 'tagging')}>
                                                    <Tags className='mr-2 size-4' />
                                                    Tags
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onBucketAction?.(bucket, 'versioning')}>
                                                    <History className='mr-2 size-4' />
                                                    Versioning
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onBucketAction?.(bucket, 'copy-name')}>
                                                    <Copy className='mr-2 size-4' />
                                                    Copy Name
                                                </DropdownMenuItem>
                                                <DropdownMenuItem
                                                    onClick={() => onBucketAction?.(bucket, 'delete')}
                                                    className='text-destructive focus:text-destructive'
                                                >
                                                    <Trash2 className='mr-2 size-4' />
                                                    Delete
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                ) : (
                    <div className='grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
                        {filteredAndSortedBuckets.map((bucket, index) => (
                            <div
                                key={bucket.name}
                                className='animate-in duration-200 zoom-in-95 fade-in'
                                style={{
                                    animationDelay: `${index * 50}ms`,
                                    animationFillMode: 'both',
                                }}
                            >
                                <div
                                    key={bucket.name}
                                    className='relative flex flex-col justify-between rounded-lg border bg-card p-4 shadow-sm transition-shadow hover:shadow-md'
                                >
                                    <div className='flex items-start justify-between'>
                                        <div className='flex items-center gap-3'>
                                            <div className='flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary'>
                                                <Database className='size-5' />
                                            </div>
                                            <div className='space-y-1'>
                                                <h3 className='leading-none font-semibold tracking-tight'>{bucket.name}</h3>
                                                <p className='text-xs text-muted-foreground'>{bucket.region || 'No region'}</p>
                                            </div>
                                        </div>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger
                                                className='-mt-2 -mr-2 inline-flex size-8 items-center justify-center rounded-md p-0 text-sm font-medium ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50'
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <span className='sr-only'>Open menu</span>
                                                <MoreHorizontal className='size-4' />
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align='end' onClick={(e) => e.stopPropagation()}>
                                                <DropdownMenuItem onClick={() => onBucketAction?.(bucket, 'open')}>
                                                    <FolderOpen className='mr-2 size-4' />
                                                    Open
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onBucketAction?.(bucket, 'properties')}>
                                                    <Settings className='mr-2 size-4' />
                                                    Properties
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onBucketAction?.(bucket, 'encryption')}>
                                                    <Lock className='mr-2 size-4' />
                                                    Encryption
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onBucketAction?.(bucket, 'tagging')}>
                                                    <Tags className='mr-2 size-4' />
                                                    Tags
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onBucketAction?.(bucket, 'versioning')}>
                                                    <History className='mr-2 size-4' />
                                                    Versioning
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onBucketAction?.(bucket, 'copy-name')}>
                                                    <Copy className='mr-2 size-4' />
                                                    Copy Name
                                                </DropdownMenuItem>
                                                <DropdownMenuItem
                                                    onClick={() => onBucketAction?.(bucket, 'delete')}
                                                    className='text-destructive focus:text-destructive'
                                                >
                                                    <Trash2 className='mr-2 size-4' />
                                                    Delete
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                    <div className='mt-4 flex items-center justify-between text-xs text-muted-foreground'>
                                        <span>{new Date(bucket.createdAt).toLocaleDateString()}</span>
                                        <Button variant='secondary' size='sm' className='h-7' onClick={() => handleRowClick(bucket)}>
                                            Open
                                        </Button>
                                    </div>
                                </div>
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
