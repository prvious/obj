import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Tags, AlertCircle, Loader2, Plus, Trash2, Tag, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { ObjectTag, BulkPutObjectTaggingInput, BulkPutObjectTaggingResponse } from '@/types/object';
import { validateObjectTags } from '@/types/object';

// Object tag validation limits
const TAG_VALIDATION = {
    maxTags: 10,
    maxKeyLength: 128,
    maxValueLength: 256,
};

interface BulkObjectTaggingDialogProps {
    isOpen: boolean;
    bucketName: string;
    objectKeys: string[];
    connectionId: string;
    onClose: () => void;
    onTagsUpdated?: () => void;
}

type DialogState = 'editing' | 'applying' | 'completed';

export function BulkObjectTaggingDialog({ isOpen, bucketName, objectKeys, connectionId, onClose, onTagsUpdated }: BulkObjectTaggingDialogProps) {
    const [state, setState] = useState<DialogState>('editing');
    const [error, setError] = useState<string | null>(null);
    const [tags, setTags] = useState<ObjectTag[]>([{ key: '', value: '' }]);
    const [validationError, setValidationError] = useState<string | null>(null);
    const [result, setResult] = useState<BulkPutObjectTaggingResponse | null>(null);

    useEffect(() => {
        if (!isOpen) {
            resetForm();
        }
    }, [isOpen]);

    const resetForm = () => {
        setTags([{ key: '', value: '' }]);
        setError(null);
        setValidationError(null);
        setState('editing');
        setResult(null);
    };

    const handleAddTag = () => {
        if (tags.length >= TAG_VALIDATION.maxTags) {
            setValidationError(`Maximum of ${TAG_VALIDATION.maxTags} tags allowed per object`);
            return;
        }
        setTags([...tags, { key: '', value: '' }]);
        setValidationError(null);
    };

    const handleRemoveTag = (index: number) => {
        const newTags = tags.filter((_, i) => i !== index);
        setTags(newTags.length === 0 ? [{ key: '', value: '' }] : newTags);
        setValidationError(null);
    };

    const handleTagChange = (index: number, field: 'key' | 'value', value: string) => {
        const newTags = [...tags];
        newTags[index] = { ...newTags[index], [field]: value };
        setTags(newTags);
        setValidationError(null);
    };

    const handleApply = async () => {
        // Filter out completely empty tags
        const nonEmptyTags = tags.filter((t) => t.key.trim() !== '');

        if (nonEmptyTags.length === 0) {
            setValidationError('Please add at least one tag with a key');
            return;
        }

        // Validate tags before applying
        const validationResult = validateObjectTags(nonEmptyTags);
        if (!validationResult.isValid) {
            setValidationError(validationResult.error || 'Invalid tags');
            return;
        }

        setState('applying');
        setError(null);

        try {
            const input: BulkPutObjectTaggingInput = {
                bucketName,
                connectionId,
                objectKeys,
                tags: nonEmptyTags,
            };

            const response = await invoke<BulkPutObjectTaggingResponse>('bulk_put_object_tagging', { input });
            setResult(response);
            setState('completed');

            if (response.failedCount === 0) {
                toast.success(`Tags applied to ${response.successCount} object${response.successCount !== 1 ? 's' : ''}`);
            } else if (response.successCount === 0) {
                toast.error(`Failed to apply tags to all ${response.failedCount} objects`);
            } else {
                toast.warning(`Tags applied to ${response.successCount} objects, ${response.failedCount} failed`);
            }

            onTagsUpdated?.();
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            setError(errorMessage);
            setState('editing');
            toast.error(`Failed to apply tags: ${errorMessage}`);
        }
    };

    const handleOpenChange = (open: boolean) => {
        if (!open) {
            onClose();
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogContent className='sm:max-w-[550px]' data-testid='bulk-object-tagging-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Tags className='size-4' />
                        Bulk Tag Objects
                    </DialogTitle>
                    <DialogDescription>
                        Apply tags to {objectKeys.length} selected object{objectKeys.length !== 1 ? 's' : ''}
                    </DialogDescription>
                </DialogHeader>

                {state === 'applying' ? (
                    <div className='flex h-[300px] items-center justify-center'>
                        <div className='flex flex-col items-center gap-3'>
                            <Loader2 className='size-8 animate-spin text-primary' />
                            <span className='text-sm text-muted-foreground'>Applying tags to {objectKeys.length} objects...</span>
                        </div>
                    </div>
                ) : state === 'completed' && result ? (
                    <div className='space-y-4 py-4'>
                        <div className='flex flex-col items-center gap-3 text-center'>
                            <CheckCircle2 className='size-12 text-green-500' />
                            <div>
                                <h3 className='text-lg font-semibold'>Tagging Complete</h3>
                                <p className='text-sm text-muted-foreground'>
                                    Successfully tagged {result.successCount} of {objectKeys.length} objects
                                </p>
                            </div>
                        </div>

                        <Separator />

                        {/* Results summary */}
                        <div className='flex justify-center gap-4'>
                            <div className='flex items-center gap-2'>
                                <Badge variant='default'>{result.successCount} Succeeded</Badge>
                            </div>
                            {result.failedCount > 0 && (
                                <div className='flex items-center gap-2'>
                                    <Badge variant='destructive'>{result.failedCount} Failed</Badge>
                                </div>
                            )}
                        </div>

                        {/* Show failed objects if any */}
                        {result.failedCount > 0 && (
                            <div className='space-y-2'>
                                <Label className='text-sm font-medium'>Failed Objects:</Label>
                                <ScrollArea className='h-[120px]'>
                                    <div className='space-y-1 rounded-md border bg-muted/30 p-2'>
                                        {result.results
                                            .filter((r) => !r.success)
                                            .map((r) => (
                                                <div key={r.objectKey} className='text-xs'>
                                                    <span className='font-mono text-muted-foreground'>{r.objectKey}</span>
                                                    {r.error && <span className='ml-2 text-destructive'>- {r.error}</span>}
                                                </div>
                                            ))}
                                    </div>
                                </ScrollArea>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className='space-y-4'>
                        {/* Info about bulk operation */}
                        <div className='flex items-center justify-between rounded-lg border bg-muted/30 p-3'>
                            <div className='flex items-center gap-2'>
                                <Tag className='size-5 text-muted-foreground' />
                                <div>
                                    <p className='text-sm font-medium'>New Tags</p>
                                    <p className='text-xs text-muted-foreground'>These tags will replace existing tags on all selected objects</p>
                                </div>
                            </div>
                            <Badge variant='secondary'>
                                {objectKeys.length} object{objectKeys.length !== 1 ? 's' : ''}
                            </Badge>
                        </div>

                        <Separator />

                        {/* Tags List */}
                        <div className='space-y-2'>
                            <div className='flex items-center justify-between'>
                                <Label className='text-sm font-medium'>Tag Key-Value Pairs</Label>
                                <Button variant='outline' size='sm' onClick={handleAddTag} disabled={tags.length >= TAG_VALIDATION.maxTags}>
                                    <Plus className='mr-1 size-3' />
                                    Add Tag
                                </Button>
                            </div>

                            <ScrollArea className='h-[200px]'>
                                <div className='space-y-2 pr-4'>
                                    {tags.map((tag, index) => (
                                        <div key={index} className='flex items-center gap-2'>
                                            <Input
                                                placeholder='Key'
                                                value={tag.key}
                                                onChange={(e) => handleTagChange(index, 'key', e.target.value)}
                                                className='flex-1'
                                                maxLength={TAG_VALIDATION.maxKeyLength}
                                            />
                                            <Input
                                                placeholder='Value'
                                                value={tag.value}
                                                onChange={(e) => handleTagChange(index, 'value', e.target.value)}
                                                className='flex-1'
                                                maxLength={TAG_VALIDATION.maxValueLength}
                                            />
                                            <Button
                                                variant='ghost'
                                                size='icon'
                                                onClick={() => handleRemoveTag(index)}
                                                className='shrink-0 text-muted-foreground hover:text-destructive'
                                                disabled={tags.length === 1}
                                            >
                                                <Trash2 className='size-4' />
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            </ScrollArea>

                            <p className='text-xs text-muted-foreground'>
                                Keys can be up to {TAG_VALIDATION.maxKeyLength} characters, values up to {TAG_VALIDATION.maxValueLength} characters. Objects can
                                have up to {TAG_VALIDATION.maxTags} tags.
                            </p>
                        </div>

                        {(validationError || error) && (
                            <div className='flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive'>
                                <AlertCircle className='size-4 shrink-0' />
                                {validationError || error}
                            </div>
                        )}
                    </div>
                )}

                <DialogFooter>
                    {state === 'completed' ? (
                        <Button onClick={onClose}>Close</Button>
                    ) : (
                        <>
                            <Button variant='outline' onClick={onClose} disabled={state === 'applying'}>
                                Cancel
                            </Button>
                            <Button onClick={handleApply} disabled={state === 'applying'}>
                                {state === 'applying' ? (
                                    <>
                                        <Loader2 className='size-4 animate-spin' />
                                        Applying...
                                    </>
                                ) : (
                                    `Apply Tags to ${objectKeys.length} Objects`
                                )}
                            </Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
