import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Tags, AlertCircle, Loader2, Plus, Trash2, Tag } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import type {
    ObjectTag,
    GetObjectTaggingInput,
    GetObjectTaggingResponse,
    PutObjectTaggingInput,
    PutObjectTaggingResponse,
    DeleteObjectTaggingInput,
} from '@/types/object';
import { validateObjectTags } from '@/types/object';

// Object tag validation limits (different from bucket tags)
const TAG_VALIDATION = {
    maxTags: 10,
    maxKeyLength: 128,
    maxValueLength: 256,
};

interface ObjectTaggingDialogProps {
    isOpen: boolean;
    bucketName: string;
    objectKey: string;
    connectionId: string;
    onClose: () => void;
    onTagsUpdated?: () => void;
}

export function ObjectTaggingDialog({ isOpen, bucketName, objectKey, connectionId, onClose, onTagsUpdated }: ObjectTaggingDialogProps) {
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [originalTags, setOriginalTags] = useState<ObjectTag[]>([]);

    // Form state - editable tags
    const [tags, setTags] = useState<ObjectTag[]>([]);
    const [validationError, setValidationError] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen && bucketName && objectKey) {
            fetchTags();
        } else {
            resetForm();
        }
    }, [isOpen, bucketName, objectKey]);

    const resetForm = () => {
        setOriginalTags([]);
        setTags([]);
        setError(null);
        setValidationError(null);
    };

    const fetchTags = async () => {
        if (!bucketName || !objectKey) return;

        setIsLoading(true);
        setError(null);

        try {
            const input: GetObjectTaggingInput = {
                bucketName,
                connectionId,
                objectKey,
            };

            const response = await invoke<GetObjectTaggingResponse>('get_object_tagging', { input });
            setOriginalTags(response.tags);
            setTags(response.tags.map((t) => ({ ...t })));
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            setError(errorMessage);
        } finally {
            setIsLoading(false);
        }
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
        setTags(newTags);
        setValidationError(null);
    };

    const handleTagChange = (index: number, field: 'key' | 'value', value: string) => {
        const newTags = [...tags];
        newTags[index] = { ...newTags[index], [field]: value };
        setTags(newTags);
        setValidationError(null);
    };

    const handleSave = async () => {
        if (!bucketName || !objectKey) return;

        // Filter out completely empty tags first
        const nonEmptyTags = tags.filter((t) => t.key.trim() !== '' || t.value.trim() !== '');

        // Validate tags before saving
        const validationResult = validateObjectTags(nonEmptyTags);
        if (!validationResult.isValid) {
            setValidationError(validationResult.error || 'Invalid tags');
            return;
        }

        setIsSaving(true);
        setError(null);

        try {
            // Filter out empty tags
            const tagsToSave = tags.filter((t) => t.key.trim() !== '');

            if (tagsToSave.length === 0) {
                // Delete all tags
                const input: DeleteObjectTaggingInput = {
                    bucketName,
                    connectionId,
                    objectKey,
                };

                await invoke<void>('delete_object_tagging', { input });
                toast.success('Object tags removed');
            } else {
                // Put tags
                const input: PutObjectTaggingInput = {
                    bucketName,
                    connectionId,
                    objectKey,
                    tags: tagsToSave,
                };

                await invoke<PutObjectTaggingResponse>('put_object_tagging', { input });
                toast.success('Object tags updated successfully');
            }

            // Refresh the tags
            await fetchTags();
            onTagsUpdated?.();
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            setError(errorMessage);
            toast.error(`Failed to update tags: ${errorMessage}`);
        } finally {
            setIsSaving(false);
        }
    };

    const handleOpenChange = (open: boolean) => {
        if (!open) {
            onClose();
        }
    };

    const hasChanges = () => {
        // Compare current tags with original
        const nonEmptyTags = tags.filter((t) => t.key.trim() !== '');

        if (nonEmptyTags.length !== originalTags.length) return true;

        // Sort both arrays by key for comparison
        const sortedCurrent = [...nonEmptyTags].sort((a, b) => a.key.localeCompare(b.key));
        const sortedOriginal = [...originalTags].sort((a, b) => a.key.localeCompare(b.key));

        for (let i = 0; i < sortedCurrent.length; i++) {
            if (sortedCurrent[i].key !== sortedOriginal[i].key || sortedCurrent[i].value !== sortedOriginal[i].value) {
                return true;
            }
        }

        return false;
    };

    // Get the filename from the object key
    const fileName = objectKey.split('/').pop() || objectKey;

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogContent className='sm:max-w-[550px]' data-testid='object-tagging-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Tags className='size-4' />
                        Object Tags
                    </DialogTitle>
                    <DialogDescription className='truncate' title={objectKey}>
                        {fileName}
                    </DialogDescription>
                </DialogHeader>

                {isLoading ? (
                    <div className='flex h-[300px] items-center justify-center'>
                        <div className='flex flex-col items-center gap-3'>
                            <Loader2 className='size-8 animate-spin text-primary' />
                            <span className='text-sm text-muted-foreground'>Loading object tags...</span>
                        </div>
                    </div>
                ) : error && originalTags.length === 0 && tags.length === 0 ? (
                    <div className='flex h-[300px] items-center justify-center'>
                        <div className='flex flex-col items-center gap-3 text-center'>
                            <AlertCircle className='size-8 text-destructive' />
                            <div className='space-y-1'>
                                <p className='font-medium text-destructive'>Failed to load object tags</p>
                                <p className='text-sm text-muted-foreground'>{error}</p>
                            </div>
                            <Button variant='outline' size='sm' onClick={fetchTags}>
                                Try again
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className='space-y-4'>
                        {/* Current Status */}
                        <div className='flex items-center justify-between rounded-lg border bg-muted/30 p-3'>
                            <div className='flex items-center gap-2'>
                                <Tag className='size-5 text-muted-foreground' />
                                <div>
                                    <p className='text-sm font-medium'>Tags</p>
                                    <p className='text-xs text-muted-foreground'>
                                        {tags.filter((t) => t.key.trim() !== '').length} of {TAG_VALIDATION.maxTags} maximum
                                    </p>
                                </div>
                            </div>
                            <Badge variant={originalTags.length > 0 ? 'default' : 'outline'}>
                                {originalTags.length} tag{originalTags.length !== 1 ? 's' : ''}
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

                            {tags.length === 0 ? (
                                <div className='flex h-[120px] items-center justify-center rounded-lg border border-dashed'>
                                    <div className='text-center'>
                                        <Tags className='mx-auto size-8 text-muted-foreground/50' />
                                        <p className='mt-2 text-sm text-muted-foreground'>No tags configured</p>
                                        <Button variant='ghost' size='sm' className='mt-2' onClick={handleAddTag}>
                                            <Plus className='mr-1 size-3' />
                                            Add first tag
                                        </Button>
                                    </div>
                                </div>
                            ) : (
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
                                                >
                                                    <Trash2 className='size-4' />
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                </ScrollArea>
                            )}

                            <p className='text-xs text-muted-foreground'>
                                Keys can be up to {TAG_VALIDATION.maxKeyLength} characters, values up to {TAG_VALIDATION.maxValueLength} characters. Objects can
                                have up to {TAG_VALIDATION.maxTags} tags.
                            </p>
                        </div>

                        {(validationError || (error && originalTags.length > 0)) && (
                            <div className='flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive'>
                                <AlertCircle className='size-4 shrink-0' />
                                {validationError || error}
                            </div>
                        )}
                    </div>
                )}

                <DialogFooter>
                    <Button variant='outline' onClick={onClose} disabled={isSaving}>
                        Cancel
                    </Button>
                    <Button onClick={handleSave} disabled={isLoading || isSaving || !hasChanges()}>
                        {isSaving ? (
                            <>
                                <Loader2 className='size-4 animate-spin' />
                                Saving...
                            </>
                        ) : (
                            'Save Changes'
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
