import { useState, useCallback, useEffect } from 'react';
import { Database, Loader2, CheckCircle2, AlertTriangle, Save, Info, Clock, DollarSign } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';

import type { CopyObjectInput, CopyObjectResponse, StorageClass } from '@/types/object';

interface ChangeStorageClassDialogProps {
    isOpen: boolean;
    onClose: () => void;
    /** Bucket name containing the object */
    bucketName: string;
    /** Connection ID to use */
    connectionId: string;
    /** Object key to change storage class for */
    objectKey: string;
    /** Display name for the object */
    displayName: string;
    /** Current storage class of the object */
    currentStorageClass?: string;
    /** Callback when storage class is updated successfully */
    onStorageClassUpdated?: () => void;
}

type DialogStatus = 'idle' | 'saving' | 'completed' | 'error';

/** Storage class information including pricing and retrieval details */
interface StorageClassInfo {
    value: StorageClass;
    displayName: string;
    description: string;
    /** Relative storage cost (1 = standard) */
    storageCost: string;
    /** Retrieval time estimate */
    retrievalTime: string;
    /** Minimum storage duration in days (0 = none) */
    minStorageDays: number;
    /** Whether this class has retrieval fees */
    hasRetrievalFees: boolean;
    /** Use case recommendation */
    useCase: string;
    /** Category for grouping */
    category: 'frequent' | 'infrequent' | 'archive';
}

/** Storage class options with pricing and retrieval information */
const STORAGE_CLASS_OPTIONS: StorageClassInfo[] = [
    {
        value: 'STANDARD',
        displayName: 'Standard',
        description: 'General-purpose storage for frequently accessed data',
        storageCost: '$$$$',
        retrievalTime: 'Instant',
        minStorageDays: 0,
        hasRetrievalFees: false,
        useCase: 'Frequently accessed data, websites, content distribution',
        category: 'frequent',
    },
    {
        value: 'INTELLIGENT_TIERING',
        displayName: 'Intelligent-Tiering',
        description: 'Automatically moves data between tiers based on access patterns',
        storageCost: '$$$-$',
        retrievalTime: 'Instant to minutes',
        minStorageDays: 0,
        hasRetrievalFees: false,
        useCase: 'Data with unknown or changing access patterns',
        category: 'frequent',
    },
    {
        value: 'STANDARD_IA',
        displayName: 'Standard-IA',
        description: 'Infrequent access with rapid retrieval when needed',
        storageCost: '$$',
        retrievalTime: 'Instant',
        minStorageDays: 30,
        hasRetrievalFees: true,
        useCase: 'Backups, disaster recovery, long-term storage',
        category: 'infrequent',
    },
    {
        value: 'ONEZONE_IA',
        displayName: 'One Zone-IA',
        description: 'Lower cost infrequent access stored in a single availability zone',
        storageCost: '$$',
        retrievalTime: 'Instant',
        minStorageDays: 30,
        hasRetrievalFees: true,
        useCase: 'Secondary backups, easily recreatable data',
        category: 'infrequent',
    },
    {
        value: 'GLACIER_IR',
        displayName: 'Glacier Instant Retrieval',
        description: 'Archive storage with instant retrieval access',
        storageCost: '$',
        retrievalTime: 'Instant',
        minStorageDays: 90,
        hasRetrievalFees: true,
        useCase: 'Archive data that needs immediate access when retrieved',
        category: 'archive',
    },
    {
        value: 'GLACIER',
        displayName: 'Glacier Flexible Retrieval',
        description: 'Low-cost archive storage with flexible retrieval options',
        storageCost: '$',
        retrievalTime: '1-5 minutes to 12 hours',
        minStorageDays: 90,
        hasRetrievalFees: true,
        useCase: 'Long-term archives, compliance data',
        category: 'archive',
    },
    {
        value: 'DEEP_ARCHIVE',
        displayName: 'Glacier Deep Archive',
        description: 'Lowest cost storage for rarely accessed data',
        storageCost: '¢',
        retrievalTime: '12-48 hours',
        minStorageDays: 180,
        hasRetrievalFees: true,
        useCase: 'Long-term regulatory archives, rarely accessed data',
        category: 'archive',
    },
    {
        value: 'REDUCED_REDUNDANCY',
        displayName: 'Reduced Redundancy',
        description: 'Lower redundancy for non-critical, reproducible data (deprecated)',
        storageCost: '$$$',
        retrievalTime: 'Instant',
        minStorageDays: 0,
        hasRetrievalFees: false,
        useCase: 'Not recommended - use Standard or One Zone-IA instead',
        category: 'frequent',
    },
];

