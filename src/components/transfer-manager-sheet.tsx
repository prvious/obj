import { useState, useEffect, useCallback, useMemo } from 'react';
import {
    ArrowUpFromLine,
    ArrowDownToLine,
    Pause,
    Play,
    X,
    RotateCcw,
    Trash2,
    CheckCircle2,
    XCircle,
    AlertCircle,
    Clock,
    FolderOpen,
    ArrowUpDown,
} from 'lucide-react';
import { revealItemInDir } from '@tauri-apps/plugin-opener';

import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Progress, ProgressTrack, ProgressIndicator } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

import type { TransferItem, TransferStatus, TransferFilter } from '@/types/transfer-manager';
import {
    uploadProgressToTransferItem,
    bulkUploadProgressToTransferItem,
    folderUploadProgressToTransferItem,
    downloadProgressToTransferItem,
    bulkDownloadProgressToTransferItem,
    queueItemToTransferItem,
    uploadQueueItemToTransferItem,
    filterTransferItems,
    getTransferStatusText,
    getTransferStatusColor,
    formatFileSize,
} from '@/types/transfer-manager';

import { onUploadProgress, onBulkUploadProgress, onFolderUploadProgress } from '@/types/upload';
import { onDownloadProgress, onBulkDownloadProgress } from '@/types/download';
import {
    onDownloadQueueUpdate,
    getDownloadQueueState,
    pauseQueueDownload,
    resumeQueueDownload,
    cancelQueueDownload,
    retryQueueDownload,
    removeQueueDownload,
    clearCompletedDownloads,
    clearFailedDownloads,
    pauseAllDownloads,
    resumeAllDownloads,
} from '@/types/download-queue';
import {
    onUploadQueueUpdate,
    getUploadQueueState,
    pauseQueueUpload,
    resumeQueueUpload,
    cancelQueueUpload,
    retryQueueUpload,
    removeQueueUpload,
    clearCompletedUploads,
    clearFailedUploads,
    pauseAllUploads,
    resumeAllUploads,
} from '@/types/upload-queue';

interface TransferManagerSheetProps {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}

