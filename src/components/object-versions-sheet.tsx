import { useEffect, useState, useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { History, AlertCircle, Loader2, Trash2, RotateCcw, ChevronRight, FileIcon, AlertTriangle, Clock, Tag } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';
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
    const combinedEntries: VersionEntry[] = [
        ...versions.map((v) => ({ type: 'version' as const, data: v })),
        ...deleteMarkers.map((dm) => ({ type: 'deleteMarker' as const, data: dm })),
    ].sort((a, b) => {
        const dateA = new Date(a.data.lastModified).getTime();
        const dateB = new Date(b.data.lastModified).getTime();
        return dateB - dateA; // Most recent first
    });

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

    const formatSize = (bytes: number): string => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const formatDate = (dateString: string): string => {
        try {
            return new Date(dateString).toLocaleString();
        } catch {
            return dateString;
        }
    };

    const displayName = objectKey.split('/').pop() || objectKey;

    return (
        <>
            <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
                <SheetContent className='w-[500px] sm:max-w-[500px]' data-testid='object-versions-sheet'>
                    <SheetHeader>
                        <SheetTitle className='flex items-center gap-2'>
                            <History className='size-5' />
                            Object Versions
                        </SheetTitle>
                        <SheetDescription className='flex items-center gap-2'>
                            <FileIcon className='size-4' />
                            {displayName}
                        </SheetDescription>
                    </SheetHeader>

                    <div className='mt-6'>
                        {isLoading ? (
                            <div className='flex h-[300px] items-center justify-center'>
                                <div className='flex flex-col items-center gap-3'>
                                    <Loader2 className='size-8 animate-spin text-primary' />
                                    <span className='text-sm text-muted-foreground'>Loading versions...</span>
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
                            <ScrollArea className='h-[calc(100vh-200px)]'>
                                <div className='space-y-3 pr-4'>
                                    {combinedEntries.map((entry) => {
                                        const isDeleteMarker = entry.type === 'deleteMarker';
                                        const versionId = entry.data.versionId;
                                        const isLatest = entry.data.isLatest;
                                        const isActionInProgress = actionInProgress === versionId;

                                        return (
                                            <div
                                                key={`${entry.type}-${versionId}`}
                                                className={`rounded-lg border p-4 ${
                                                    isDeleteMarker ? 'border-destructive/30 bg-destructive/5' : isLatest ? 'border-primary/30 bg-primary/5' : ''
                                                }`}
                                            >
                                                <div className='flex items-start justify-between'>
                                                    <div className='space-y-1'>
                                                        <div className='flex items-center gap-2'>
                                                            {isDeleteMarker ? (
                                                                <AlertTriangle className='size-4 text-destructive' />
                                                            ) : (
                                                                <ChevronRight className='size-4 text-muted-foreground' />
                                                            )}
                                                            <span className='font-mono text-xs text-muted-foreground'>{versionId.slice(0, 20)}...</span>
                                                            {isLatest && (
                                                                <Badge variant='default' className='bg-primary/10 text-primary'>
                                                                    Latest
                                                                </Badge>
                                                            )}
                                                            {isDeleteMarker && <Badge variant='destructive'>Delete Marker</Badge>}
                                                        </div>
                                                        <div className='flex items-center gap-4 text-xs text-muted-foreground'>
                                                            <span className='flex items-center gap-1'>
                                                                <Clock className='size-3' />
                                                                {formatDate(entry.data.lastModified)}
                                                            </span>
                                                            {entry.type === 'version' && (
                                                                <span className='flex items-center gap-1'>
                                                                    <Tag className='size-3' />
                                                                    {formatSize(entry.data.size)}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Actions */}
                                                <div className='mt-3 flex items-center gap-2'>
                                                    {!isDeleteMarker && !isLatest && (
                                                        <Button
                                                            variant='outline'
                                                            size='sm'
                                                            onClick={() => setRestoreConfirmation({ isOpen: true, versionId })}
                                                            disabled={isActionInProgress}
                                                        >
                                                            {isActionInProgress ? (
                                                                <Loader2 className='mr-2 size-3 animate-spin' />
                                                            ) : (
                                                                <RotateCcw className='mr-2 size-3' />
                                                            )}
                                                            Restore
                                                        </Button>
                                                    )}
                                                    {isDeleteMarker && isLatest && (
                                                        <Button
                                                            variant='outline'
                                                            size='sm'
                                                            onClick={() =>
                                                                setDeleteConfirmation({
                                                                    isOpen: true,
                                                                    versionId,
                                                                    isDeleteMarker: true,
                                                                })
                                                            }
                                                            disabled={isActionInProgress}
                                                        >
                                                            {isActionInProgress ? (
                                                                <Loader2 className='mr-2 size-3 animate-spin' />
                                                            ) : (
                                                                <RotateCcw className='mr-2 size-3' />
                                                            )}
                                                            Undelete
                                                        </Button>
                                                    )}
                                                    {!isLatest && (
                                                        <Button
                                                            variant='ghost'
                                                            size='sm'
                                                            className='text-destructive hover:text-destructive'
                                                            onClick={() =>
                                                                setDeleteConfirmation({
                                                                    isOpen: true,
                                                                    versionId,
                                                                    isDeleteMarker,
                                                                })
                                                            }
                                                            disabled={isActionInProgress}
                                                        >
                                                            <Trash2 className='mr-2 size-3' />
                                                            Delete
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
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
                                : 'This action cannot be undone. This version will be permanently deleted.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => handleDeleteVersion(deleteConfirmation.versionId, deleteConfirmation.isDeleteMarker)}
                            className={deleteConfirmation.isDeleteMarker ? '' : 'bg-destructive hover:bg-destructive/90'}
                        >
                            {deleteConfirmation.isDeleteMarker ? 'Remove Marker' : 'Delete'}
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
                            This will copy the selected version and make it the new latest version. The current latest version will be preserved as a previous
                            version.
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
