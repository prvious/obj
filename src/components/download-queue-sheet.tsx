import { useState, useEffect, useCallback } from 'react';
import {
    Download,
    Pause,
    Play,
    X,
    RotateCcw,
    Trash2,
    ChevronUp,
    ChevronDown,
    Settings,
    CheckCircle2,
    XCircle,
    AlertCircle,
    Clock,
    FolderOpen,
} from 'lucide-react';
import { revealItemInDir } from '@tauri-apps/plugin-opener';

import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Progress, ProgressTrack, ProgressIndicator } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

import type { DownloadQueueItem, QueueStateUpdate, DownloadStatus, DownloadPriority } from '@/types/download-queue';
import {
    onDownloadQueueUpdate,
    getDownloadQueueState,
    pauseQueueDownload,
    resumeQueueDownload,
    cancelQueueDownload,
    retryQueueDownload,
    removeQueueDownload,
    setQueueDownloadPriority,
    pauseAllDownloads,
    resumeAllDownloads,
    cancelAllDownloads,
    clearCompletedDownloads,
    clearFailedDownloads,
    formatFileSize,
    getStatusText,
    getStatusColor,
    getPriorityText,
} from '@/types/download-queue';

interface DownloadQueueSheetProps {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}

export function DownloadQueueSheet({ isOpen, onOpenChange }: DownloadQueueSheetProps) {
    const [queueState, setQueueState] = useState<QueueStateUpdate | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    // Load initial state and subscribe to updates
    useEffect(() => {
        if (!isOpen) return;

        let unlisten: (() => void) | null = null;

        const setup = async () => {
            setIsLoading(true);
            try {
                // Get initial state
                const state = await getDownloadQueueState();
                setQueueState(state);

                // Subscribe to updates
                unlisten = await onDownloadQueueUpdate((update) => {
                    setQueueState(update);
                });
            } catch (error) {
                console.error('Failed to load queue state:', error);
            } finally {
                setIsLoading(false);
            }
        };

        setup();

        return () => {
            if (unlisten) {
                unlisten();
            }
        };
    }, [isOpen]);

    const handlePauseAll = useCallback(async () => {
        try {
            await pauseAllDownloads();
        } catch (error) {
            console.error('Failed to pause all downloads:', error);
        }
    }, []);

    const handleResumeAll = useCallback(async () => {
        try {
            await resumeAllDownloads();
        } catch (error) {
            console.error('Failed to resume all downloads:', error);
        }
    }, []);

    const handleCancelAll = useCallback(async () => {
        try {
            await cancelAllDownloads();
        } catch (error) {
            console.error('Failed to cancel all downloads:', error);
        }
    }, []);

    const handleClearCompleted = useCallback(async () => {
        try {
            await clearCompletedDownloads();
        } catch (error) {
            console.error('Failed to clear completed downloads:', error);
        }
    }, []);

    const handleClearFailed = useCallback(async () => {
        try {
            await clearFailedDownloads();
        } catch (error) {
            console.error('Failed to clear failed downloads:', error);
        }
    }, []);

    const hasActiveDownloads = queueState ? queueState.activeCount > 0 : false;
    const hasPausedDownloads = queueState ? queueState.items.some((item) => item.status === 'paused') : false;
    const hasCompletedDownloads = queueState ? queueState.completedCount > 0 : false;
    const hasFailedDownloads = queueState ? queueState.failedCount > 0 : false;
    const hasItems = queueState ? queueState.items.length > 0 : false;

    return (
        <Sheet open={isOpen} onOpenChange={onOpenChange}>
            <SheetContent side='right' className='flex w-full flex-col sm:max-w-lg' data-testid='download-queue-sheet'>
                <SheetHeader>
                    <SheetTitle className='flex items-center gap-2'>
                        <Download className='size-5' />
                        Download Queue
                        {queueState && queueState.items.length > 0 && <Badge variant='secondary'>{queueState.items.length}</Badge>}
                    </SheetTitle>
                    <SheetDescription>Manage your downloads</SheetDescription>
                </SheetHeader>

                {/* Overall progress */}
                {queueState && hasItems && (
                    <div className='space-y-2 border-b px-6 pb-4'>
                        <div className='flex items-center justify-between text-sm'>
                            <span className='text-muted-foreground'>Overall Progress</span>
                            <span className='font-medium'>{queueState.overallPercentage.toFixed(1)}%</span>
                        </div>
                        <Progress value={queueState.overallPercentage}>
                            <ProgressTrack>
                                <ProgressIndicator />
                            </ProgressTrack>
                        </Progress>
                        <div className='flex justify-between text-xs text-muted-foreground'>
                            <span>
                                {formatFileSize(queueState.totalDownloadedBytes)} / {formatFileSize(queueState.totalBytes)}
                            </span>
                            <span>
                                {queueState.activeCount} active • {queueState.queuedCount} queued • {queueState.completedCount} done
                            </span>
                        </div>
                    </div>
                )}

                {/* Bulk actions */}
                {hasItems && (
                    <div className='flex items-center gap-2 border-b px-6 pt-2 pb-4'>
                        {hasActiveDownloads && (
                            <Button variant='outline' size='sm' onClick={handlePauseAll} data-testid='pause-all-btn'>
                                <Pause className='mr-1 size-3' />
                                Pause All
                            </Button>
                        )}
                        {hasPausedDownloads && (
                            <Button variant='outline' size='sm' onClick={handleResumeAll} data-testid='resume-all-btn'>
                                <Play className='mr-1 size-3' />
                                Resume All
                            </Button>
                        )}
                        <DropdownMenu>
                            <DropdownMenuTrigger className='inline-flex h-8 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-input bg-background px-3 text-sm font-medium ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50'>
                                <Settings className='mr-1 size-3' />
                                Actions
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align='end'>
                                <DropdownMenuItem onClick={handleCancelAll} className='text-destructive'>
                                    <X className='mr-2 size-4' />
                                    Cancel All
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={handleClearCompleted} disabled={!hasCompletedDownloads}>
                                    <CheckCircle2 className='mr-2 size-4' />
                                    Clear Completed
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={handleClearFailed} disabled={!hasFailedDownloads}>
                                    <XCircle className='mr-2 size-4' />
                                    Clear Failed
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                )}

                {/* Queue items */}
                <ScrollArea className='flex-1 px-6'>
                    {isLoading ? (
                        <div className='flex items-center justify-center py-12'>
                            <div className='text-muted-foreground'>Loading...</div>
                        </div>
                    ) : !hasItems ? (
                        <div className='flex flex-col items-center justify-center py-12 text-center'>
                            <Download className='mb-4 size-12 text-muted-foreground/50' />
                            <p className='text-muted-foreground'>No downloads in queue</p>
                            <p className='text-xs text-muted-foreground/70'>Downloads will appear here when you start them</p>
                        </div>
                    ) : (
                        <div className='space-y-2 py-2'>
                            {queueState?.items.map((item) => (
                                <DownloadQueueItemCard key={item.id} item={item} />
                            ))}
                        </div>
                    )}
                </ScrollArea>
            </SheetContent>
        </Sheet>
    );
}