export function TransferManagerSheet({ isOpen, onOpenChange }: TransferManagerSheetProps) {
    const [transfers, setTransfers] = useState<Map<string, TransferItem>>(new Map());
    const [filter, setFilter] = useState<TransferFilter>('all');
    const [isLoading, setIsLoading] = useState(false);

    // Subscribe to all transfer events
    useEffect(() => {
        if (!isOpen) return;

        const unlisteners: Array<() => void> = [];

        const setup = async () => {
            setIsLoading(true);
            try {
                // Get initial download queue state
                const downloadQueueState = await getDownloadQueueState();
                const initialTransfers = new Map<string, TransferItem>();
                downloadQueueState.items.forEach((item) => {
                    initialTransfers.set(item.id, queueItemToTransferItem(item));
                });

                // Get initial upload queue state
                const uploadQueueState = await getUploadQueueState();
                uploadQueueState.items.forEach((item) => {
                    initialTransfers.set(item.id, uploadQueueItemToTransferItem(item));
                });

                setTransfers(initialTransfers);

                // Subscribe to upload progress
                const unlistenUpload = await onUploadProgress((progress) => {
                    setTransfers((prev) => {
                        const newMap = new Map(prev);
                        newMap.set(progress.uploadId, uploadProgressToTransferItem(progress));
                        return newMap;
                    });
                });
                unlisteners.push(unlistenUpload);

                // Subscribe to bulk upload progress
                const unlistenBulkUpload = await onBulkUploadProgress((progress) => {
                    setTransfers((prev) => {
                        const newMap = new Map(prev);
                        newMap.set(progress.bulkUploadId, bulkUploadProgressToTransferItem(progress));
                        return newMap;
                    });
                });
                unlisteners.push(unlistenBulkUpload);

                // Subscribe to folder upload progress
                const unlistenFolderUpload = await onFolderUploadProgress((progress) => {
                    setTransfers((prev) => {
                        const newMap = new Map(prev);
                        newMap.set(progress.folderUploadId, folderUploadProgressToTransferItem(progress));
                        return newMap;
                    });
                });
                unlisteners.push(unlistenFolderUpload);

                // Subscribe to download progress
                const unlistenDownload = await onDownloadProgress((progress) => {
                    setTransfers((prev) => {
                        const newMap = new Map(prev);
                        newMap.set(progress.downloadId, downloadProgressToTransferItem(progress));
                        return newMap;
                    });
                });
                unlisteners.push(unlistenDownload);

                // Subscribe to bulk download progress
                const unlistenBulkDownload = await onBulkDownloadProgress((progress) => {
                    setTransfers((prev) => {
                        const newMap = new Map(prev);
                        newMap.set(progress.bulkDownloadId, bulkDownloadProgressToTransferItem(progress));
                        return newMap;
                    });
                });
                unlisteners.push(unlistenBulkDownload);

                // Subscribe to download queue updates
                const unlistenDownloadQueue = await onDownloadQueueUpdate((state) => {
                    setTransfers((prev) => {
                        const newMap = new Map(prev);
                        // Update download queue items
                        state.items.forEach((item) => {
                            newMap.set(item.id, queueItemToTransferItem(item));
                        });
                        return newMap;
                    });
                });
                unlisteners.push(unlistenDownloadQueue);

                // Subscribe to upload queue updates
                const unlistenUploadQueue = await onUploadQueueUpdate((state) => {
                    setTransfers((prev) => {
                        const newMap = new Map(prev);
                        // Update upload queue items
                        state.items.forEach((item) => {
                            newMap.set(item.id, uploadQueueItemToTransferItem(item));
                        });
                        return newMap;
                    });
                });
                unlisteners.push(unlistenUploadQueue);
            } catch (error) {
                console.error('Failed to setup transfer manager:', error);
            } finally {
                setIsLoading(false);
            }
        };

        setup();

        return () => {
            unlisteners.forEach((unlisten) => unlisten());
        };
    }, [isOpen]);

    // Compute transfer items list
    const transferItems = useMemo(() => {
        const items = Array.from(transfers.values());
        // Sort by addedAt descending (newest first)
        items.sort((a, b) => b.addedAt - a.addedAt);
        return filterTransferItems(items, filter);
    }, [transfers, filter]);

    // Compute stats
    const stats = useMemo(() => {
        const items = Array.from(transfers.values());
        const activeCount = items.filter((t) => t.status === 'active' || t.status === 'retrying').length;
        const queuedCount = items.filter((t) => t.status === 'queued' || t.status === 'paused').length;
        const completedCount = items.filter((t) => t.status === 'completed').length;
        const failedCount = items.filter((t) => t.status === 'failed' || t.status === 'cancelled').length;

        const totalBytes = items.reduce((sum, t) => sum + t.totalBytes, 0);
        const totalTransferredBytes = items.reduce((sum, t) => sum + t.transferredBytes, 0);
        const overallPercentage = totalBytes > 0 ? (totalTransferredBytes / totalBytes) * 100 : 0;

        return {
            activeCount,
            queuedCount,
            completedCount,
            failedCount,
            totalBytes,
            totalTransferredBytes,
            overallPercentage,
            total: items.length,
        };
    }, [transfers]);

    const handleClearCompleted = useCallback(async () => {
        try {
            // Clear completed from both download and upload queues
            await Promise.all([clearCompletedDownloads(), clearCompletedUploads()]);
            // Clear completed from local state (for non-queue items)
            setTransfers((prev) => {
                const newMap = new Map(prev);
                newMap.forEach((item, key) => {
                    if (item.status === 'completed' && item.operationType !== 'queue') {
                        newMap.delete(key);
                    }
                });
                return newMap;
            });
        } catch (error) {
            console.error('Failed to clear completed:', error);
        }
    }, []);

    const handleClearFailed = useCallback(async () => {
        try {
            // Clear failed from both download and upload queues
            await Promise.all([clearFailedDownloads(), clearFailedUploads()]);
            // Clear failed from local state (for non-queue items)
            setTransfers((prev) => {
                const newMap = new Map(prev);
                newMap.forEach((item, key) => {
                    if ((item.status === 'failed' || item.status === 'cancelled') && item.operationType !== 'queue') {
                        newMap.delete(key);
                    }
                });
                return newMap;
            });
        } catch (error) {
            console.error('Failed to clear failed:', error);
        }
    }, []);

    const handleClearAll = useCallback(async () => {
        try {
            await Promise.all([clearCompletedDownloads(), clearFailedDownloads(), clearCompletedUploads(), clearFailedUploads()]);
            setTransfers((prev) => {
                const newMap = new Map(prev);
                newMap.forEach((item, key) => {
                    if (item.status === 'completed' || item.status === 'failed' || item.status === 'cancelled') {
                        if (item.operationType !== 'queue') {
                            newMap.delete(key);
                        }
                    }
                });
                return newMap;
            });
        } catch (error) {
            console.error('Failed to clear all:', error);
        }
    }, []);

    const handlePauseAll = useCallback(async () => {
        try {
            await Promise.all([pauseAllDownloads(), pauseAllUploads()]);
        } catch (error) {
            console.error('Failed to pause all:', error);
        }
    }, []);

    const handleResumeAll = useCallback(async () => {
        try {
            await Promise.all([resumeAllDownloads(), resumeAllUploads()]);
        } catch (error) {
            console.error('Failed to resume all:', error);
        }
    }, []);

    const hasActiveTransfers = stats.activeCount > 0;
    const hasPausedTransfers = Array.from(transfers.values()).some((t) => t.status === 'paused');
    const hasCompletedTransfers = stats.completedCount > 0;
    const hasFailedTransfers = stats.failedCount > 0;
    const hasTransfers = stats.total > 0;

    return (
        <Sheet open={isOpen} onOpenChange={onOpenChange}>
            <SheetContent side='right' className='flex w-full flex-col sm:max-w-lg' data-testid='transfer-manager-sheet'>
                <SheetHeader>
                    <SheetTitle className='flex items-center gap-2'>
                        <ArrowUpDown className='size-5' />
                        Transfer Manager
                        {stats.total > 0 && <Badge variant='secondary'>{stats.total}</Badge>}
                    </SheetTitle>
                    <SheetDescription>Manage all uploads and downloads</SheetDescription>
                </SheetHeader>

                {/* Overall progress */}
                {hasTransfers && (hasActiveTransfers || hasPausedTransfers) && (
                    <div className='space-y-2 border-b px-6 pb-4'>
                        <div className='flex items-center justify-between text-sm'>
                            <span className='text-muted-foreground'>Overall Progress</span>
                            <span className='font-medium'>{stats.overallPercentage.toFixed(1)}%</span>
                        </div>
                        <Progress value={stats.overallPercentage}>
                            <ProgressTrack>
                                <ProgressIndicator />
                            </ProgressTrack>
                        </Progress>
                        <div className='flex justify-between text-xs text-muted-foreground'>
                            <span>
                                {formatFileSize(stats.totalTransferredBytes)} / {formatFileSize(stats.totalBytes)}
                            </span>
                            <span>
                                {stats.activeCount} active
                                {stats.queuedCount > 0 && ` \u2022 ${stats.queuedCount} queued`}
                            </span>
                        </div>
                    </div>
                )}

                {/* Filter tabs */}
                <div className='border-b px-6 pb-4'>
                    <Tabs value={filter} onValueChange={(v) => setFilter(v as TransferFilter)}>
                        <TabsList className='grid w-full grid-cols-5'>
                            <TabsTrigger value='all' data-testid='filter-all'>
                                All
                                {stats.total > 0 && (
                                    <Badge variant='secondary' className='ml-1 h-5 px-1 text-xs'>
                                        {stats.total}
                                    </Badge>
                                )}
                            </TabsTrigger>
                            <TabsTrigger value='active' data-testid='filter-active'>
                                Active
                                {stats.activeCount > 0 && (
                                    <Badge variant='secondary' className='ml-1 h-5 px-1 text-xs'>
                                        {stats.activeCount}
                                    </Badge>
                                )}
                            </TabsTrigger>
                            <TabsTrigger value='queued' data-testid='filter-queued'>
                                Queued
                                {stats.queuedCount > 0 && (
                                    <Badge variant='secondary' className='ml-1 h-5 px-1 text-xs'>
                                        {stats.queuedCount}
                                    </Badge>
                                )}
                            </TabsTrigger>
                            <TabsTrigger value='completed' data-testid='filter-completed'>
                                Done
                                {stats.completedCount > 0 && (
                                    <Badge variant='secondary' className='ml-1 h-5 px-1 text-xs'>
                                        {stats.completedCount}
                                    </Badge>
                                )}
                            </TabsTrigger>
                            <TabsTrigger value='failed' data-testid='filter-failed'>
                                Failed
                                {stats.failedCount > 0 && (
                                    <Badge variant='destructive' className='ml-1 h-5 px-1 text-xs'>
                                        {stats.failedCount}
                                    </Badge>
                                )}
                            </TabsTrigger>
                        </TabsList>
                    </Tabs>
                </div>

                {/* Bulk actions */}
                {hasTransfers && (
                    <div className='flex items-center gap-2 border-b px-6 pt-2 pb-4'>
                        {hasActiveTransfers && (
                            <Button variant='outline' size='sm' onClick={handlePauseAll} data-testid='pause-all-btn'>
                                <Pause className='mr-1 size-3' />
                                Pause
                            </Button>
                        )}
                        {hasPausedTransfers && (
                            <Button variant='outline' size='sm' onClick={handleResumeAll} data-testid='resume-all-btn'>
                                <Play className='mr-1 size-3' />
                                Resume
                            </Button>
                        )}
                        <DropdownMenu>
                            <DropdownMenuTrigger className='inline-flex h-8 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-input bg-background px-3 text-sm font-medium ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50'>
                                <Trash2 className='mr-1 size-3' />
                                Clear
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align='end'>
                                <DropdownMenuItem onClick={handleClearCompleted} disabled={!hasCompletedTransfers}>
                                    <CheckCircle2 className='mr-2 size-4' />
                                    Clear Completed
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={handleClearFailed} disabled={!hasFailedTransfers}>
                                    <XCircle className='mr-2 size-4' />
                                    Clear Failed
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={handleClearAll} disabled={!hasCompletedTransfers && !hasFailedTransfers}>
                                    <Trash2 className='mr-2 size-4' />
                                    Clear All Finished
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                )}

                {/* Transfer items */}
                <ScrollArea className='flex-1 px-6'>
                    {isLoading ? (
                        <div className='flex items-center justify-center py-12'>
                            <div className='text-muted-foreground'>Loading...</div>
                        </div>
                    ) : transferItems.length === 0 ? (
                        <div className='flex flex-col items-center justify-center py-12 text-center'>
                            <ArrowUpDown className='mb-4 size-12 text-muted-foreground/50' />
                            <p className='text-muted-foreground'>{filter === 'all' ? 'No transfers yet' : `No ${filter} transfers`}</p>
                            <p className='text-xs text-muted-foreground/70'>Uploads and downloads will appear here</p>
                        </div>
                    ) : (
                        <div className='space-y-2 py-2'>
                            {transferItems.map((item) => (
                                <TransferItemCard key={item.id} item={item} />
                            ))}
                        </div>
                    )}
                </ScrollArea>
            </SheetContent>
        </Sheet>
    );
}

