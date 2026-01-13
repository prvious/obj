import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Lock, AlertCircle, Loader2, ShieldCheck, ShieldOff, Key, Info } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import type {
    S3Bucket,
    GetBucketEncryptionInput,
    GetBucketEncryptionResponse,
    PutBucketEncryptionInput,
    PutBucketEncryptionResponse,
    DeleteBucketEncryptionInput,
    EncryptionAlgorithm,
} from '@/types';

interface BucketEncryptionDialogProps {
    isOpen: boolean;
    bucket: S3Bucket | null;
    connectionId: string;
    onClose: () => void;
}

const ENCRYPTION_OPTIONS: { value: EncryptionAlgorithm; label: string; description: string }[] = [
    {
        value: 'AES256',
        label: 'AES-256 (SSE-S3)',
        description: 'Server-side encryption with Amazon S3-managed keys',
    },
    {
        value: 'aws:kms',
        label: 'AWS KMS (SSE-KMS)',
        description: 'Server-side encryption with AWS KMS-managed keys',
    },
    {
        value: 'aws:kms:dsse',
        label: 'AWS KMS DSSE',
        description: 'Dual-layer server-side encryption with AWS KMS-managed keys',
    },
];

export function BucketEncryptionDialog({ isOpen, bucket, connectionId, onClose }: BucketEncryptionDialogProps) {
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [encryptionConfig, setEncryptionConfig] = useState<GetBucketEncryptionResponse | null>(null);

    // Form state
    const [enableEncryption, setEnableEncryption] = useState(false);
    const [algorithm, setAlgorithm] = useState<EncryptionAlgorithm>('AES256');
    const [kmsKeyId, setKmsKeyId] = useState('');
    const [bucketKeyEnabled, setBucketKeyEnabled] = useState(false);

    useEffect(() => {
        if (isOpen && bucket) {
            fetchEncryptionConfig();
        } else {
            resetForm();
        }
    }, [isOpen, bucket]);

    const resetForm = () => {
        setEncryptionConfig(null);
        setError(null);
        setEnableEncryption(false);
        setAlgorithm('AES256');
        setKmsKeyId('');
        setBucketKeyEnabled(false);
    };

    const fetchEncryptionConfig = async () => {
        if (!bucket) return;

        setIsLoading(true);
        setError(null);

        try {
            const input: GetBucketEncryptionInput = {
                bucketName: bucket.name,
                connectionId,
            };

            const response = await invoke<GetBucketEncryptionResponse>('get_bucket_encryption', { input });
            setEncryptionConfig(response);

            // Update form state based on response
            setEnableEncryption(response.enabled);
            if (response.algorithm) {
                setAlgorithm(response.algorithm as EncryptionAlgorithm);
            }
            setKmsKeyId(response.kmsKeyId || '');
            setBucketKeyEnabled(response.bucketKeyEnabled);
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            setError(errorMessage);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSave = async () => {
        if (!bucket) return;

        setIsSaving(true);
        setError(null);

        try {
            if (enableEncryption) {
                // Enable/update encryption
                const input: PutBucketEncryptionInput = {
                    bucketName: bucket.name,
                    connectionId,
                    algorithm,
                    kmsKeyId: kmsKeyId.trim() || undefined,
                    bucketKeyEnabled: algorithm !== 'AES256' ? bucketKeyEnabled : undefined,
                };

                await invoke<PutBucketEncryptionResponse>('put_bucket_encryption', { input });
                toast.success('Bucket encryption updated successfully');
            } else {
                // Disable encryption
                const input: DeleteBucketEncryptionInput = {
                    bucketName: bucket.name,
                    connectionId,
                };

                await invoke<void>('delete_bucket_encryption', { input });
                toast.success('Bucket encryption disabled');
            }

            // Refresh the config
            await fetchEncryptionConfig();
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            setError(errorMessage);
            toast.error(`Failed to update encryption: ${errorMessage}`);
        } finally {
            setIsSaving(false);
        }
    };

    const handleOpenChange = (open: boolean) => {
        if (!open) {
            onClose();
        }
    };

    const isKmsAlgorithm = algorithm === 'aws:kms' || algorithm === 'aws:kms:dsse';

    const hasChanges = () => {
        if (!encryptionConfig) return enableEncryption;

        if (enableEncryption !== encryptionConfig.enabled) return true;
        if (!enableEncryption) return false;

        if (algorithm !== encryptionConfig.algorithm) return true;
        if (isKmsAlgorithm && kmsKeyId !== (encryptionConfig.kmsKeyId || '')) return true;
        if (isKmsAlgorithm && bucketKeyEnabled !== encryptionConfig.bucketKeyEnabled) return true;

        return false;
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogContent className='sm:max-w-[500px]' data-testid='bucket-encryption-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Lock className='size-4' />
                        Bucket Encryption
                    </DialogTitle>
                    <DialogDescription>{bucket?.name || 'Loading...'}</DialogDescription>
                </DialogHeader>

                {isLoading ? (
                    <div className='flex h-[250px] items-center justify-center'>
                        <div className='flex flex-col items-center gap-3'>
                            <Loader2 className='size-8 animate-spin text-primary' />
                            <span className='text-sm text-muted-foreground'>Loading encryption configuration...</span>
                        </div>
                    </div>
                ) : error && !encryptionConfig ? (
                    <div className='flex h-[250px] items-center justify-center'>
                        <div className='flex flex-col items-center gap-3 text-center'>
                            <AlertCircle className='size-8 text-destructive' />
                            <div className='space-y-1'>
                                <p className='font-medium text-destructive'>Failed to load encryption configuration</p>
                                <p className='text-sm text-muted-foreground'>{error}</p>
                            </div>
                            <Button variant='outline' size='sm' onClick={fetchEncryptionConfig}>
                                Try again
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className='space-y-4'>
                        {/* Current Status */}
                        <div className='flex items-center justify-between rounded-lg border bg-muted/30 p-3'>
                            <div className='flex items-center gap-2'>
                                {encryptionConfig?.enabled ? (
                                    <ShieldCheck className='size-5 text-green-500' />
                                ) : (
                                    <ShieldOff className='size-5 text-muted-foreground' />
                                )}
                                <div>
                                    <p className='text-sm font-medium'>Current Status</p>
                                    <p className='text-xs text-muted-foreground'>
                                        {encryptionConfig?.enabled ? `${encryptionConfig.algorithm || 'Encrypted'}` : 'Not configured'}
                                    </p>
                                </div>
                            </div>
                            <Badge variant={encryptionConfig?.enabled ? 'default' : 'outline'}>{encryptionConfig?.enabled ? 'Enabled' : 'Disabled'}</Badge>
                        </div>

                        <Separator />

                        {/* Enable/Disable Toggle */}
                        <div className='flex items-center justify-between'>
                            <div className='space-y-0.5'>
                                <Label htmlFor='enable-encryption' className='text-sm font-medium'>
                                    Default Encryption
                                </Label>
                                <p className='text-xs text-muted-foreground'>Enable server-side encryption for all new objects</p>
                            </div>
                            <Switch id='enable-encryption' checked={enableEncryption} onCheckedChange={setEnableEncryption} />
                        </div>

                        {enableEncryption && (
                            <>
                                <Separator />

                                {/* Encryption Algorithm */}
                                <div className='space-y-2'>
                                    <Label htmlFor='algorithm' className='text-sm font-medium'>
                                        Encryption Type
                                    </Label>
                                    <Select value={algorithm} onValueChange={(value) => setAlgorithm(value as EncryptionAlgorithm)}>
                                        <SelectTrigger id='algorithm' className='w-full'>
                                            <SelectValue>
                                                {ENCRYPTION_OPTIONS.find((o) => o.value === algorithm)?.label || 'Select encryption type'}
                                            </SelectValue>
                                        </SelectTrigger>
                                        <SelectContent>
                                            {ENCRYPTION_OPTIONS.map((option) => (
                                                <SelectItem key={option.value} value={option.value}>
                                                    <div className='flex flex-col'>
                                                        <span>{option.label}</span>
                                                    </div>
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <p className='text-xs text-muted-foreground'>{ENCRYPTION_OPTIONS.find((o) => o.value === algorithm)?.description}</p>
                                </div>

                                {/* KMS Key ID (for KMS algorithms) */}
                                {isKmsAlgorithm && (
                                    <div className='space-y-2'>
                                        <Label htmlFor='kms-key-id' className='text-sm font-medium'>
                                            <div className='flex items-center gap-1'>
                                                <Key className='size-3' />
                                                KMS Key ID (optional)
                                            </div>
                                        </Label>
                                        <Input
                                            id='kms-key-id'
                                            placeholder='arn:aws:kms:region:account:key/key-id'
                                            value={kmsKeyId}
                                            onChange={(e) => setKmsKeyId(e.target.value)}
                                        />
                                        <p className='text-xs text-muted-foreground'>Leave empty to use the default aws/s3 KMS key</p>
                                    </div>
                                )}

                                {/* Bucket Key (for KMS algorithms) */}
                                {isKmsAlgorithm && (
                                    <div className='flex items-center justify-between rounded-lg border bg-muted/20 p-3'>
                                        <div className='flex items-center gap-2'>
                                            <Info className='size-4 text-muted-foreground' />
                                            <div className='space-y-0.5'>
                                                <Label htmlFor='bucket-key' className='text-sm font-medium'>
                                                    S3 Bucket Key
                                                </Label>
                                                <p className='text-xs text-muted-foreground'>Reduces KMS API costs</p>
                                            </div>
                                        </div>
                                        <Switch id='bucket-key' checked={bucketKeyEnabled} onCheckedChange={setBucketKeyEnabled} />
                                    </div>
                                )}
                            </>
                        )}

                        {error && encryptionConfig && (
                            <div className='flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive'>
                                <AlertCircle className='size-4' />
                                {error}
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
