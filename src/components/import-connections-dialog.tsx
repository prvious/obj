import { useState, useRef } from 'react';
import { Upload, Lock, Eye, EyeOff, AlertCircle, CheckCircle2, FileJson, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

import type { ConnectionExport, ImportResult, MergeStrategy } from '@/types/connection-export';
import { importConnections, validateExportFile, isExportPasswordProtected, readImportFile } from '@/types/connection-export';

interface ImportConnectionsDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onImportComplete: () => void;
}

type ImportStep = 'select-file' | 'configure' | 'result';

export function ImportConnectionsDialog({ open, onOpenChange, onImportComplete }: ImportConnectionsDialogProps) {
    const [step, setStep] = useState<ImportStep>('select-file');
    const [fileContent, setFileContent] = useState<string | null>(null);
    const [fileName, setFileName] = useState<string | null>(null);
    const [exportData, setExportData] = useState<ConnectionExport | null>(null);
    const [isPasswordProtected, setIsPasswordProtected] = useState(false);
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [mergeStrategy, setMergeStrategy] = useState<MergeStrategy>('skip');
    const [isImporting, setIsImporting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [importResult, setImportResult] = useState<ImportResult | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleReset = () => {
        setStep('select-file');
        setFileContent(null);
        setFileName(null);
        setExportData(null);
        setIsPasswordProtected(false);
        setPassword('');
        setShowPassword(false);
        setMergeStrategy('skip');
        setError(null);
        setImportResult(null);
    };

    const handleOpenChange = (newOpen: boolean) => {
        if (!newOpen) {
            handleReset();
        }
        onOpenChange(newOpen);
    };

    const handleFileSelect = async (file: File) => {
        setError(null);

        try {
            const content = await readImportFile(file);
            setFileContent(content);
            setFileName(file.name);

            // Validate the export file
            const parsed = await validateExportFile(content);
            setExportData(parsed);

            // Check if password protected
            const passwordProtected = await isExportPasswordProtected(content);
            setIsPasswordProtected(passwordProtected);

            setStep('configure');
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            setError(`Invalid file: ${errorMessage}`);
            toast.error('Invalid export file', { description: errorMessage });
        }
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file && file.name.endsWith('.json')) {
            handleFileSelect(file);
        } else {
            setError('Please drop a valid JSON file.');
        }
    };

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
    };

    const handleImport = async () => {
        if (!fileContent) return;

        setError(null);
        setIsImporting(true);

        try {
            const result = await importConnections({
                exportData: fileContent,
                password: isPasswordProtected ? password : undefined,
                mergeStrategy,
            });

            setImportResult(result);
            setStep('result');

            if (result.imported > 0) {
                onImportComplete();
                toast.success(`Successfully imported ${result.imported} connection(s)`);
            } else if (result.skipped > 0) {
                toast.info(`${result.skipped} connection(s) were skipped as duplicates`);
            }
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            if (errorMessage.includes('password') || errorMessage.includes('Incorrect')) {
                setError('Incorrect password. Please try again.');
            } else {
                setError(`Import failed: ${errorMessage}`);
            }
            toast.error('Failed to import connections', { description: errorMessage });
        } finally {
            setIsImporting(false);
        }
    };

    const canImport = fileContent && (!isPasswordProtected || password.length > 0);

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent className='sm:max-w-md' data-testid='import-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Upload className='size-4' />
                        Import Connections
                    </DialogTitle>
                    <DialogDescription>
                        {step === 'select-file' && 'Import connections from a previously exported JSON file.'}
                        {step === 'configure' && 'Configure import settings and review the connections to import.'}
                        {step === 'result' && 'Import completed. Review the results below.'}
                    </DialogDescription>
                </DialogHeader>

                <div className='flex flex-col gap-4'>
                    {step === 'select-file' && (
                        <>
                            {/* File drop zone */}
                            <div
                                className='flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-muted-foreground/25 p-8 transition-colors hover:border-muted-foreground/50'
                                onDrop={handleDrop}
                                onDragOver={handleDragOver}
                                onClick={() => fileInputRef.current?.click()}
                            >
                                <FileJson className='size-10 text-muted-foreground' />
                                <p className='text-sm font-medium'>Drop your export file here</p>
                                <p className='text-xs text-muted-foreground'>or click to browse</p>
                            </div>
                            <input
                                ref={fileInputRef}
                                type='file'
                                accept='.json'
                                className='hidden'
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleFileSelect(file);
                                }}
                                data-testid='import-file-input'
                            />
                        </>
                    )}

                    {step === 'configure' && exportData && (
                        <>
                            {/* File info */}
                            <div className='flex items-center gap-2 rounded-md border bg-muted/50 p-2'>
                                <FileJson className='size-4 text-muted-foreground' />
                                <div className='flex-1'>
                                    <p className='text-sm font-medium'>{fileName}</p>
                                    <p className='text-xs text-muted-foreground'>
                                        {exportData.connectionCount} connection(s) - Exported {new Date(exportData.exportedAt).toLocaleDateString()}
                                    </p>
                                </div>
                                {isPasswordProtected && <Lock className='size-4 text-muted-foreground' />}
                            </div>

                            {/* Connection preview */}
                            <div className='flex flex-col gap-2'>
                                <Label className='text-sm font-medium'>Connections to Import</Label>
                                <ScrollArea className='h-24 rounded-md border p-2'>
                                    <div className='flex flex-col gap-1'>
                                        {exportData.connections.map((conn, index) => (
                                            <div key={index} className='flex items-center justify-between px-1 py-0.5 text-sm'>
                                                <span className='truncate'>{conn.name}</span>
                                                <span className='text-xs text-muted-foreground'>{conn.provider}</span>
                                            </div>
                                        ))}
                                    </div>
                                </ScrollArea>
                            </div>

                            {/* Password input */}
                            {isPasswordProtected && (
                                <div className='flex flex-col gap-2'>
                                    <Label htmlFor='import-password' className='flex items-center gap-1.5 text-sm font-medium'>
                                        <Lock className='size-3.5' />
                                        Password Required
                                    </Label>
                                    <div className='relative'>
                                        <Input
                                            id='import-password'
                                            type={showPassword ? 'text' : 'password'}
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder='Enter export password...'
                                            className='pr-8'
                                            data-testid='import-password'
                                        />
                                        <button
                                            type='button'
                                            onClick={() => setShowPassword(!showPassword)}
                                            className='absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground'
                                        >
                                            {showPassword ? <EyeOff className='size-3.5' /> : <Eye className='size-3.5' />}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Merge strategy */}
                            <div className='flex flex-col gap-2'>
                                <Label className='text-sm font-medium'>Duplicate Handling</Label>
                                <RadioGroup value={mergeStrategy} onValueChange={(v) => setMergeStrategy(v as MergeStrategy)}>
                                    <label className='flex cursor-pointer items-start gap-2 rounded px-1 py-1 hover:bg-muted'>
                                        <RadioGroupItem value='skip' className='mt-0.5' />
                                        <div>
                                            <p className='text-sm font-medium'>Skip</p>
                                            <p className='text-xs text-muted-foreground'>Keep existing connections unchanged</p>
                                        </div>
                                    </label>
                                    <label className='flex cursor-pointer items-start gap-2 rounded px-1 py-1 hover:bg-muted'>
                                        <RadioGroupItem value='overwrite' className='mt-0.5' />
                                        <div>
                                            <p className='text-sm font-medium'>Overwrite</p>
                                            <p className='text-xs text-muted-foreground'>Replace existing connections with imported ones</p>
                                        </div>
                                    </label>
                                    <label className='flex cursor-pointer items-start gap-2 rounded px-1 py-1 hover:bg-muted'>
                                        <RadioGroupItem value='rename' className='mt-0.5' />
                                        <div>
                                            <p className='text-sm font-medium'>Rename</p>
                                            <p className='text-xs text-muted-foreground'>Create new connections with "(imported)" suffix</p>
                                        </div>
                                    </label>
                                </RadioGroup>
                            </div>
                        </>
                    )}

                    {step === 'result' && importResult && (
                        <div className='flex flex-col gap-4'>
                            {/* Summary */}
                            <div className='grid grid-cols-3 gap-2'>
                                <div className='rounded-md border bg-green-50 p-2 text-center dark:bg-green-950'>
                                    <p className='text-lg font-bold text-green-600'>{importResult.imported}</p>
                                    <p className='text-xs text-green-600'>Imported</p>
                                </div>
                                <div className='rounded-md border bg-yellow-50 p-2 text-center dark:bg-yellow-950'>
                                    <p className='text-lg font-bold text-yellow-600'>{importResult.skipped}</p>
                                    <p className='text-xs text-yellow-600'>Skipped</p>
                                </div>
                                <div className='rounded-md border border-destructive/50 bg-destructive/10 p-2 text-center'>
                                    <p className='text-lg font-bold text-destructive'>{importResult.failed}</p>
                                    <p className='text-xs text-destructive'>Failed</p>
                                </div>
                            </div>

                            {/* Detailed results */}
                            <div className='flex flex-col gap-2'>
                                <Label className='text-sm font-medium'>Details</Label>
                                <ScrollArea className='h-32 rounded-md border p-2'>
                                    <div className='flex flex-col gap-1'>
                                        {importResult.results.map((result, index) => (
                                            <div key={index} className='flex items-center gap-2 px-1 py-0.5 text-sm'>
                                                {result.success ? (
                                                    <CheckCircle2 className='size-3.5 text-green-600' />
                                                ) : (
                                                    <div className='flex size-5 items-center justify-center rounded-full bg-destructive/10'>
                                                        <AlertCircle className='size-3 text-destructive' />
                                                    </div>
                                                )}
                                                <span className='flex-1 truncate'>{result.name}</span>
                                                {result.action && <span className='text-xs text-muted-foreground'>{result.action}</span>}
                                                {result.error && <span className='text-xs text-destructive'>{result.error}</span>}
                                            </div>
                                        ))}
                                    </div>
                                </ScrollArea>
                            </div>
                        </div>
                    )}

                    {error && (
                        <div className='flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-2 text-xs text-destructive'>
                            <AlertTriangle className='size-3.5 shrink-0' />
                            {error}
                        </div>
                    )}
                </div>

                <DialogFooter>
                    {step === 'select-file' && (
                        <Button variant='outline' onClick={() => handleOpenChange(false)}>
                            Cancel
                        </Button>
                    )}
                    {step === 'configure' && (
                        <>
                            <Button variant='outline' onClick={handleReset} disabled={isImporting}>
                                Back
                            </Button>
                            <Button onClick={handleImport} disabled={!canImport || isImporting} data-testid='import-button'>
                                {isImporting ? 'Importing...' : 'Import'}
                            </Button>
                        </>
                    )}
                    {step === 'result' && (
                        <Button onClick={() => handleOpenChange(false)} data-testid='import-close-button'>
                            Close
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
