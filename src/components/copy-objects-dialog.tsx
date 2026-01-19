import { useState, useCallback, useEffect, useMemo } from 'react';
import { Copy, FolderInput, Loader2, CheckCircle2, XCircle, Database, ChevronRight, Move } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress, ProgressTrack, ProgressIndicator } from '@/components/ui/progress';

import type { S3Bucket } from '@/types/bucket';
import type { CopyObjectInput, CopyObjectResponse, S3ObjectInfo, DeleteObjectsInput, DeleteObjectsResponse } from '@/types/object';

/** Operation mode - either copy or move (move = copy + delete source) */
export type CopyMoveMode = 'copy' | 'move';

interface CopyObjectsDialogProps {
    isOpen: boolean;
    onClose: () => void;
    /** Source bucket name */
    sourceBucket: string;
    /** Objects to copy/move */
    objects: S3ObjectInfo[];
    /** Connection ID to use */
    connectionId: string;
    /** Current prefix in source bucket (used for calculating relative paths) */
    sourcePrefix?: string;
    /** Callback when copy/move operation completes */
    onCopyComplete?: () => void;
    /** Operation mode - 'copy' (default) or 'move' */
    mode?: CopyMoveMode;
}

interface CopyResult {
    key: string;
    success: boolean;
    error?: string;
    /** For move operations: whether the source was successfully deleted */
    sourceDeleted?: boolean;
    /** For move operations: error during source deletion */
    deleteError?: string;
}

type CopyStatus = 'idle' | 'copying' | 'deleting' | 'completed' | 'error';

