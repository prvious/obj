import { useState, useEffect } from 'react';
import { Download, Lock, Unlock, Eye, EyeOff, AlertCircle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

import type { S3ConnectionSanitized } from '@/types/connection';
import { exportConnections, downloadExportFile } from '@/types/connection-export';

interface ExportConnectionsDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    connections: S3ConnectionSanitized[];
}

export function ExportConnectionsDialog({ open, onOpenChange, connections }: ExportConnectionsDialogProps) {
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [usePassword, setUsePassword] = useState(false);
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Reset state when dialog opens
    useEffect(() => {
        if (open) {
            setSelectedIds(new Set(connections.map((c) => c.id)));
            setUsePassword(false);
            setPassword('');
            setConfirmPassword('');
            setShowPassword(false);
            setError(null);
        }
    }, [open, connections]);

    const handleSelectAll = () => {
        if (selectedIds.size === connections.length) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(connections.map((c) => c.id)));
        }
    };

    const handleToggleConnection = (id: string) => {
        const newSelected = new Set(selectedIds);
        if (newSelected.has(id)) {
            newSelected.delete(id);
        } else {
            newSelected.add(id);
        }
        setSelectedIds(newSelected);
    };

    const handleExport = async () => {
        setError(null);

        if (selectedIds.size === 0) {
            setError('Please select at least one connection to export.');
            return;
        }

        if (usePassword) {
            if (!password) {
                setError('Please enter a password.');
                return;
            }
            if (password !== confirmPassword) {
                setError('Passwords do not match.');
                return;
            }
            if (password.length < 8) {
                setError('Password must be at least 8 characters.');
                return;
            }
        }

        setIsExporting(true);

        try {
            const exportData = await exportConnections(Array.from(selectedIds), usePassword ? password : undefined);

            downloadExportFile(exportData);

            toast.success(`Successfully exported ${selectedIds.size} connection(s)`);
            onOpenChange(false);
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            setError(`Export failed: ${errorMessage}`);
            toast.error('Failed to export connections', {
                description: errorMessage,
            });
        } finally {
            setIsExporting(false);
        }
    };

    const passwordsMatch = !usePassword || password === confirmPassword;
    const passwordLongEnough = !usePassword || password.length >= 8;
    const canExport = selectedIds.size > 0 && (!usePassword || (passwordsMatch && passwordLongEnough && password.length > 0));

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className='sm:max-w-md' data-testid='export-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Download className='size-4' />
                        Export Connections
                    </DialogTitle>
                    <DialogDescription>Export your connections to a JSON file. You can optionally protect the export with a password.</DialogDescription>
                </DialogHeader>

                <div className='flex flex-col gap-4'>
                    {/* Connection selection */}
                    <div className='flex flex-col gap-2'>
                        <div className='flex items-center justify-between'>
                            <Label className='text-sm font-medium'>Select Connections</Label>
                            <Button variant='ghost' size='sm' onClick={handleSelectAll} className='h-auto px-2 py-1 text-xs'>
                                {selectedIds.size === connections.length ? 'Deselect All' : 'Select All'}
                            </Button>
                        </div>
                        <ScrollArea className='h-32 rounded-md border p-2'>
                            <div className='flex flex-col gap-2'>
                                {connections.map((connection) => (
                                    <label key={connection.id} className='flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-muted'>
                                        <Checkbox checked={selectedIds.has(connection.id)} onCheckedChange={() => handleToggleConnection(connection.id)} />
                                        <span className='flex-1 truncate text-sm'>{connection.name}</span>
                                        <span className='text-xs text-muted-foreground'>{connection.provider}</span>
                                    </label>
                                ))}
                            </div>
                        </ScrollArea>
                        <p className='text-xs text-muted-foreground'>
                            {selectedIds.size} of {connections.length} selected
                        </p>
                    </div>

                    {/* Password protection */}
                    <div className='flex flex-col gap-3'>
                        <label className='flex cursor-pointer items-center gap-2'>
                            <Checkbox checked={usePassword} onCheckedChange={(checked) => setUsePassword(checked === true)} />
                            <span className='flex items-center gap-1.5 text-sm font-medium'>
                                {usePassword ? <Lock className='size-3.5' /> : <Unlock className='size-3.5' />}
                                Password Protection
                            </span>
                        </label>

                        {usePassword && (
                            <div className='flex flex-col gap-3 pl-6'>
                                <div className='flex flex-col gap-1.5'>
                                    <Label htmlFor='export-password' className='text-xs'>
                                        Password
                                    </Label>
                                    <div className='relative'>
                                        <Input
                                            id='export-password'
                                            type={showPassword ? 'text' : 'password'}
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder='Enter password...'
                                            className='pr-8'
                                            data-testid='export-password'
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
                                <div className='flex flex-col gap-1.5'>
                                    <Label htmlFor='export-confirm-password' className='text-xs'>
                                        Confirm Password
                                    </Label>
                                    <Input
                                        id='export-confirm-password'
                                        type={showPassword ? 'text' : 'password'}
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        placeholder='Confirm password...'
                                        data-testid='export-confirm-password'
                                    />
                                </div>
                                {password && !passwordLongEnough && (
                                    <p className='flex items-center gap-1 text-xs text-destructive'>
                                        <AlertCircle className='size-3' />
                                        Password must be at least 8 characters
                                    </p>
                                )}
                                {password && confirmPassword && !passwordsMatch && (
                                    <p className='flex items-center gap-1 text-xs text-destructive'>
                                        <AlertCircle className='size-3' />
                                        Passwords do not match
                                    </p>
                                )}
                                {password && passwordLongEnough && passwordsMatch && confirmPassword && (
                                    <p className='flex items-center gap-1 text-xs text-green-600'>
                                        <CheckCircle2 className='size-3' />
                                        Password set
                                    </p>
                                )}
                            </div>
                        )}

                        {!usePassword && (
                            <p className='pl-6 text-xs text-muted-foreground'>
                                Warning: Credentials will be stored in plaintext. Use password protection for sensitive data.
                            </p>
                        )}
                    </div>

                    {error && (
                        <div className='flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-2 text-xs text-destructive'>
                            <AlertCircle className='size-3.5 shrink-0' />
                            {error}
                        </div>
                    )}
                </div>

                <DialogFooter>
                    <Button variant='outline' onClick={() => onOpenChange(false)} disabled={isExporting}>
                        Cancel
                    </Button>
                    <Button onClick={handleExport} disabled={!canExport || isExporting} data-testid='export-button'>
                        {isExporting ? 'Exporting...' : 'Export'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
