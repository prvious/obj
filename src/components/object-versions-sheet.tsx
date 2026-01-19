import { useEffect, useState, useCallback, useMemo } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
    History,
    AlertCircle,
    Loader2,
    Trash2,
    RotateCcw,
    FileIcon,
    Clock,
    User,
    ArrowUp,
    ArrowDown,
    Minus,
    GitCompare,
    CheckCircle2,
    XCircle,
    ChevronDown,
    ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type {
    ListObjectVersionsInput,
    ListObjectVersionsResponse,
    ObjectVersionInfo,
    DeleteMarkerInfo,
    DeleteObjectVersionInput,
    DeleteObjectVersionResponse,
    RestoreObjectVersionInput,
    RestoreObjectVersionResponse,
} from '@/types';

interface ObjectVersionsSheetProps {
    isOpen: boolean;
    bucketName: string;
    objectKey: string;
    connectionId: string;
    onClose: () => void;
    onVersionRestored?: () => void;
}

// Combine version info and delete markers for unified display
type VersionEntry = { type: 'version'; data: ObjectVersionInfo } | { type: 'deleteMarker'; data: DeleteMarkerInfo };

// Helper to format relative time
function formatRelativeTime(dateString: string): string {
    try {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffSeconds = Math.floor(diffMs / 1000);
        const diffMinutes = Math.floor(diffSeconds / 60);
        const diffHours = Math.floor(diffMinutes / 60);
        const diffDays = Math.floor(diffHours / 24);
        const diffWeeks = Math.floor(diffDays / 7);
        const diffMonths = Math.floor(diffDays / 30);
        const diffYears = Math.floor(diffDays / 365);

        if (diffSeconds < 60) return 'just now';
        if (diffMinutes < 60) return `${diffMinutes} minute${diffMinutes > 1 ? 's' : ''} ago`;
        if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
        if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
        if (diffWeeks < 4) return `${diffWeeks} week${diffWeeks > 1 ? 's' : ''} ago`;
        if (diffMonths < 12) return `${diffMonths} month${diffMonths > 1 ? 's' : ''} ago`;
        return `${diffYears} year${diffYears > 1 ? 's' : ''} ago`;
    } catch {
        return dateString;
    }
}

// Helper to format absolute date
function formatAbsoluteDate(dateString: string): string {
    try {
        return new Date(dateString).toLocaleString();
    } catch {
        return dateString;
    }
}

// Helper to format file size
function formatSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// Helper to calculate and format size difference
function formatSizeDifference(currentSize: number, previousSize: number | undefined): { text: string; type: 'increase' | 'decrease' | 'unchanged' } | null {
    if (previousSize === undefined) return null;

    const diff = currentSize - previousSize;
    if (diff === 0) return { text: 'unchanged', type: 'unchanged' };

    const absDiff = Math.abs(diff);
    const formatted = formatSize(absDiff);

    if (diff > 0) {
        return { text: `+${formatted}`, type: 'increase' };
    } else {
        return { text: `-${formatted}`, type: 'decrease' };
    }
}