export function CopyObjectsDialog({
    isOpen,
    onClose,
    sourceBucket,
    objects,
    connectionId,
    sourcePrefix = '',
    onCopyComplete,
    mode = 'copy',
}: CopyObjectsDialogProps) {
    // Determine if this is a move operation
    const isMove = mode === 'move';

    // Destination state
    const [destinationBucket, setDestinationBucket] = useState<string>(sourceBucket);
    const [destinationPrefix, setDestinationPrefix] = useState<string>('');
    const [buckets, setBuckets] = useState<S3Bucket[]>([]);
    const [isLoadingBuckets, setIsLoadingBuckets] = useState(false);

    // Copy operation state
    const [status, setStatus] = useState<CopyStatus>('idle');
    const [results, setResults] = useState<CopyResult[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);

    // Reset state when dialog opens
    useEffect(() => {
        if (isOpen) {
            setDestinationBucket(sourceBucket);
            setDestinationPrefix(sourcePrefix);
            setStatus('idle');
            setResults([]);
            setCurrentIndex(0);
            fetchBuckets();
        }
    }, [isOpen, sourceBucket, sourcePrefix]);

    // Fetch available buckets
    const fetchBuckets = useCallback(async () => {
        setIsLoadingBuckets(true);
        try {
            const response = await invoke<{ buckets: S3Bucket[] }>('list_buckets', {
                input: { connectionId },
            });
            setBuckets(response.buckets);
        } catch (error) {
            console.error('Failed to fetch buckets:', error);
            toast.error('Failed to load buckets');
        } finally {
            setIsLoadingBuckets(false);
        }
    }, [connectionId]);

    // Calculate destination key for an object
    const getDestinationKey = useCallback(
        (sourceKey: string): string => {
            // Get the relative path from the source prefix
            const relativePath = sourceKey.startsWith(sourcePrefix) ? sourceKey.slice(sourcePrefix.length) : sourceKey;

            // Combine with destination prefix
            if (destinationPrefix) {
                // Ensure prefix ends with / if it's not empty
                const normalizedPrefix = destinationPrefix.endsWith('/') ? destinationPrefix : `${destinationPrefix}/`;
                return `${normalizedPrefix}${relativePath}`;
            }
            return relativePath;
        },
        [sourcePrefix, destinationPrefix],
    );

    // Preview of what will be copied
    const copyPreview = useMemo(() => {
        return objects.slice(0, 5).map((obj) => ({
            source: obj.key,
            destination: getDestinationKey(obj.key),
        }));
    }, [objects, getDestinationKey]);

    // Validate copy operation
    const canCopy = useMemo(() => {
        if (objects.length === 0) return false;
        if (!destinationBucket) return false;

        // Check if copying to the same location (would overwrite itself)
        if (destinationBucket === sourceBucket) {
            const sameLocation = objects.every((obj) => {
                const destKey = getDestinationKey(obj.key);
                return destKey === obj.key;
            });
            if (sameLocation) return false;
        }

        return true;
    }, [objects, destinationBucket, sourceBucket, getDestinationKey]);

    // Handle copy/move operation
    const handleCopy = useCallback(async () => {
        if (!canCopy) return;

        setStatus('copying');
        setResults([]);
        setCurrentIndex(0);

        const copyResults: CopyResult[] = [];

        // Phase 1: Copy all objects
        for (let i = 0; i < objects.length; i++) {
            setCurrentIndex(i);
            const obj = objects[i];
            const destinationKey = getDestinationKey(obj.key);

            try {
                const input: CopyObjectInput = {
                    connectionId,
                    sourceBucket,
                    sourceKey: obj.key,
                    destinationBucket,
                    destinationKey,
                };

                await invoke<CopyObjectResponse>('copy_object', { input });

                copyResults.push({
                    key: obj.key,
                    success: true,
                });
            } catch (error) {
                copyResults.push({
                    key: obj.key,
                    success: false,
                    error: error instanceof Error ? error.message : String(error),
                });
            }

            setResults([...copyResults]);
        }

        const successCount = copyResults.filter((r) => r.success).length;
        const failCount = copyResults.filter((r) => !r.success).length;

        // Phase 2: For move operations, delete successfully copied source objects
        if (isMove && successCount > 0) {
            setStatus('deleting');

            // Only delete objects that were successfully copied
            const successfullyCopiedKeys = copyResults.filter((r) => r.success).map((r) => r.key);

            try {
                const deleteInput: DeleteObjectsInput = {
                    connectionId,
                    bucketName: sourceBucket,
                    objectKeys: successfullyCopiedKeys,
                };

                const deleteResponse = await invoke<DeleteObjectsResponse>('delete_objects', { input: deleteInput });

                // Update results with deletion status
                const updatedResults = copyResults.map((result) => {
                    if (!result.success) {
                        // Copy failed, nothing to delete
                        return result;
                    }

                    // Find the delete result for this key
                    const deleteResult = deleteResponse.results.find((dr) => dr.objectKey === result.key);
                    if (deleteResult) {
                        return {
                            ...result,
                            sourceDeleted: deleteResult.success,
                            deleteError: deleteResult.error,
                        };
                    }

                    // Key wasn't in delete response (shouldn't happen)
                    return {
                        ...result,
                        sourceDeleted: false,
                        deleteError: 'Source deletion status unknown',
                    };
                });

                setResults(updatedResults);

                // Count delete results
                const deleteSuccessCount = updatedResults.filter((r) => r.sourceDeleted).length;
                const deleteFailCount = successCount - deleteSuccessCount;

                if (failCount === 0 && deleteFailCount === 0) {
                    setStatus('completed');
                    toast.success(`Successfully moved ${successCount} ${successCount === 1 ? 'object' : 'objects'}`);
                } else if (deleteFailCount > 0) {
                    setStatus('completed');
                    toast.warning(
                        `Moved ${deleteSuccessCount} objects. ${deleteFailCount} source ${deleteFailCount === 1 ? 'file was' : 'files were'} copied but not deleted (duplicates may exist).`,
                    );
                } else {
                    setStatus('completed');
                    toast.warning(`Moved ${deleteSuccessCount} objects, ${failCount} failed to copy`);
                }
            } catch (error) {
                // Bulk delete failed entirely
                const updatedResults = copyResults.map((result) => ({
                    ...result,
                    sourceDeleted: false,
                    deleteError: result.success ? (error instanceof Error ? error.message : String(error)) : undefined,
                }));
                setResults(updatedResults);
                setStatus('completed');
                toast.warning(
                    `Copied ${successCount} objects but failed to delete sources. Duplicates may exist. Error: ${error instanceof Error ? error.message : String(error)}`,
                );
            }
        } else {
            // Regular copy operation (not move)
            if (failCount === 0) {
                setStatus('completed');
                toast.success(`Successfully copied ${successCount} ${successCount === 1 ? 'object' : 'objects'}`);
            } else if (successCount === 0) {
                setStatus('error');
                toast.error(`Failed to copy all objects`);
            } else {
                setStatus('completed');
                toast.warning(`Copied ${successCount} objects, ${failCount} failed`);
            }
        }

        onCopyComplete?.();
    }, [canCopy, objects, connectionId, sourceBucket, destinationBucket, getDestinationKey, onCopyComplete, isMove]);

    // Handle close
    const handleClose = useCallback(() => {
        if (status === 'copying' || status === 'deleting') {
            // Don't allow closing while operation is in progress
            return;
        }
        onClose();
    }, [status, onClose]);

    // Progress calculation
    const progress = useMemo(() => {
        if (objects.length === 0) return 0;
        if (status === 'completed' || status === 'error') return 100;
        return Math.round((currentIndex / objects.length) * 100);
    }, [currentIndex, objects.length, status]);

    const successCount = results.filter((r) => r.success).length;
    const failCount = results.filter((r) => !r.success).length;

    // Operation labels based on mode
    const operationLabel = isMove ? 'Move' : 'Copy';
    const operationLabelLower = isMove ? 'move' : 'copy';
    const operationLabelPast = isMove ? 'moved' : 'copied';

    // Status description
    const getStatusDescription = () => {
        if (status === 'idle') {
            return `Select a destination for the ${operationLabelLower === 'move' ? 'objects to move' : 'copied objects'}.`;
        }
        if (status === 'copying') {
            return `Copying objects... (${currentIndex + 1}/${objects.length})`;
        }
        if (status === 'deleting') {
            return 'Deleting source objects...';
        }
        if (status === 'completed') {
            return `${operationLabel} operation completed.`;
        }
        return `${operationLabel} operation encountered errors.`;
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='sm:max-w-lg' data-testid={isMove ? 'move-objects-dialog' : 'copy-objects-dialog'}>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        {isMove ? <Move className='size-5 text-primary' /> : <Copy className='size-5 text-primary' />}
                        {operationLabel} {objects.length} {objects.length === 1 ? 'Object' : 'Objects'}
                    </DialogTitle>
                    <DialogDescription>{getStatusDescription()}</DialogDescription>
                </DialogHeader>

                {status === 'idle' && (
                    <div className='space-y-4 py-4'>
                        {/* Source info */}
                        <div className='rounded-md border bg-muted/30 p-3'>
                            <Label className='mb-2 block text-xs font-medium text-muted-foreground'>Source</Label>
                            <div className='flex items-center gap-2 text-sm'>
                                <Database className='size-4 text-muted-foreground' />
                                <span className='font-medium'>{sourceBucket}</span>
                                {sourcePrefix && (
                                    <>
                                        <ChevronRight className='size-3 text-muted-foreground' />
                                        <span className='text-muted-foreground'>{sourcePrefix}</span>
                                    </>
                                )}
                            </div>
                            <p className='mt-1 text-xs text-muted-foreground'>
                                {objects.length} {objects.length === 1 ? 'object' : 'objects'} selected
                            </p>
                        </div>

                        {/* Destination bucket */}
                        <div className='space-y-2'>
                            <Label htmlFor='destination-bucket' className='text-sm font-medium'>
                                Destination Bucket
                            </Label>
                            <Select value={destinationBucket} onValueChange={(value) => value && setDestinationBucket(value)} disabled={isLoadingBuckets}>
                                <SelectTrigger className='w-full' data-testid='destination-bucket-select'>
                                    <SelectValue>{isLoadingBuckets ? 'Loading buckets...' : destinationBucket || 'Select a bucket'}</SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                    {buckets.map((bucket) => (
                                        <SelectItem key={bucket.name} value={bucket.name} data-testid={`bucket-option-${bucket.name}`}>
                                            <Database className='size-4 text-muted-foreground' />
                                            <span>{bucket.name}</span>
                                            {bucket.name === sourceBucket && <span className='ml-2 text-xs text-muted-foreground'>(source)</span>}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Destination prefix/folder */}
                        <div className='space-y-2'>
                            <Label htmlFor='destination-prefix' className='text-sm font-medium'>
                                Destination Folder (Optional)
                            </Label>
                            <div className='flex items-center gap-2'>
                                <FolderInput className='size-4 text-muted-foreground' />
                                <Input
                                    id='destination-prefix'
                                    value={destinationPrefix}
                                    onChange={(e) => setDestinationPrefix(e.target.value)}
                                    placeholder='e.g., backup/ or archive/2024/'
                                    data-testid='destination-prefix-input'
                                />
                            </div>
                            <p className='text-xs text-muted-foreground'>
                                Leave empty to {operationLabelLower} to the bucket root. Include trailing slash for folders.
                            </p>
                        </div>

                        {/* Copy/Move preview */}
                        {copyPreview.length > 0 && (
                            <div className='space-y-2'>
                                <Label className='text-sm font-medium'>Preview</Label>
                                <div className='max-h-32 overflow-y-auto rounded-md border bg-muted/30 p-2 text-xs'>
                                    {copyPreview.map((item, index) => (
                                        <div key={index} className='flex items-center gap-2 py-1'>
                                            <span className='truncate text-muted-foreground'>{item.source}</span>
                                            <ChevronRight className='size-3 shrink-0 text-muted-foreground' />
                                            <span className='truncate font-medium'>{item.destination}</span>
                                        </div>
                                    ))}
                                    {objects.length > 5 && <p className='mt-1 text-muted-foreground'>...and {objects.length - 5} more</p>}
                                </div>
                            </div>
                        )}

                        {/* Move warning - source files will be deleted */}
                        {isMove && canCopy && (
                            <div className='rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-600 dark:text-amber-400'>
                                <strong>Note:</strong> Source files will be deleted after successful copy. This operation cannot be undone.
                            </div>
                        )}

                        {/* Validation warning */}
                        {!canCopy && objects.length > 0 && destinationBucket === sourceBucket && (
                            <div className='rounded-md border border-yellow-500/50 bg-yellow-500/10 p-3 text-sm text-yellow-600 dark:text-yellow-400'>
                                Cannot {operationLabelLower} objects to the same location. Please change the destination folder.
                            </div>
                        )}
                    </div>
                )}

                {/* Progress state */}
                {(status === 'copying' || status === 'deleting' || status === 'completed' || status === 'error') && (
                    <div className='space-y-4 py-4'>
                        {/* Progress bar */}
                        <div className='space-y-2'>
                            <div className='flex items-center justify-between text-sm'>
                                <span className='text-muted-foreground'>
                                    {status === 'copying'
                                        ? `Copying ${currentIndex + 1} of ${objects.length}...`
                                        : status === 'deleting'
                                          ? 'Deleting source files...'
                                          : `${operationLabel} complete`}
                                </span>
                                <span className='font-medium'>{progress}%</span>
                            </div>
                            <Progress value={progress}>
                                <ProgressTrack>
                                    <ProgressIndicator />
                                </ProgressTrack>
                            </Progress>
                        </div>

                        {/* Results summary */}
                        {results.length > 0 && (
                            <div className='flex flex-wrap items-center gap-4 text-sm'>
                                {successCount > 0 && (
                                    <div className='flex items-center gap-1 text-green-600 dark:text-green-400'>
                                        <CheckCircle2 className='size-4' />
                                        <span>
                                            {successCount} {operationLabelPast}
                                        </span>
                                    </div>
                                )}
                                {failCount > 0 && (
                                    <div className='flex items-center gap-1 text-destructive'>
                                        <div className='flex size-5 items-center justify-center rounded-full bg-destructive/10'>
                                            <XCircle className='size-3' />
                                        </div>
                                        <span>{failCount} failed</span>
                                    </div>
                                )}
                                {/* Show delete status for move operations */}
                                {isMove && results.some((r) => r.sourceDeleted === false && r.success) && (
                                    <div className='flex items-center gap-1 text-amber-600 dark:text-amber-400'>
                                        <XCircle className='size-4' />
                                        <span>{results.filter((r) => r.sourceDeleted === false && r.success).length} source(s) not deleted</span>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Failed items details */}
                        {failCount > 0 && status !== 'copying' && status !== 'deleting' && (
                            <div className='space-y-2'>
                                <Label className='text-sm font-medium text-destructive'>Failed Objects</Label>
                                <div className='max-h-32 overflow-y-auto rounded-md border border-destructive/50 bg-destructive/10 p-2 text-xs'>
                                    {results
                                        .filter((r) => !r.success)
                                        .map((result, index) => (
                                            <div key={index} className='py-1'>
                                                <span className='font-medium'>{result.key}</span>
                                                {result.error && <span className='ml-2 text-destructive'>{result.error}</span>}
                                            </div>
                                        ))}
                                </div>
                            </div>
                        )}

                        {/* Source deletion failures (for move operations) */}
                        {isMove && status !== 'copying' && status !== 'deleting' && results.some((r) => r.success && r.sourceDeleted === false) && (
                            <div className='space-y-2'>
                                <Label className='text-sm font-medium text-amber-600 dark:text-amber-400'>Source Deletion Warnings</Label>
                                <div className='max-h-32 overflow-y-auto rounded-md border border-amber-500/50 bg-amber-500/10 p-2 text-xs'>
                                    {results
                                        .filter((r) => r.success && r.sourceDeleted === false)
                                        .map((result, index) => (
                                            <div key={index} className='py-1'>
                                                <span className='font-medium'>{result.key}</span>
                                                <span className='ml-2 text-amber-600 dark:text-amber-400'>
                                                    Copied but source not deleted{result.deleteError ? `: ${result.deleteError}` : ''}
                                                </span>
                                            </div>
                                        ))}
                                </div>
                                <p className='text-xs text-muted-foreground'>
                                    These files were copied successfully but the source could not be deleted. You may need to delete them manually.
                                </p>
                            </div>
                        )}
                    </div>
                )}

                <DialogFooter>
                    {status === 'idle' && (
                        <>
                            <Button variant='outline' onClick={handleClose} data-testid={isMove ? 'cancel-move-btn' : 'cancel-copy-btn'}>
                                Cancel
                            </Button>
                            <Button onClick={handleCopy} disabled={!canCopy || isLoadingBuckets} data-testid={isMove ? 'start-move-btn' : 'start-copy-btn'}>
                                {isLoadingBuckets ? (
                                    <>
                                        <Loader2 className='mr-1 size-4 animate-spin' />
                                        Loading...
                                    </>
                                ) : (
                                    <>
                                        {isMove ? <Move className='mr-1 size-4' /> : <Copy className='mr-1 size-4' />}
                                        {operationLabel} {objects.length} {objects.length === 1 ? 'Object' : 'Objects'}
                                    </>
                                )}
                            </Button>
                        </>
                    )}
                    {(status === 'copying' || status === 'deleting') && (
                        <Button variant='outline' disabled>
                            <Loader2 className='mr-1 size-4 animate-spin' />
                            {status === 'copying' ? 'Copying...' : 'Deleting sources...'}
                        </Button>
                    )}
                    {(status === 'completed' || status === 'error') && (
                        <Button onClick={handleClose} data-testid={isMove ? 'close-move-btn' : 'close-copy-btn'}>
                            Close
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
