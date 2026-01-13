import { useState, useCallback, useEffect } from 'react';
import { Link2, Loader2, AlertTriangle, Copy, Check, QrCode, Clock, Download } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Toggle } from '@/components/ui/toggle';

import type { GetPresignedUrlInput, GetPresignedUrlResponse } from '@/types/object';

interface PresignedUrlDialogProps {
    isOpen: boolean;
    onClose: () => void;
    /** Bucket name containing the object */
    bucketName: string;
    /** Connection ID to use */
    connectionId: string;
    /** Object key to generate URL for */
    objectKey: string;
    /** Display name for the object */
    displayName: string;
}

type DialogStatus = 'idle' | 'loading' | 'success' | 'error';

/** Expiration time presets in seconds */
const EXPIRATION_PRESETS = [
    { value: 900, label: '15 minutes' },
    { value: 1800, label: '30 minutes' },
    { value: 3600, label: '1 hour' },
    { value: 7200, label: '2 hours' },
    { value: 14400, label: '4 hours' },
    { value: 43200, label: '12 hours' },
    { value: 86400, label: '1 day' },
    { value: 259200, label: '3 days' },
    { value: 604800, label: '7 days (max)' },
];

/** Format expiration time for display */
function formatExpiration(seconds: number): string {
    if (seconds < 3600) {
        return `${Math.round(seconds / 60)} minutes`;
    } else if (seconds < 86400) {
        const hours = Math.round(seconds / 3600);
        return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
    } else {
        const days = Math.round(seconds / 86400);
        return `${days} ${days === 1 ? 'day' : 'days'}`;
    }
}

/** Format expiration timestamp */
function formatExpirationTime(expiresIn: number): string {
    const expirationDate = new Date(Date.now() + expiresIn * 1000);
    return expirationDate.toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
    });
}

