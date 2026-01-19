import { useState, useCallback, useMemo } from 'react';
import {
    Upload,
    Download,
    Trash2,
    Copy,
    FolderPlus,
    Database,
    FileSearch,
    Link,
    Plug,
    Unplug,
    CheckCircle2,
    XCircle,
    Clock,
    Filter,
    Search,
    Calendar,
    RefreshCw,
    FileDown,
    Eraser,
    ChevronDown,
    AlertCircle,
} from 'lucide-react';

import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';

import type { ActivityLogEntry, ActivityLogQuery, ActivityOperationType, ActivityLogFilter, ActivityLogStats } from '@/types/activity-log';
import { getOperationTypeLabel, getStatusBgColor, formatDuration, formatRelativeTime, filterToStatuses, ALL_OPERATION_TYPES } from '@/types/activity-log';
import { useActivityLog, useActivityLogStats, clearActivityLog, clearActivityLogBefore, exportActivityLog } from '@/hooks/use-activity-log';
import { toast } from 'sonner';

interface ActivityLogSheetProps {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}

function getOperationIcon(type: ActivityOperationType) {
    switch (type) {
        case 'upload':
            return <Upload className='h-4 w-4' />;
        case 'download':
            return <Download className='h-4 w-4' />;
        case 'delete':
            return <Trash2 className='h-4 w-4' />;
        case 'copy':
            return <Copy className='h-4 w-4' />;
        case 'createFolder':
            return <FolderPlus className='h-4 w-4' />;
        case 'createBucket':
            return <Database className='h-4 w-4' />;
        case 'deleteBucket':
            return <Database className='h-4 w-4 text-destructive' />;
        case 'updateMetadata':
            return <FileSearch className='h-4 w-4' />;
        case 'connectionCreated':
            return <Plug className='h-4 w-4' />;
        case 'connectionDeleted':
            return <Unplug className='h-4 w-4' />;
        case 'generatePresignedUrl':
            return <Link className='h-4 w-4' />;
        default:
            return <Clock className='h-4 w-4' />;
    }
}

function getStatusIcon(status: ActivityLogEntry['status']) {
    switch (status) {
        case 'success':
            return <CheckCircle2 className='h-4 w-4 text-green-600 dark:text-green-400' />;
        case 'failed':
            return (
                <div className='flex size-6 items-center justify-center rounded-full bg-destructive/10'>
                    <XCircle className='h-4 w-4 text-destructive' />
                </div>
            );
        case 'cancelled':
            return <AlertCircle className='h-4 w-4 text-gray-500' />;
        case 'inProgress':
            return <Clock className='h-4 w-4 animate-pulse text-blue-600 dark:text-blue-400' />;
        default:
            return <Clock className='h-4 w-4' />;
    }
}