// Component to display size difference badge
function SizeDiffBadge({ diff }: { diff: { text: string; type: 'increase' | 'decrease' | 'unchanged' } }) {
    if (diff.type === 'unchanged') {
        return (
            <span className='flex items-center gap-1 text-muted-foreground'>
                <Minus className='size-3' />
                <span className='text-xs'>No change</span>
            </span>
        );
    }

    return (
        <span
            className={`flex items-center gap-1 ${diff.type === 'increase' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}
        >
            {diff.type === 'increase' ? <ArrowUp className='size-3' /> : <ArrowDown className='size-3' />}
            <span className='text-xs font-medium'>{diff.text}</span>
        </span>
    );
}

// Timeline node component
function TimelineNode({ isLatest, isDeleteMarker }: { isLatest: boolean; isDeleteMarker: boolean }) {
    return (
        <div className='relative flex flex-col items-center'>
            <div
                className={`flex size-8 items-center justify-center rounded-full border-2 ${
                    isDeleteMarker
                        ? 'border-destructive bg-destructive/10'
                        : isLatest
                          ? 'border-primary bg-primary/10'
                          : 'border-muted-foreground/30 bg-muted/50'
                }`}
            >
                {isDeleteMarker ? (
                    <XCircle className='size-4 text-destructive' />
                ) : isLatest ? (
                    <CheckCircle2 className='size-4 text-primary' />
                ) : (
                    <Clock className='size-4 text-muted-foreground' />
                )}
            </div>
        </div>
    );
}

// Version comparison component
function VersionComparison({ versions }: { versions: ObjectVersionInfo[] }) {
    const [selectedVersions, setSelectedVersions] = useState<Set<string>>(new Set());
    const [isExpanded, setIsExpanded] = useState(false);

    const toggleVersion = (versionId: string) => {
        const newSelected = new Set(selectedVersions);
        if (newSelected.has(versionId)) {
            newSelected.delete(versionId);
        } else if (newSelected.size < 2) {
            newSelected.add(versionId);
        }
        setSelectedVersions(newSelected);
    };

    const selectedList = Array.from(selectedVersions);
    const canCompare = selectedList.length === 2;

    const comparisonData = useMemo(() => {
        if (!canCompare) return null;
        const v1 = versions.find((v) => v.versionId === selectedList[0]);
        const v2 = versions.find((v) => v.versionId === selectedList[1]);
        if (!v1 || !v2) return null;

        const [older, newer] = new Date(v1.lastModified) < new Date(v2.lastModified) ? [v1, v2] : [v2, v1];

        return {
            older,
            newer,
            sizeDiff: newer.size - older.size,
            timeDiff: Math.abs(new Date(newer.lastModified).getTime() - new Date(older.lastModified).getTime()),
        };
    }, [selectedList, canCompare, versions]);

    if (versions.length < 2) return null;

    return (
        <Collapsible open={isExpanded} onOpenChange={setIsExpanded} className='mb-4'>
            <CollapsibleTrigger className='flex w-full items-center gap-2 rounded-lg border bg-muted/30 p-3 text-sm hover:bg-muted/50'>
                <GitCompare className='size-4' />
                <span className='font-medium'>Compare Versions</span>
                {isExpanded ? <ChevronDown className='ml-auto size-4' /> : <ChevronRight className='ml-auto size-4' />}
            </CollapsibleTrigger>
            <CollapsibleContent className='mt-2'>
                <div className='rounded-lg border bg-muted/20 p-3'>
                    <p className='mb-3 text-xs text-muted-foreground'>Select two versions to compare:</p>
                    <div className='mb-3 flex flex-wrap gap-2'>
                        {versions.slice(0, 5).map((v) => (
                            <Button
                                key={v.versionId}
                                variant={selectedVersions.has(v.versionId) ? 'default' : 'outline'}
                                size='sm'
                                className='h-7 text-xs'
                                onClick={() => toggleVersion(v.versionId)}
                                disabled={!selectedVersions.has(v.versionId) && selectedVersions.size >= 2}
                            >
                                {v.versionId.slice(0, 8)}...
                                {v.isLatest && (
                                    <Badge variant='secondary' className='ml-1 h-4 text-[9px]'>
                                        Latest
                                    </Badge>
                                )}
                            </Button>
                        ))}
                        {versions.length > 5 && <span className='self-center text-xs text-muted-foreground'>+{versions.length - 5} more</span>}
                    </div>

                    {canCompare && comparisonData && (
                        <div className='rounded-md border bg-background p-3'>
                            <div className='grid grid-cols-2 gap-4 text-xs'>
                                <div>
                                    <p className='mb-1 font-medium text-muted-foreground'>Older Version</p>
                                    <p className='font-mono text-[10px]'>{comparisonData.older.versionId.slice(0, 16)}...</p>
                                    <p className='text-muted-foreground'>{formatAbsoluteDate(comparisonData.older.lastModified)}</p>
                                    <p>{formatSize(comparisonData.older.size)}</p>
                                </div>
                                <div>
                                    <p className='mb-1 font-medium text-muted-foreground'>Newer Version</p>
                                    <p className='font-mono text-[10px]'>{comparisonData.newer.versionId.slice(0, 16)}...</p>
                                    <p className='text-muted-foreground'>{formatAbsoluteDate(comparisonData.newer.lastModified)}</p>
                                    <p>{formatSize(comparisonData.newer.size)}</p>
                                </div>
                            </div>
                            <div className='mt-3 flex items-center justify-between border-t pt-3'>
                                <div className='flex items-center gap-2'>
                                    <span className='text-xs text-muted-foreground'>Size difference:</span>
                                    <SizeDiffBadge
                                        diff={
                                            comparisonData.sizeDiff === 0
                                                ? { text: 'unchanged', type: 'unchanged' }
                                                : comparisonData.sizeDiff > 0
                                                  ? { text: `+${formatSize(comparisonData.sizeDiff)}`, type: 'increase' }
                                                  : { text: `-${formatSize(Math.abs(comparisonData.sizeDiff))}`, type: 'decrease' }
                                        }
                                    />
                                </div>
                                <div className='text-xs text-muted-foreground'>
                                    Time apart: {Math.floor(comparisonData.timeDiff / (1000 * 60 * 60 * 24))} days
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </CollapsibleContent>
        </Collapsible>
    );
}

export function ObjectVersionsSheet({ isOpen, bucketName, objectKey, connectionId, onClose, onVersionRestored }: ObjectVersionsSheetProps) {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [versions, setVersions] = useState<ObjectVersionInfo[]>([]);
    const [deleteMarkers, setDeleteMarkers] = useState<DeleteMarkerInfo[]>([]);
    const [actionInProgress, setActionInProgress] = useState<string | null>(null);
    const [deleteConfirmation, setDeleteConfirmation] = useState<{
        isOpen: boolean;
        versionId: string;
        isDeleteMarker: boolean;
    }>({ isOpen: false, versionId: '', isDeleteMarker: false });
    const [restoreConfirmation, setRestoreConfirmation] = useState<{
        isOpen: boolean;
        versionId: string;
    }>({ isOpen: false, versionId: '' });

    const fetchVersions = useCallback(async () => {
        if (!bucketName || !objectKey) return;

        setIsLoading(true);
        setError(null);

        try {
            const input: ListObjectVersionsInput = {
                bucketName,
                connectionId,
                prefix: objectKey,
                maxKeys: 100,
            };

            const response = await invoke<ListObjectVersionsResponse>('list_object_versions', { input });

            // Filter to only get versions for this specific object
            const objectVersions = response.versions.filter((v) => v.key === objectKey);
            const objectDeleteMarkers = response.deleteMarkers.filter((dm) => dm.key === objectKey);

            setVersions(objectVersions);
            setDeleteMarkers(objectDeleteMarkers);
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            setError(errorMessage);
        } finally {
            setIsLoading(false);
        }
    }, [bucketName, objectKey, connectionId]);

    useEffect(() => {
        if (isOpen && bucketName && objectKey) {
            fetchVersions();
        } else {
            setVersions([]);
            setDeleteMarkers([]);
            setError(null);
        }
    }, [isOpen, bucketName, objectKey, fetchVersions]);

    // Combine and sort versions and delete markers by date
    const combinedEntries: VersionEntry[] = useMemo(() => {
        return [
            ...versions.map((v) => ({ type: 'version' as const, data: v })),
            ...deleteMarkers.map((dm) => ({ type: 'deleteMarker' as const, data: dm })),
        ].sort((a, b) => {
            const dateA = new Date(a.data.lastModified).getTime();
            const dateB = new Date(b.data.lastModified).getTime();
            return dateB - dateA; // Most recent first
        });
    }, [versions, deleteMarkers]);

    // Create a map of version sizes for calculating differences
    const versionSizeMap = useMemo(() => {
        const sortedVersions = [...versions].sort((a, b) => new Date(a.lastModified).getTime() - new Date(b.lastModified).getTime());
        const map = new Map<string, number | undefined>();
        sortedVersions.forEach((v, index) => {
            map.set(v.versionId, index > 0 ? sortedVersions[index - 1].size : undefined);
        });
        return map;
    }, [versions]);

    const handleDeleteVersion = async (versionId: string, isDeleteMarker: boolean) => {
        setActionInProgress(versionId);
        try {
            const input: DeleteObjectVersionInput = {
                bucketName,
                connectionId,
                objectKey,
                versionId,
            };

            await invoke<DeleteObjectVersionResponse>('delete_object_version', { input });
            toast.success(isDeleteMarker ? 'Delete marker removed' : 'Version deleted permanently');
            fetchVersions();
            onVersionRestored?.();
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            toast.error(`Failed to delete: ${errorMessage}`);
        } finally {
            setActionInProgress(null);
            setDeleteConfirmation({ isOpen: false, versionId: '', isDeleteMarker: false });
        }
    };

    const handleRestoreVersion = async (versionId: string) => {
        setActionInProgress(versionId);
        try {
            const input: RestoreObjectVersionInput = {
                bucketName,
                connectionId,
                objectKey,
                versionId,
            };

            await invoke<RestoreObjectVersionResponse>('restore_object_version', { input });
            toast.success('Version restored successfully');
            fetchVersions();
            onVersionRestored?.();
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            toast.error(`Failed to restore: ${errorMessage}`);
        } finally {
            setActionInProgress(null);
            setRestoreConfirmation({ isOpen: false, versionId: '' });
        }
    };

    const displayName = objectKey.split('/').pop() || objectKey;

    // Calculate total storage used by all versions
    const totalVersionStorage = useMemo(() => {
        return versions.reduce((sum, v) => sum + v.size, 0);
    }, [versions]);

    return (
        <>
            <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
                <SheetContent className='w-[550px] sm:max-w-[550px]' data-testid='object-versions-sheet'>
                    <SheetHeader>
                        <SheetTitle className='flex items-center gap-2'>
                            <History className='size-5' />
                            Version Timeline
                        </SheetTitle>
                        <SheetDescription className='flex items-center gap-2'>
                            <FileIcon className='size-4' />
                            <span className='truncate'>{displayName}</span>
                        </SheetDescription>
                    </SheetHeader>

                    <div className='mt-4'>
                        {/* Summary stats */}
                        {!isLoading && !error && combinedEntries.length > 0 && (
                            <div className='mb-4 flex items-center gap-4 rounded-lg border bg-muted/30 p-3'>
                                <div className='text-center'>
                                    <p className='text-lg font-semibold'>{versions.length}</p>
                                    <p className='text-xs text-muted-foreground'>Versions</p>
                                </div>
                                <div className='h-8 w-px bg-border' />
                                <div className='text-center'>
                                    <p className='text-lg font-semibold'>{deleteMarkers.length}</p>
                                    <p className='text-xs text-muted-foreground'>Delete Markers</p>
                                </div>
                                <div className='h-8 w-px bg-border' />
                                <div className='text-center'>
                                    <p className='text-lg font-semibold'>{formatSize(totalVersionStorage)}</p>
                                    <p className='text-xs text-muted-foreground'>Total Storage</p>
                                </div>
                            </div>
                        )}

                        {/* Version comparison feature */}
                        {!isLoading && !error && versions.length >= 2 && <VersionComparison versions={versions} />}

                        {isLoading ? (
                            <div className='flex h-[300px] items-center justify-center'>
                                <div className='flex flex-col items-center gap-3'>
                                    <Loader2 className='size-8 animate-spin text-primary' />
                                    <span className='text-sm text-muted-foreground'>Loading version history...</span>
                                </div>
                            </div>
                        ) : error ? (
                            <div className='flex h-[300px] items-center justify-center'>
                                <div className='flex flex-col items-center gap-3 text-center'>
                                    <AlertCircle className='size-8 text-destructive' />
                                    <div className='space-y-1'>
                                        <p className='font-medium text-destructive'>Failed to load versions</p>
                                        <p className='text-sm text-muted-foreground'>{error}</p>
                                    </div>
                                    <Button variant='outline' size='sm' onClick={fetchVersions}>
                                        Try again
                                    </Button>
                                </div>
                            </div>
                        ) : combinedEntries.length === 0 ? (
                            <div className='flex h-[300px] flex-col items-center justify-center text-center'>
                                <History className='size-12 text-muted-foreground/50' />
                                <p className='mt-4 font-medium'>No versions found</p>
                                <p className='text-sm text-muted-foreground'>Versioning may not be enabled or this is a new object</p>
                            </div>
                        ) : (
                            <ScrollArea className='h-[calc(100vh-340px)]'>
                                <div className='relative pr-4'>
                                    {/* Timeline line */}
                                    <div className='absolute top-4 left-4 h-[calc(100%-32px)] w-0.5 bg-border' />

                                    {/* Timeline entries */}
                                    <div className='space-y-1'>
                                        {combinedEntries.map((entry, index) => {
                                            const isDeleteMarker = entry.type === 'deleteMarker';
                                            const versionId = entry.data.versionId;
                                            const isLatest = entry.data.isLatest;
                                            const isActionInProgress = actionInProgress === versionId;
                                            const previousSize = !isDeleteMarker ? versionSizeMap.get(versionId) : undefined;
                                            const sizeDiff = !isDeleteMarker ? formatSizeDifference(entry.data.size, previousSize) : null;
                                            const owner = entry.data.owner;

                                            return (
                                                <div
                                                    key={`${entry.type}-${versionId}`}
                                                    className='relative flex gap-4 pb-4'
                                                    data-testid={`version-entry-${index}`}
                                                >
                                                    {/* Timeline node */}
                                                    <TimelineNode isLatest={isLatest} isDeleteMarker={isDeleteMarker} />

                                                    {/* Content card */}
                                                    <div
                                                        className={`flex-1 rounded-lg border p-4 transition-colors ${
                                                            isDeleteMarker
                                                                ? 'border-destructive/30 bg-destructive/5 hover:bg-destructive/10'
                                                                : isLatest
                                                                  ? 'border-primary/30 bg-primary/5 hover:bg-primary/10'
                                                                  : 'hover:bg-muted/50'
                                                        }`}
                                                    >
                                                        {/* Header row */}
                                                        <div className='flex items-start justify-between gap-2'>
                                                            <div className='min-w-0 flex-1'>
                                                                <div className='flex flex-wrap items-center gap-2'>
                                                                    <Tooltip>
                                                                        <TooltipTrigger>
                                                                            <span className='font-mono text-xs text-muted-foreground'>
                                                                                {versionId.slice(0, 16)}...
                                                                            </span>
                                                                        </TooltipTrigger>
                                                                        <TooltipContent>
                                                                            <p className='font-mono text-xs'>{versionId}</p>
                                                                        </TooltipContent>
                                                                    </Tooltip>
                                                                    {isLatest && (
                                                                        <Badge variant='default' className='bg-primary/10 text-primary'>
                                                                            Current
                                                                        </Badge>
                                                                    )}
                                                                    {isDeleteMarker && <Badge variant='destructive'>Deleted</Badge>}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Metadata row */}
                                                        <div className='mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground'>
                                                            {/* Time info */}
                                                            <Tooltip>
                                                                <TooltipTrigger className='flex items-center gap-1'>
                                                                    <Clock className='size-3' />
                                                                    <span>{formatRelativeTime(entry.data.lastModified)}</span>
                                                                </TooltipTrigger>
                                                                <TooltipContent>
                                                                    <p>{formatAbsoluteDate(entry.data.lastModified)}</p>
                                                                </TooltipContent>
                                                            </Tooltip>

                                                            {/* Owner/modifier info */}
                                                            {owner && (
                                                                <Tooltip>
                                                                    <TooltipTrigger className='flex items-center gap-1'>
                                                                        <User className='size-3' />
                                                                        <span className='max-w-[120px] truncate'>{owner}</span>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent>
                                                                        <p>Modified by: {owner}</p>
                                                                    </TooltipContent>
                                                                </Tooltip>
                                                            )}

                                                            {/* Size info for versions */}
                                                            {entry.type === 'version' && (
                                                                <span className='flex items-center gap-1'>
                                                                    <span>{formatSize(entry.data.size)}</span>
                                                                    {sizeDiff && (
                                                                        <span className='ml-1'>
                                                                            <SizeDiffBadge diff={sizeDiff} />
                                                                        </span>
                                                                    )}
                                                                </span>
                                                            )}
                                                        </div>

                                                        {/* Actions row */}
                                                        <div className='mt-3 flex items-center gap-2'>
                                                            {!isDeleteMarker && !isLatest && (
                                                                <Button
                                                                    variant='outline'
                                                                    size='sm'
                                                                    className='h-7 text-xs'
                                                                    onClick={() => setRestoreConfirmation({ isOpen: true, versionId })}
                                                                    disabled={isActionInProgress}
                                                                    data-testid={`restore-btn-${index}`}
                                                                >
                                                                    {isActionInProgress ? (
                                                                        <Loader2 className='mr-1.5 size-3 animate-spin' />
                                                                    ) : (
                                                                        <RotateCcw className='mr-1.5 size-3' />
                                                                    )}
                                                                    Restore
                                                                </Button>
                                                            )}
                                                            {isDeleteMarker && isLatest && (
                                                                <Button
                                                                    variant='outline'
                                                                    size='sm'
                                                                    className='h-7 text-xs'
                                                                    onClick={() =>
                                                                        setDeleteConfirmation({
                                                                            isOpen: true,
                                                                            versionId,
                                                                            isDeleteMarker: true,
                                                                        })
                                                                    }
                                                                    disabled={isActionInProgress}
                                                                    data-testid={`undelete-btn-${index}`}
                                                                >
                                                                    {isActionInProgress ? (
                                                                        <Loader2 className='mr-1.5 size-3 animate-spin' />
                                                                    ) : (
                                                                        <RotateCcw className='mr-1.5 size-3' />
                                                                    )}
                                                                    Undelete
                                                                </Button>
                                                            )}
                                                            {!isLatest && (
                                                                <Button
                                                                    variant='ghost'
                                                                    size='sm'
                                                                    className='h-7 text-xs text-destructive hover:text-destructive'
                                                                    onClick={() =>
                                                                        setDeleteConfirmation({
                                                                            isOpen: true,
                                                                            versionId,
                                                                            isDeleteMarker,
                                                                        })
                                                                    }
                                                                    disabled={isActionInProgress}
                                                                    data-testid={`delete-btn-${index}`}
                                                                >
                                                                    <Trash2 className='mr-1.5 size-3' />
                                                                    {isDeleteMarker ? 'Remove Marker' : 'Delete Permanently'}
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </ScrollArea>
                        )}
                    </div>
                </SheetContent>
            </Sheet>

            {/* Delete Confirmation Dialog */}
            <AlertDialog
                open={deleteConfirmation.isOpen}
                onOpenChange={(open) => !open && setDeleteConfirmation({ isOpen: false, versionId: '', isDeleteMarker: false })}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{deleteConfirmation.isDeleteMarker ? 'Remove Delete Marker?' : 'Delete Version Permanently?'}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {deleteConfirmation.isDeleteMarker
                                ? 'Removing the delete marker will restore access to previous versions of this object.'
                                : 'This action cannot be undone. This version will be permanently deleted from storage.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => handleDeleteVersion(deleteConfirmation.versionId, deleteConfirmation.isDeleteMarker)}
                            className={deleteConfirmation.isDeleteMarker ? '' : 'bg-destructive hover:bg-destructive/90'}
                        >
                            {deleteConfirmation.isDeleteMarker ? 'Remove Marker' : 'Delete Permanently'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Restore Confirmation Dialog */}
            <AlertDialog open={restoreConfirmation.isOpen} onOpenChange={(open) => !open && setRestoreConfirmation({ isOpen: false, versionId: '' })}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Restore This Version?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will copy the selected version and make it the new current version. The existing current version will be preserved as a
                            previous version in the timeline.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleRestoreVersion(restoreConfirmation.versionId)}>Restore Version</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