interface DownloadQueueItemCardProps {
    item: DownloadQueueItem;
}

function DownloadQueueItemCard({ item }: DownloadQueueItemCardProps) {
    const [isActionLoading, setIsActionLoading] = useState(false);

    const handlePause = useCallback(async () => {
        setIsActionLoading(true);
        try {
            await pauseQueueDownload(item.id);
        } catch (error) {
            console.error('Failed to pause download:', error);
        } finally {
            setIsActionLoading(false);
        }
    }, [item.id]);

    const handleResume = useCallback(async () => {
        setIsActionLoading(true);
        try {
            await resumeQueueDownload(item.id);
        } catch (error) {
            console.error('Failed to resume download:', error);
        } finally {
            setIsActionLoading(false);
        }
    }, [item.id]);

    const handleCancel = useCallback(async () => {
        setIsActionLoading(true);
        try {
            await cancelQueueDownload(item.id);
        } catch (error) {
            console.error('Failed to cancel download:', error);
        } finally {
            setIsActionLoading(false);
        }
    }, [item.id]);

    const handleRetry = useCallback(async () => {
        setIsActionLoading(true);
        try {
            await retryQueueDownload(item.id);
        } catch (error) {
            console.error('Failed to retry download:', error);
        } finally {
            setIsActionLoading(false);
        }
    }, [item.id]);

    const handleRemove = useCallback(async () => {
        setIsActionLoading(true);
        try {
            await removeQueueDownload(item.id);
        } catch (error) {
            console.error('Failed to remove download:', error);
        } finally {
            setIsActionLoading(false);
        }
    }, [item.id]);

    const handleSetPriority = useCallback(
        async (priority: DownloadPriority) => {
            try {
                await setQueueDownloadPriority(item.id, priority);
            } catch (error) {
                console.error('Failed to set priority:', error);
            }
        },
        [item.id],
    );

    const handleOpenFolder = useCallback(async () => {
        if (!item.savePath) return;
        try {
            await revealItemInDir(item.savePath);
        } catch (error) {
            console.error('Failed to open folder:', error);
        }
    }, [item.savePath]);

    const isActive = item.status === 'downloading' || item.status === 'queued' || item.status === 'retrying';
    const isPaused = item.status === 'paused';
    const isCompleted = item.status === 'completed';
    const isFailed = item.status === 'failed';
    const isCancelled = item.status === 'cancelled';

    return (
        <div className='rounded-lg border bg-card p-3 text-card-foreground' data-testid={`queue-item-${item.id}`}>
            {/* Header */}
            <div className='flex items-start justify-between gap-2'>
                <div className='min-w-0 flex-1'>
                    <p className='truncate text-sm font-medium' title={item.fileName}>
                        {item.fileName}
                    </p>
                    <p className='truncate text-xs text-muted-foreground' title={item.objectKey}>
                        {item.objectKey}
                    </p>
                </div>
                <StatusIcon status={item.status} />
            </div>

            {/* Progress */}
            {(item.status === 'downloading' || item.status === 'paused') && (
                <div className='mt-2 space-y-1'>
                    <Progress value={item.percentage}>
                        <ProgressTrack>
                            <ProgressIndicator />
                        </ProgressTrack>
                    </Progress>
                    <div className='flex justify-between text-xs text-muted-foreground'>
                        <span>
                            {formatFileSize(item.downloadedBytes)} / {formatFileSize(item.totalBytes)}
                        </span>
                        {item.status === 'downloading' && (
                            <span>
                                {item.speed} • {item.eta}
                            </span>
                        )}
                    </div>
                </div>
            )}

            {/* Status info */}
            <div className='mt-2 flex items-center justify-between'>
                <div className='flex items-center gap-2'>
                    <Badge variant='outline' className={getStatusColor(item.status)}>
                        {getStatusText(item.status)}
                    </Badge>
                    {item.priority !== 'normal' && <Badge variant='secondary'>{getPriorityText(item.priority)}</Badge>}
                    {item.retryCount > 0 && (
                        <span className='text-xs text-muted-foreground'>
                            Retry {item.retryCount}/{item.maxRetries}
                        </span>
                    )}
                </div>
                <span className='text-xs text-muted-foreground'>{formatFileSize(item.totalBytes)}</span>
            </div>

            {/* Error message */}
            {isFailed && item.errorMessage && <div className='mt-2 rounded bg-destructive/10 p-2 text-xs text-destructive'>{item.errorMessage}</div>}

            {/* Actions */}
            <div className='mt-3 flex items-center gap-1'>
                {/* Pause/Resume button */}
                {item.status === 'downloading' && (
                    <Button variant='ghost' size='icon-sm' onClick={handlePause} disabled={isActionLoading} title='Pause download'>
                        <Pause className='size-4' />
                    </Button>
                )}
                {isPaused && (
                    <Button variant='ghost' size='icon-sm' onClick={handleResume} disabled={isActionLoading} title='Resume download'>
                        <Play className='size-4' />
                    </Button>
                )}

                {/* Retry button */}
                {isFailed && (
                    <Button variant='ghost' size='icon-sm' onClick={handleRetry} disabled={isActionLoading} title='Retry download'>
                        <RotateCcw className='size-4' />
                    </Button>
                )}

                {/* Cancel button */}
                {isActive && (
                    <Button
                        variant='ghost'
                        size='icon-sm'
                        onClick={handleCancel}
                        disabled={isActionLoading}
                        title='Cancel download'
                        className='text-destructive hover:text-destructive'
                    >
                        <X className='size-4' />
                    </Button>
                )}

                {/* Open folder button */}
                {isCompleted && (
                    <Button variant='ghost' size='icon-sm' onClick={handleOpenFolder} title='Open folder'>
                        <FolderOpen className='size-4' />
                    </Button>
                )}

                {/* Remove button */}
                {(isCompleted || isCancelled || isFailed) && (
                    <Button variant='ghost' size='icon-sm' onClick={handleRemove} disabled={isActionLoading} title='Remove from queue'>
                        <Trash2 className='size-4' />
                    </Button>
                )}

                {/* Priority dropdown */}
                {(item.status === 'queued' || isPaused) && (
                    <DropdownMenu>
                        <DropdownMenuTrigger
                            className='inline-flex h-7 w-7 items-center justify-center rounded-md p-0 text-sm font-medium ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50'
                            title='Change priority'
                        >
                            {item.priority === 'high' ? (
                                <ChevronUp className='size-4' />
                            ) : item.priority === 'low' ? (
                                <ChevronDown className='size-4' />
                            ) : (
                                <ChevronUp className='size-4 opacity-50' />
                            )}
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align='end'>
                            <DropdownMenuItem onClick={() => handleSetPriority('high')} disabled={item.priority === 'high'}>
                                <ChevronUp className='mr-2 size-4' />
                                High Priority
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleSetPriority('normal')} disabled={item.priority === 'normal'}>
                                Normal Priority
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleSetPriority('low')} disabled={item.priority === 'low'}>
                                <ChevronDown className='mr-2 size-4' />
                                Low Priority
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
            </div>
        </div>
    );
}

function StatusIcon({ status }: { status: DownloadStatus }) {
    switch (status) {
        case 'downloading':
            return <Download className='size-4 animate-pulse text-blue-500' />;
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
