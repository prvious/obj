import { useState } from 'react';
import { Save } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

import { useCreateSavedSearch } from '@/hooks/use-saved-searches';
import type { CreateSavedSearchInput, ObjectFilterConfig } from '@/types';

interface SaveSearchDialogProps {
    isOpen: boolean;
    onClose: () => void;
    query: string;
    connectionId?: string;
    filters?: ObjectFilterConfig;
    bucketFilter?: string[];
    caseSensitive?: boolean;
    maxResultsPerBucket?: number;
    maxTotalResults?: number;
    onSuccess?: () => void;
}

export function SaveSearchDialog({
    isOpen,
    onClose,
    query,
    connectionId,
    filters,
    bucketFilter,
    caseSensitive = false,
    maxResultsPerBucket = 100,
    maxTotalResults = 500,
    onSuccess,
}: SaveSearchDialogProps) {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const createMutation = useCreateSavedSearch();

    const handleSave = async () => {
        if (!name.trim()) return;

        const input: CreateSavedSearchInput = {
            name: name.trim(),
            description: description.trim() || undefined,
            query,
            filters,
            bucketFilter,
            caseSensitive,
            maxResultsPerBucket,
            maxTotalResults,
            connectionId,
        };

        try {
            await createMutation.mutateAsync(input);
            setName('');
            setDescription('');
            onClose();
            onSuccess?.();
        } catch (error) {
            console.error('Failed to save search:', error);
        }
    };

    const handleClose = () => {
        setName('');
        setDescription('');
        onClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
            <DialogContent className='sm:max-w-md'>
                <DialogHeader>
                    <DialogTitle>Save Search</DialogTitle>
                    <DialogDescription>Save this search query for quick access later.</DialogDescription>
                </DialogHeader>

                <div className='space-y-4 py-4'>
                    <div className='space-y-2'>
                        <Label htmlFor='search-name'>Name</Label>
                        <Input id='search-name' value={name} onChange={(e) => setName(e.target.value)} placeholder='My saved search' autoFocus />
                    </div>

                    <div className='space-y-2'>
                        <Label htmlFor='search-description'>Description (optional)</Label>
                        <Textarea
                            id='search-description'
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder='What does this search find?'
                            rows={2}
                        />
                    </div>

                    <div className='rounded-md border bg-muted/50 p-3'>
                        <div className='text-xs text-muted-foreground'>Search query</div>
                        <div className='mt-1 font-mono text-sm'>{query}</div>
                    </div>

                    {connectionId && <p className='text-xs text-muted-foreground'>This search will be saved for the current connection.</p>}
                </div>

                <DialogFooter>
                    <Button variant='outline' onClick={handleClose}>
                        Cancel
                    </Button>
                    <Button onClick={handleSave} disabled={!name.trim() || createMutation.isPending}>
                        <Save className='mr-2 size-4' />
                        {createMutation.isPending ? 'Saving...' : 'Save'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