function ActivityLogEntryItem({ entry }: { entry: ActivityLogEntry }) {
    const [expanded, setExpanded] = useState(false);

    return (
        <div
            className={`rounded-lg border p-3 transition-colors ${getStatusBgColor(entry.status)} cursor-pointer hover:bg-accent/50`}
            onClick={() => setExpanded(!expanded)}
        >
            <div className='flex items-start gap-3'>
                <div className='mt-0.5 flex-shrink-0'>{getOperationIcon(entry.operationType)}</div>
                <div className='min-w-0 flex-1'>
                    <div className='flex items-center gap-2'>
                        <span className='truncate font-medium'>{getOperationTypeLabel(entry.operationType)}</span>
                        {getStatusIcon(entry.status)}
                    </div>
                    {entry.fileName && <p className='truncate text-sm text-muted-foreground'>{entry.fileName}</p>}
                    {entry.bucketName && (
                        <p className='text-xs text-muted-foreground'>
                            {entry.bucketName}
                            {entry.objectKey && ` / ${entry.objectKey}`}
                        </p>
                    )}
                </div>
                <div className='flex-shrink-0 text-right'>
                    <p className='text-xs text-muted-foreground'>{formatRelativeTime(entry.timestamp)}</p>
                    {entry.formattedSize && <p className='text-xs text-muted-foreground'>{entry.formattedSize}</p>}
                </div>
            </div>

            {expanded && (
                <div className='mt-3 space-y-2 border-t border-border/50 pt-3 text-sm'>
                    {entry.connectionName && (
                        <div className='flex justify-between'>
                            <span className='text-muted-foreground'>Connection:</span>
                            <span>{entry.connectionName}</span>
                        </div>
                    )}
                    {entry.durationMs !== undefined && (
                        <div className='flex justify-between'>
                            <span className='text-muted-foreground'>Duration:</span>
                            <span>{formatDuration(entry.durationMs)}</span>
                        </div>
                    )}
                    {entry.timestamp && (
                        <div className='flex justify-between'>
                            <span className='text-muted-foreground'>Started:</span>
                            <span>{new Date(entry.timestamp).toLocaleString()}</span>
                        </div>
                    )}
                    {entry.completedAt && (
                        <div className='flex justify-between'>
                            <span className='text-muted-foreground'>Completed:</span>
                            <span>{new Date(entry.completedAt).toLocaleString()}</span>
                        </div>
                    )}
                    {entry.sourcePath && (
                        <div className='flex justify-between'>
                            <span className='text-muted-foreground'>Source:</span>
                            <span className='max-w-[200px] truncate'>{entry.sourcePath}</span>
                        </div>
                    )}
                    {entry.destinationPath && (
                        <div className='flex justify-between'>
                            <span className='text-muted-foreground'>Destination:</span>
                            <span className='max-w-[200px] truncate'>{entry.destinationPath}</span>
                        </div>
                    )}
                    {entry.errorMessage && (
                        <div className='rounded-md border border-destructive/50 bg-destructive/10 p-2 text-destructive'>
                            <p className='font-medium'>Error{entry.errorCode && ` (${entry.errorCode})`}</p>
                            <p className='text-xs text-destructive/80'>{entry.errorMessage}</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function StatsOverview({ stats }: { stats: ActivityLogStats | null }) {
    if (!stats) {
        return (
            <div className='grid grid-cols-4 gap-2 rounded-lg bg-muted/50 p-3'>
                {[...Array(4)].map((_, i) => (
                    <div key={i} className='text-center'>
                        <Skeleton className='mx-auto mb-1 h-6 w-12' />
                        <Skeleton className='mx-auto h-3 w-16' />
                    </div>
                ))}
            </div>
        );
    }

    return (
        <div className='grid grid-cols-4 gap-2 rounded-lg bg-muted/50 p-3'>
            <div className='text-center'>
                <p className='text-lg font-semibold'>{stats.totalEntries}</p>
                <p className='text-xs text-muted-foreground'>Total</p>
            </div>
            <div className='text-center'>
                <p className='text-lg font-semibold text-green-600 dark:text-green-400'>{stats.successCount}</p>
                <p className='text-xs text-muted-foreground'>Successful</p>
            </div>
            <div className='text-center'>
                <p className='text-lg font-semibold text-destructive'>{stats.failedCount}</p>
                <p className='text-xs text-muted-foreground'>Failed</p>
            </div>
            <div className='text-center'>
                <p className='text-lg font-semibold'>{stats.formattedTotalTransferred}</p>
                <p className='text-xs text-muted-foreground'>Transferred</p>
            </div>
        </div>
    );
}

export function ActivityLogSheet({ isOpen, onOpenChange }: ActivityLogSheetProps) {
    const [filter, setFilter] = useState<ActivityLogFilter>('all');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedOperationTypes, setSelectedOperationTypes] = useState<ActivityOperationType[]>([]);
    const [startDate, setStartDate] = useState<string>('');
    const [endDate, setEndDate] = useState<string>('');

    // Build query from filter state
    const query = useMemo<ActivityLogQuery>(
        () => ({
            statuses: filterToStatuses(filter),
            operationTypes: selectedOperationTypes,
            searchTerm: searchTerm || undefined,
            startDate: startDate || undefined,
            endDate: endDate || undefined,
            limit: 100,
        }),
        [filter, selectedOperationTypes, searchTerm, startDate, endDate],
    );

    const { entries, totalCount, hasMore, loading, refresh, loadMore } = useActivityLog(query);
    const { stats } = useActivityLogStats();

    const handleExport = useCallback(async () => {
        try {
            const json = await exportActivityLog();
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `activity-log-${new Date().toISOString().split('T')[0]}.json`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            toast.success('Activity log exported successfully');
        } catch (error) {
            toast.error('Failed to export activity log');
            console.error('Export error:', error);
        }
    }, []);

    const handleClearAll = useCallback(async () => {
        try {
            await clearActivityLog();
            toast.success('Activity log cleared');
            refresh();
        } catch (error) {
            toast.error('Failed to clear activity log');
            console.error('Clear error:', error);
        }
    }, [refresh]);

    const handleClearOlderThan = useCallback(
        async (days: number) => {
            try {
                const date = new Date();
                date.setDate(date.getDate() - days);
                const count = await clearActivityLogBefore(date.toISOString());
                toast.success(`Cleared ${count} entries older than ${days} days`);
                refresh();
            } catch (error) {
                toast.error('Failed to clear old entries');
                console.error('Clear error:', error);
            }
        },
        [refresh],
    );

    const toggleOperationType = useCallback((type: ActivityOperationType) => {
        setSelectedOperationTypes((prev) => (prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]));
    }, []);

    const clearFilters = useCallback(() => {
        setFilter('all');
        setSearchTerm('');
        setSelectedOperationTypes([]);
        setStartDate('');
        setEndDate('');
    }, []);

    const hasActiveFilters = filter !== 'all' || searchTerm || selectedOperationTypes.length > 0 || startDate || endDate;

    return (
        <Sheet open={isOpen} onOpenChange={onOpenChange}>
            <SheetContent className='flex w-full flex-col sm:max-w-xl'>
                <SheetHeader>
                    <SheetTitle className='flex items-center gap-2'>
                        <Clock className='h-5 w-5' />
                        Activity Log
                    </SheetTitle>
                    <SheetDescription>View history of all S3 operations</SheetDescription>
                </SheetHeader>

                <div className='mt-4 flex flex-1 flex-col gap-4 overflow-hidden'>
                    {/* Stats Overview */}
                    <StatsOverview stats={stats} />

                    {/* Filters */}
                    <div className='space-y-3'>
                        {/* Search */}
                        <div className='relative'>
                            <Search className='absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground' />
                            <Input placeholder='Search files, buckets...' value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className='pl-9' />
                        </div>

                        {/* Filter Tabs */}
                        <Tabs value={filter} onValueChange={(v) => setFilter(v as ActivityLogFilter)}>
                            <TabsList className='w-full'>
                                <TabsTrigger value='all' className='flex-1'>
                                    All
                                </TabsTrigger>
                                <TabsTrigger value='success' className='flex-1'>
                                    Success
                                </TabsTrigger>
                                <TabsTrigger value='failed' className='flex-1'>
                                    Failed
                                </TabsTrigger>
                                <TabsTrigger value='inProgress' className='flex-1'>
                                    Active
                                </TabsTrigger>
                            </TabsList>
                        </Tabs>

                        {/* Advanced Filters */}
                        <div className='flex items-center gap-2'>
                            {/* Operation Type Filter */}
                            <Popover>
                                <PopoverTrigger
                                    render={
                                        <Button variant='outline' size='sm' className='gap-1'>
                                            <Filter className='h-3 w-3' />
                                            Types
                                            {selectedOperationTypes.length > 0 && (
                                                <Badge variant='secondary' className='ml-1 px-1.5 py-0 text-xs'>
                                                    {selectedOperationTypes.length}
                                                </Badge>
                                            )}
                                        </Button>
                                    }
                                />
                                <PopoverContent className='w-56 p-2' align='start'>
                                    <div className='space-y-1'>
                                        {ALL_OPERATION_TYPES.map((type) => (
                                            <label key={type} className='flex cursor-pointer items-center gap-2 rounded p-2 hover:bg-accent'>
                                                <input
                                                    type='checkbox'
                                                    checked={selectedOperationTypes.includes(type)}
                                                    onChange={() => toggleOperationType(type)}
                                                    className='rounded'
                                                />
                                                <span className='flex items-center gap-2'>
                                                    {getOperationIcon(type)}
                                                    {getOperationTypeLabel(type)}
                                                </span>
                                            </label>
                                        ))}
                                    </div>
                                </PopoverContent>
                            </Popover>

                            {/* Date Range Filter */}
                            <Popover>
                                <PopoverTrigger
                                    render={
                                        <Button variant='outline' size='sm' className='gap-1'>
                                            <Calendar className='h-3 w-3' />
                                            Date
                                            {(startDate || endDate) && (
                                                <Badge variant='secondary' className='ml-1 px-1.5 py-0 text-xs'>
                                                    Set
                                                </Badge>
                                            )}
                                        </Button>
                                    }
                                />
                                <PopoverContent className='w-64 p-3' align='start'>
                                    <div className='space-y-3'>
                                        <div>
                                            <label className='text-sm font-medium'>From</label>
                                            <Input type='date' value={startDate} onChange={(e) => setStartDate(e.target.value)} className='mt-1' />
                                        </div>
                                        <div>
                                            <label className='text-sm font-medium'>To</label>
                                            <Input type='date' value={endDate} onChange={(e) => setEndDate(e.target.value)} className='mt-1' />
                                        </div>
                                        <Button
                                            variant='outline'
                                            size='sm'
                                            className='w-full'
                                            onClick={() => {
                                                setStartDate('');
                                                setEndDate('');
                                            }}
                                        >
                                            Clear Dates
                                        </Button>
                                    </div>
                                </PopoverContent>
                            </Popover>

                            {hasActiveFilters && (
                                <Button variant='ghost' size='sm' onClick={clearFilters}>
                                    Clear filters
                                </Button>
                            )}

                            <div className='flex-1' />

                            {/* Actions Menu */}
                            <DropdownMenu>
                                <DropdownMenuTrigger className='inline-flex h-8 items-center justify-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium whitespace-nowrap ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50'>
                                    Actions
                                    <ChevronDown className='ml-1 h-3 w-3' />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align='end'>
                                    <DropdownMenuItem onClick={refresh}>
                                        <RefreshCw className='mr-2 h-4 w-4' />
                                        Refresh
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={handleExport}>
                                        <FileDown className='mr-2 h-4 w-4' />
                                        Export as JSON
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuLabel>Clear Entries</DropdownMenuLabel>
                                    <DropdownMenuItem onClick={() => handleClearOlderThan(7)}>
                                        <Eraser className='mr-2 h-4 w-4' />
                                        Older than 7 days
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => handleClearOlderThan(30)}>
                                        <Eraser className='mr-2 h-4 w-4' />
                                        Older than 30 days
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={handleClearAll} className='text-destructive'>
                                        <Trash2 className='mr-2 h-4 w-4' />
                                        Clear All
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>

                    <Separator />

                    {/* Entries List */}
                    <ScrollArea className='flex-1'>
                        <div className='space-y-2 pr-4'>
                            {loading && entries.length === 0 ? (
                                [...Array(5)].map((_, i) => (
                                    <div key={i} className='rounded-lg border p-3'>
                                        <div className='flex items-start gap-3'>
                                            <Skeleton className='h-4 w-4' />
                                            <div className='flex-1 space-y-2'>
                                                <Skeleton className='h-4 w-32' />
                                                <Skeleton className='h-3 w-48' />
                                            </div>
                                            <Skeleton className='h-3 w-16' />
                                        </div>
                                    </div>
                                ))
                            ) : entries.length === 0 ? (
                                <div className='py-12 text-center text-muted-foreground'>
                                    <Clock className='mx-auto mb-4 h-12 w-12 opacity-50' />
                                    <p className='font-medium'>No activity yet</p>
                                    <p className='text-sm'>Operations will appear here as you use the app</p>
                                </div>
                            ) : (
                                <>
                                    {entries.map((entry) => (
                                        <ActivityLogEntryItem key={entry.id} entry={entry} />
                                    ))}
                                    {hasMore && (
                                        <Button variant='outline' className='w-full' onClick={loadMore} disabled={loading}>
                                            {loading ? 'Loading...' : `Load more (${totalCount - entries.length} remaining)`}
                                        </Button>
                                    )}
                                </>
                            )}
                        </div>
                    </ScrollArea>
                </div>
            </SheetContent>
        </Sheet>
    );
}