export function PresignedUrlDialog({ isOpen, onClose, bucketName, connectionId, objectKey, displayName }: PresignedUrlDialogProps) {
    const [status, setStatus] = useState<DialogStatus>('idle');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [presignedUrl, setPresignedUrl] = useState<string | null>(null);
    const [expiresIn, setExpiresIn] = useState<number>(3600); // Default 1 hour
    const [selectedExpiration, setSelectedExpiration] = useState<string>('3600');
    const [showQrCode, setShowQrCode] = useState(false);
    const [copied, setCopied] = useState(false);

    // Generate presigned URL
    const generateUrl = useCallback(async () => {
        setStatus('loading');
        setErrorMessage(null);
        setCopied(false);

        try {
            const response = await invoke<GetPresignedUrlResponse>('get_presigned_url', {
                input: {
                    bucketName,
                    connectionId,
                    objectKey,
                    expiresIn: parseInt(selectedExpiration, 10),
                } as GetPresignedUrlInput,
            });

            setPresignedUrl(response.url);
            setExpiresIn(response.expiresIn);
            setStatus('success');
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setErrorMessage(message);
            setStatus('error');
        }
    }, [bucketName, connectionId, objectKey, selectedExpiration]);

    // Generate URL when dialog opens or expiration changes
    useEffect(() => {
        if (isOpen && objectKey) {
            generateUrl();
        }
    }, [isOpen, objectKey, selectedExpiration, generateUrl]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            setStatus('idle');
            setErrorMessage(null);
            setPresignedUrl(null);
            setSelectedExpiration('3600');
            setShowQrCode(false);
            setCopied(false);
        }
    }, [isOpen]);

    // Handle close
    const handleClose = useCallback(() => {
        onClose();
    }, [onClose]);

    // Copy URL to clipboard
    const handleCopyUrl = useCallback(async () => {
        if (!presignedUrl) return;

        try {
            await navigator.clipboard.writeText(presignedUrl);
            setCopied(true);
            toast.success('URL copied to clipboard');

            // Reset copied state after 2 seconds
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error('Failed to copy URL to clipboard');
        }
    }, [presignedUrl]);

    // Download QR code as image
    const handleDownloadQr = useCallback(() => {
        const svg = document.querySelector('#presigned-url-qr svg');
        if (!svg) return;

        const svgData = new XMLSerializer().serializeToString(svg);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const img = new Image();

        img.onload = () => {
            canvas.width = img.width;
            canvas.height = img.height;
            ctx?.drawImage(img, 0, 0);
            const pngFile = canvas.toDataURL('image/png');

            const downloadLink = document.createElement('a');
            downloadLink.download = `qr-${displayName}.png`;
            downloadLink.href = pngFile;
            downloadLink.click();

            toast.success('QR code downloaded');
        };

        img.src = 'data:image/svg+xml;base64,' + btoa(svgData);
    }, [displayName]);

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='max-h-[90vh] sm:max-w-[550px]' data-testid='presigned-url-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Link2 className='size-5 text-primary' />
                        Generate Presigned URL
                    </DialogTitle>
                    <DialogDescription className='truncate'>{displayName}</DialogDescription>
                </DialogHeader>

                {/* Loading state */}
                {status === 'loading' && (
                    <div className='flex flex-col items-center justify-center py-12'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Generating URL...</p>
                    </div>
                )}

                {/* Error state */}
                {status === 'error' && (
                    <div className='space-y-4 py-4'>
                        <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                            <AlertTriangle className='size-5 shrink-0 text-destructive' />
                            <div>
                                <p className='text-sm font-medium text-destructive'>Failed to generate URL</p>
                                <p className='mt-1 text-xs text-destructive/80'>{errorMessage}</p>
                            </div>
                        </div>
                        <div className='flex justify-end'>
                            <Button variant='outline' onClick={generateUrl}>
                                Try again
                            </Button>
                        </div>
                    </div>
                )}

                {/* Success state */}
                {status === 'success' && presignedUrl && (
                    <div className='space-y-4'>
                        {/* Expiration selector */}
                        <div className='space-y-2'>
                            <Label htmlFor='expiration'>Expiration Time</Label>
                            <Select value={selectedExpiration} onValueChange={(value) => value && setSelectedExpiration(value)}>
                                <SelectTrigger id='expiration' className='w-full' data-testid='expiration-select'>
                                    <SelectValue>
                                        {EXPIRATION_PRESETS.find((p) => String(p.value) === selectedExpiration)?.label || 'Select expiration time'}
                                    </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                    {EXPIRATION_PRESETS.map((preset) => (
                                        <SelectItem key={preset.value} value={String(preset.value)}>
                                            {preset.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Expiration info */}
                        <div className='flex items-center gap-2 text-sm text-muted-foreground'>
                            <Clock className='size-4' />
                            <span>
                                Expires: <strong>{formatExpirationTime(expiresIn)}</strong> ({formatExpiration(expiresIn)})
                            </span>
                        </div>

                        <Separator />

                        {/* URL display */}
                        <div className='space-y-2'>
                            <div className='flex items-center justify-between'>
                                <Label>Presigned URL</Label>
                                <div className='flex items-center gap-1'>
                                    <Toggle
                                        pressed={showQrCode}
                                        onPressedChange={setShowQrCode}
                                        size='sm'
                                        aria-label='Toggle QR code'
                                        data-testid='toggle-qr-btn'
                                    >
                                        <QrCode className='size-4' />
                                    </Toggle>
                                </div>
                            </div>

                            {/* URL text area */}
                            <div className='relative'>
                                <div
                                    className='max-h-[120px] overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-xs break-all'
                                    data-testid='presigned-url-display'
                                >
                                    {presignedUrl}
                                </div>
                            </div>

                            {/* Copy button */}
                            <Button onClick={handleCopyUrl} className='w-full' variant={copied ? 'outline' : 'default'} data-testid='copy-url-btn'>
                                {copied ? (
                                    <>
                                        <Check className='mr-2 size-4 text-green-500' />
                                        Copied!
                                    </>
                                ) : (
                                    <>
                                        <Copy className='mr-2 size-4' />
                                        Copy URL to Clipboard
                                    </>
                                )}
                            </Button>
                        </div>

                        {/* QR Code display */}
                        {showQrCode && (
                            <>
                                <Separator />
                                <div className='space-y-3'>
                                    <div className='flex items-center justify-between'>
                                        <Label>QR Code</Label>
                                        <Button variant='ghost' size='sm' onClick={handleDownloadQr} data-testid='download-qr-btn'>
                                            <Download className='mr-1 size-4' />
                                            Download QR
                                        </Button>
                                    </div>
                                    <div
                                        id='presigned-url-qr'
                                        className='flex items-center justify-center rounded-md border bg-white p-4'
                                        data-testid='qr-code-display'
                                    >
                                        <QRCodeSVG value={presignedUrl} size={200} level='M' includeMargin={true} />
                                    </div>
                                    <p className='text-center text-xs text-muted-foreground'>Scan this QR code to access the file</p>
                                </div>
                            </>
                        )}

                        {/* Info badges */}
                        <div className='flex flex-wrap items-center gap-2 text-xs'>
                            <Badge variant='secondary'>Bucket: {bucketName}</Badge>
                            <Badge variant='outline'>GET request</Badge>
                        </div>
                    </div>
                )}

                <DialogFooter>
                    <Button onClick={handleClose} variant='outline' data-testid='close-presigned-btn'>
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
