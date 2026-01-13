import { useState, useRef } from 'react';
import { Upload, FileJson, AlertCircle, CheckCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

import { useImportSavedSearches, readSavedSearchesImportFile } from '@/hooks/use-saved-searches';
import type { SavedSearchExport, SavedSearchImportResult } from '@/types/saved-search';

interface ImportSavedSearchesDialogProps {
    isOpen: boolean;
    onClose: () => void;
    connectionId?: string;
}

export function ImportSavedSearchesDialog({ isOpen, onClose, connectionId }: ImportSavedSearchesDialogProps) {
    const [file, setFile] = useState<File | null>(null);
    const [exportData, setExportData] = useState<SavedSearchExport | null>(null);
    const [skipDuplicates, setSkipDuplicates] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<SavedSearchImportResult | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const importMutation = useImportSavedSearches();

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (!selectedFile) return;

        setFile(selectedFile);
        setError(null);
        setResult(null);

        try {
            const data = await readSavedSearchesImportFile(selectedFile);
            setExportData(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to read file');
            setExportData(null);
        }
    };

    const handleImport = async () => {
        if (!exportData) return;

        try {
            const importResult = await importMutation.mutateAsync({
                exportData,
                connectionId,
                skipDuplicates,
            });
            setResult(importResult);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to import saved searches');
        }
    };

    const handleClose = () => {
        setFile(null);
        setExportData(null);
        setError(null);
        setResult(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        onClose();
    };

    const handleSelectFile = () => {
        fileInputRef.current?.click();
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
            <DialogContent className='sm:max-w-md'>
                <DialogHeader>
                    <DialogTitle>Import Saved Searches</DialogTitle>
                    <DialogDescription>Import saved searches from a previously exported file.</DialogDescription>
                </DialogHeader>

                <div className='space-y-4 py-4'>
                    {!result && (
                        <>
                            <input ref={fileInputRef} type='file' accept='.json' onChange={handleFileChange} className='hidden' />

                            <div
                                onClick={handleSelectFile}
                                className='cursor-pointer rounded-lg border-2 border-dashed p-6 text-center transition-colors hover:border-primary hover:bg-accent/50'
                            >
                                {file ? (
                                    <div className='flex items-center justify-center gap-2'>
                                        <FileJson className='size-5 text-muted-foreground' />
                                        <span className='text-sm'>{file.name}</span>
                                    </div>
                                ) : (
                                    <div className='space-y-2'>
                                        <Upload className='mx-auto size-8 text-muted-foreground' />
                                        <p className='text-sm text-muted-foreground'>Click to select a file</p>
                                        <p className='text-xs text-muted-foreground'>JSON files only</p>
                                    </div>
                                )}
                            </div>

                            {exportData && (
                                <div className='rounded-md border bg-muted/50 p-3'>
                                    <div className='text-sm font-medium'>
                                        {exportData.searches.length} saved search{exportData.searches.length !== 1 ? 'es' : ''} found
                                    </div>
                                    <div className='mt-1 text-xs text-muted-foreground'>Exported on {new Date(exportData.exportedAt).toLocaleDateString()}</div>
                                </div>
                            )}

                            {exportData && (
                                <div className='flex items-center gap-2'>
                                    <Checkbox
                                        id='skip-duplicates'
                                        checked={skipDuplicates}
                                        onCheckedChange={(checked) => setSkipDuplicates(checked === true)}
                                    />
                                    <Label htmlFor='skip-duplicates' className='text-sm'>
                                        Skip searches with duplicate names
                                    </Label>
                                </div>
                            )}
                        </>
                    )}

                    {error && (
                        <Alert variant='destructive'>
                            <AlertCircle className='size-4' />
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}

                    {result && (
                        <div className='space-y-3'>
                            <Alert>
                                <CheckCircle className='size-4' />
                                <AlertDescription>
                                    Successfully imported {result.importedCount} saved search
                                    {result.importedCount !== 1 ? 'es' : ''}
                                    {result.skippedCount > 0 && <span className='text-muted-foreground'> ({result.skippedCount} skipped)</span>}
                                </AlertDescription>
                            </Alert>

                            {result.importedNames.length > 0 && (
                                <div className='rounded-md border p-3'>
                                    <div className='mb-1 text-xs font-medium text-muted-foreground'>Imported:</div>
                                    <ul className='space-y-0.5 text-sm'>
                                        {result.importedNames.map((name) => (
                                            <li key={name} className='truncate'>
                                                {name}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {result.skippedNames.length > 0 && (
                                <div className='rounded-md border p-3'>
                                    <div className='mb-1 text-xs font-medium text-muted-foreground'>Skipped:</div>
                                    <ul className='space-y-0.5 text-sm'>
                                        {result.skippedNames.map(({ name, reason }) => (
                                            <li key={name} className='truncate text-muted-foreground'>
                                                {name}: {reason}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <DialogFooter>
                    <Button variant='outline' onClick={handleClose}>
                        {result ? 'Close' : 'Cancel'}
                    </Button>
                    {!result && (
                        <Button onClick={handleImport} disabled={!exportData || importMutation.isPending}>
                            <Upload className='mr-2 size-4' />
                            {importMutation.isPending ? 'Importing...' : 'Import'}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