/** Get storage class info by value */
function getStorageClassInfo(value: string): StorageClassInfo | undefined {
    return STORAGE_CLASS_OPTIONS.find((opt) => opt.value === value);
}

/** Get category display name */
function getCategoryDisplayName(category: 'frequent' | 'infrequent' | 'archive'): string {
    switch (category) {
        case 'frequent':
            return 'Frequent Access';
        case 'infrequent':
            return 'Infrequent Access';
        case 'archive':
            return 'Archive';
    }
}

/** Get cost badge color */
function getCostBadgeVariant(cost: string): 'default' | 'secondary' | 'destructive' | 'outline' {
    if (cost === '¢' || cost === '$') return 'secondary';
    if (cost === '$$') return 'outline';
    return 'default';
}

export function ChangeStorageClassDialog({
    isOpen,
    onClose,
    bucketName,
    connectionId,
    objectKey,
    displayName,
    currentStorageClass = 'STANDARD',
    onStorageClassUpdated,
}: ChangeStorageClassDialogProps) {
    const [status, setStatus] = useState<DialogStatus>('idle');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [selectedClass, setSelectedClass] = useState<StorageClass>(currentStorageClass as StorageClass);

    // Reset state when dialog opens
    useEffect(() => {
        if (isOpen) {
            setStatus('idle');
            setErrorMessage(null);
            setSelectedClass(currentStorageClass as StorageClass);
        }
    }, [isOpen, currentStorageClass]);

    // Handle save - uses CopyObject API to copy object to itself with new storage class
    const handleSave = useCallback(async () => {
        if (selectedClass === currentStorageClass) {
            toast.info('Storage class unchanged');
            onClose();
            return;
        }

        setStatus('saving');
        setErrorMessage(null);

        try {
            const input: CopyObjectInput = {
                connectionId,
                sourceBucket: bucketName,
                sourceKey: objectKey,
                destinationBucket: bucketName,
                destinationKey: objectKey,
                storageClass: selectedClass,
                metadataDirective: 'COPY', // Preserve metadata
            };

            await invoke<CopyObjectResponse>('copy_object', { input });

            setStatus('completed');
            toast.success(`Storage class changed to ${getStorageClassInfo(selectedClass)?.displayName ?? selectedClass}`);

            onStorageClassUpdated?.();
            setTimeout(() => {
                onClose();
            }, 500);
        } catch (error) {
            setStatus('error');
            const message = error instanceof Error ? error.message : String(error);
            setErrorMessage(message);
            toast.error(`Failed to change storage class: ${message}`);
        }
    }, [bucketName, connectionId, objectKey, selectedClass, currentStorageClass, onStorageClassUpdated, onClose]);

    // Handle close
    const handleClose = useCallback(() => {
        if (status === 'saving') {
            return; // Don't allow closing while saving
        }
        onClose();
    }, [status, onClose]);

    // Get current storage class info
    const currentInfo = getStorageClassInfo(currentStorageClass);
    const selectedInfo = getStorageClassInfo(selectedClass);

    // Check if changing to a higher minimum storage duration class
    const isUpgradingToArchive = selectedInfo && currentInfo && selectedInfo.minStorageDays > currentInfo.minStorageDays;

    // Group storage classes by category
    const groupedOptions = STORAGE_CLASS_OPTIONS.reduce(
        (acc, opt) => {
            if (!acc[opt.category]) {
                acc[opt.category] = [];
            }
            acc[opt.category].push(opt);
            return acc;
        },
        {} as Record<string, StorageClassInfo[]>,
    );

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='max-h-[90vh] sm:max-w-[650px]' data-testid='change-storage-class-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Database className='size-5 text-primary' />
                        Change Storage Class
                    </DialogTitle>
                    <DialogDescription className='truncate'>{displayName}</DialogDescription>
                </DialogHeader>

                {/* Idle state - show form */}
                {(status === 'idle' || status === 'error') && (
                    <ScrollArea className='max-h-[60vh] pr-4'>
                        <div className='space-y-6 py-4'>
                            {/* Current storage class info */}
                            <div className='space-y-2 rounded-md border bg-muted/30 p-3'>
                                <div className='flex items-center gap-2'>
                                    <span className='text-sm text-muted-foreground'>Current Storage Class:</span>
                                    <Badge variant='secondary'>{currentInfo?.displayName ?? currentStorageClass}</Badge>
                                </div>
                                {currentInfo && <p className='text-xs text-muted-foreground'>{currentInfo.description}</p>}
                            </div>

                            <Separator />

                            {/* Archive warning */}
                            {isUpgradingToArchive && selectedInfo && (
                                <Alert variant='default' data-testid='archive-warning'>
                                    <AlertTriangle className='size-4' />
                                    <AlertTitle>Archive Storage Warning</AlertTitle>
                                    <AlertDescription>
                                        <p>Moving to {selectedInfo.displayName} has the following implications:</p>
                                        <ul className='mt-2 list-inside list-disc space-y-1 text-sm'>
                                            <li>
                                                <strong>Minimum storage duration:</strong> {selectedInfo.minStorageDays} days
                                            </li>
                                            <li>
                                                <strong>Retrieval time:</strong> {selectedInfo.retrievalTime}
                                            </li>
                                            {selectedInfo.hasRetrievalFees && (
                                                <li>
                                                    <strong>Retrieval fees</strong> will apply when accessing data
                                                </li>
                                            )}
                                        </ul>
                                    </AlertDescription>
                                </Alert>
                            )}

                            {/* Storage class selection */}
                            <div className='space-y-4'>
                                <h3 className='text-sm font-semibold'>Select Storage Class</h3>

                                <RadioGroup
                                    value={selectedClass}
                                    onValueChange={(value) => setSelectedClass(value as StorageClass)}
                                    data-testid='storage-class-radio-group'
                                >
                                    {(['frequent', 'infrequent', 'archive'] as const).map((category) => (
                                        <div key={category} className='space-y-3'>
                                            <h4 className='text-xs font-medium tracking-wide text-muted-foreground uppercase'>
                                                {getCategoryDisplayName(category)}
                                            </h4>
                                            <div className='space-y-2'>
                                                {groupedOptions[category]?.map((option) => (
                                                    <div
                                                        key={option.value}
                                                        className={`flex items-start space-x-3 rounded-md border p-3 transition-colors ${
                                                            selectedClass === option.value
                                                                ? 'border-primary bg-primary/5'
                                                                : 'border-transparent hover:bg-muted/50'
                                                        }`}
                                                    >
                                                        <RadioGroupItem
                                                            value={option.value}
                                                            id={`storage-${option.value}`}
                                                            data-testid={`storage-class-option-${option.value}`}
                                                            className='mt-1'
                                                        />
                                                        <div className='flex-1 space-y-2'>
                                                            <Label
                                                                htmlFor={`storage-${option.value}`}
                                                                className='flex cursor-pointer items-center gap-2 font-medium'
                                                            >
                                                                {option.displayName}
                                                                {option.value === currentStorageClass && (
                                                                    <Badge variant='outline' className='text-xs'>
                                                                        Current
                                                                    </Badge>
                                                                )}
                                                                {option.value === 'REDUCED_REDUNDANCY' && (
                                                                    <Badge variant='destructive' className='text-xs'>
                                                                        Deprecated
                                                                    </Badge>
                                                                )}
                                                            </Label>
                                                            <p className='text-sm text-muted-foreground'>{option.description}</p>

                                                            {/* Details grid */}
                                                            <div className='mt-2 grid grid-cols-2 gap-2 text-xs'>
                                                                <div className='flex items-center gap-1.5'>
                                                                    <DollarSign className='size-3 text-muted-foreground' />
                                                                    <span className='text-muted-foreground'>Cost:</span>
                                                                    <Badge variant={getCostBadgeVariant(option.storageCost)} className='px-1.5 py-0 text-xs'>
                                                                        {option.storageCost}
                                                                    </Badge>
                                                                </div>
                                                                <div className='flex items-center gap-1.5'>
                                                                    <Clock className='size-3 text-muted-foreground' />
                                                                    <span className='text-muted-foreground'>Retrieval:</span>
                                                                    <span className='font-medium'>{option.retrievalTime}</span>
                                                                </div>
                                                                {option.minStorageDays > 0 && (
                                                                    <div className='col-span-2 flex items-center gap-1.5'>
                                                                        <Info className='size-3 text-muted-foreground' />
                                                                        <span className='text-muted-foreground'>
                                                                            Min. {option.minStorageDays} days storage
                                                                            {option.hasRetrievalFees && ' • Retrieval fees apply'}
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </div>

                                                            {/* Use case */}
                                                            <div className='mt-1 flex items-start gap-1.5 text-xs'>
                                                                <Info className='mt-0.5 size-3 shrink-0 text-primary/70' />
                                                                <span className='text-muted-foreground'>{option.useCase}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </RadioGroup>
                            </div>

                            {/* Save error */}
                            {status === 'error' && errorMessage && (
                                <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                                    <AlertTriangle className='size-5 shrink-0 text-destructive' />
                                    <div>
                                        <p className='text-sm font-medium text-destructive'>Failed to change storage class</p>
                                        <p className='mt-1 text-xs text-destructive/80'>{errorMessage}</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </ScrollArea>
                )}

                {/* Saving state */}
                {status === 'saving' && (
                    <div className='flex flex-col items-center justify-center py-12'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Changing storage class...</p>
                        <p className='mt-1 text-xs text-muted-foreground'>This may take a moment for large objects</p>
                    </div>
                )}

                {/* Completed state */}
                {status === 'completed' && (
                    <div className='flex flex-col items-center justify-center py-12'>
                        <CheckCircle2 className='size-8 text-green-500' />
                        <p className='mt-3 text-sm font-medium'>Storage class changed successfully!</p>
                        <p className='mt-1 text-xs text-muted-foreground'>New class: {selectedInfo?.displayName ?? selectedClass}</p>
                    </div>
                )}

                <DialogFooter>
                    {(status === 'idle' || status === 'error') && (
                        <>
                            <Button variant='outline' onClick={handleClose} data-testid='cancel-storage-class-btn'>
                                Cancel
                            </Button>
                            <Button onClick={handleSave} disabled={selectedClass === currentStorageClass} data-testid='save-storage-class-btn'>
                                <Save className='mr-1 size-4' />
                                Change Storage Class
                            </Button>
                        </>
                    )}
                    {status === 'saving' && (
                        <Button variant='outline' disabled>
                            <Loader2 className='mr-1 size-4 animate-spin' />
                            Changing...
                        </Button>
                    )}
                    {status === 'completed' && (
                        <Button onClick={handleClose} data-testid='close-storage-class-btn'>
                            Done
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