interface TransferItemCardProps {
    item: TransferItem;
}

function TransferItemCard({ item }: TransferItemCardProps) {
    const [isActionLoading, setIsActionLoading] = useState(false);

    const isUpload = item.type === 'upload';

    const handlePause = useCallback(async () => {
        if (item.operationType !== 'queue') return;
        setIsActionLoading(true);
        try {
            if (isUpload) {
                await pauseQueueUpload(item.id);
            } else {
                await pauseQueueDownload(item.id);
            }
        } catch (error) {
            console.error('Failed to pause:', error);
        } finally {
            setIsActionLoading(false);
        }
    }, [item.id, item.operationType, isUpload]);

    const handleResume = useCallback(async () => {
        if (item.operationType !== 'queue') return;
        setIsActionLoading(true);
        try {
            if (isUpload) {
                await resumeQueueUpload(item.id);
            } else {
                await resumeQueueDownload(item.id);
            }
        } catch (error) {
            console.error('Failed to resume:', error);
        } finally {
            setIsActionLoading(false);
        }
    }, [item.id, item.operationType, isUpload]);

    const handleCancel = useCallback(async () => {
        if (item.operationType !== 'queue') return;
        setIsActionLoading(true);
        try {
            if (isUpload) {
                await cancelQueueUpload(item.id);
            } else {
                await cancelQueueDownload(item.id);
            }
        } catch (error) {
            console.error('Failed to cancel:', error);
        } finally {
            setIsActionLoading(false);
        }
    }, [item.id, item.operationType, isUpload]);

    const handleRetry = useCallback(async () => {
        if (item.operationType !== 'queue') return;
        setIsActionLoading(true);
        try {
            if (isUpload) {
                await retryQueueUpload(item.id);
            } else {
                await retryQueueDownload(item.id);
            }
        } catch (error) {
            console.error('Failed to retry:', error);
        } finally {
            setIsActionLoading(false);
        }
    }, [item.id, item.operationType, isUpload]);

    const handleRemove = useCallback(async () => {
        if (item.operationType !== 'queue') return;
        setIsActionLoading(true);
        try {
            if (isUpload) {
                await removeQueueUpload(item.id);
            } else {
                await removeQueueDownload(item.id);
            }
        } catch (error) {
            console.error('Failed to remove:', error);
        } finally {
            setIsActionLoading(false);
        }
    }, [item.id, item.operationType, isUpload]);

    const handleOpenFolder = useCallback(async () => {
        if (!item.savePath) return;
        try {
            await revealItemInDir(item.savePath);
        } catch (error) {
            console.error('Failed to open folder:', error);
        }
    }, [item.savePath]);

    const isActive = item.status === 'active' || item.status === 'retrying';
    const isPaused = item.status === 'paused';
    const isCompleted = item.status === 'completed';
    const isFailed = item.status === 'failed';
    const isCancelled = item.status === 'cancelled';
    const isQueueItem = item.operationType === 'queue';

    return (
        <div className='rounded-lg border bg-card p-3 text-card-foreground' data-testid={`transfer-item-${item.id}`}>
            {/* Header */}
            <div className='flex items-start justify-between gap-2'>
                <div className='flex min-w-0 flex-1 items-start gap-2'>
                    <TransferTypeIcon type={item.type} />
                    <div className='min-w-0 flex-1'>
                        <p className='truncate text-sm font-medium' title={item.name}>
                            {item.name}
                        </p>
                        <p className='truncate text-xs text-muted-foreground' title={item.objectKey}>
                            {item.objectKey}
                        </p>
                    </div>
                </div>
                <TransferStatusIcon status={item.status} />
            </div>

            {/* Progress for bulk/folder operations */}
            {item.totalFiles && item.currentIndex && isActive && (
                <div className='mt-1 text-xs text-muted-foreground'>
                    File {item.currentIndex} of {item.totalFiles}
                </div>
            )}

            {/* Progress */}
            {(isActive || isPaused) && (
                <div className='mt-2 space-y-1'>
                    <Progress value={item.percentage}>
                        <ProgressTrack>
                            <ProgressIndicator />
                        </ProgressTrack>
                    </Progress>
                    <div className='flex justify-between text-xs text-muted-foreground'>
                        <span>
                            {formatFileSize(item.transferredBytes)} / {formatFileSize(item.totalBytes)}
                        </span>
                        {isActive && (
                            <span>
                                {item.speed} {item.eta && `\u2022 ${item.eta}`}
                            </span>
                        )}
                    </div>
                </div>
            )}

            {/* Status info */}
            <div className='mt-2 flex items-center justify-between'>
                <div className='flex items-center gap-2'>
                    <Badge variant='outline' className={getTransferStatusColor(item.status)}>
                        {getTransferStatusText(item.status)}
                    </Badge>
                    {item.operationType !== 'single' && (
                        <Badge variant='secondary' className='text-xs'>
                            {item.operationType === 'bulk' ? 'Bulk' : item.operationType === 'folder' ? 'Folder' : 'Queue'}
                        </Badge>
                    )}
                </div>
                <span className='text-xs text-muted-foreground'>{formatFileSize(item.totalBytes)}</span>
            </div>

            {/* Error message */}
            {isFailed && item.errorMessage && <div className='mt-2 rounded bg-destructive/10 p-2 text-xs text-destructive'>{item.errorMessage}</div>}

            {/* Actions - only for queue items */}
            {isQueueItem && (
                <div className='mt-3 flex items-center gap-1'>
                    {/* Pause/Resume button */}
                    {item.status === 'active' && (
                        <Button variant='ghost' size='icon-sm' onClick={handlePause} disabled={isActionLoading} title='Pause'>
                            <Pause className='size-4' />
                        </Button>
                    )}
                    {isPaused && (
                        <Button variant='ghost' size='icon-sm' onClick={handleResume} disabled={isActionLoading} title='Resume'>
                            <Play className='size-4' />
                        </Button>
                    )}

                    {/* Retry button */}
                    {isFailed && (
                        <Button variant='ghost' size='icon-sm' onClick={handleRetry} disabled={isActionLoading} title='Retry'>
                            <RotateCcw className='size-4' />
                        </Button>
                    )}

                    {/* Cancel button */}
                    {(isActive || item.status === 'queued') && (
                        <Button
                            variant='ghost'
                            size='icon-sm'
                            onClick={handleCancel}
                            disabled={isActionLoading}
                            title='Cancel'
                            className='text-destructive hover:text-destructive'
                        >
                            <X className='size-4' />
                        </Button>
                    )}

                    {/* Open folder button */}
                    {isCompleted && item.savePath && (
                        <Button variant='ghost' size='icon-sm' onClick={handleOpenFolder} title='Open folder'>
                            <FolderOpen className='size-4' />
                        </Button>
                    )}

                    {/* Remove button */}
                    {(isCompleted || isCancelled || isFailed) && (
                        <Button variant='ghost' size='icon-sm' onClick={handleRemove} disabled={isActionLoading} title='Remove'>
                            <Trash2 className='size-4' />
                        </Button>
                    )}
                </div>
            )}

            {/* For non-queue completed downloads, show open folder */}
            {!isQueueItem && isCompleted && item.savePath && (
                <div className='mt-3 flex items-center gap-1'>
                    <Button variant='ghost' size='icon-sm' onClick={handleOpenFolder} title='Open folder'>
                        <FolderOpen className='size-4' />
                    </Button>
                </div>
            )}
        </div>
    );
}

function TransferTypeIcon({ type }: { type: TransferItem['type'] }) {
    if (type === 'upload') {
        return <ArrowUpFromLine className='mt-0.5 size-4 shrink-0 text-blue-500' />;
    }
    return <ArrowDownToLine className='mt-0.5 size-4 shrink-0 text-green-500' />;
}

function TransferStatusIcon({ status }: { status: TransferStatus }) {
    switch (status) {
        case 'active':
            return <ArrowUpDown className='size-4 animate-pulse text-blue-500' />;
        case 'paused':
            return <Pause className='size-4 text-yellow-500' />;
        case 'completed':
            return <CheckCircle2 className='size-4 text-green-500' />;
        case 'cancelled':
            return <X className='size-4 text-gray-500' />;
        case 'failed':
            return (
                <div className='flex size-6 items-center justify-center rounded-full bg-destructive/10'>
                    <XCircle className='size-4 text-destructive' />
                </div>
            );
        case 'retrying':
            return <AlertCircle className='size-4 animate-pulse text-orange-500' />;
        case 'queued':
        default:
            return <Clock className='size-4 text-muted-foreground' />;
    }
}
