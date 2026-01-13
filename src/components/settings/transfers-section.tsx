/**
 * Transfers Section
 *
 * Settings section for upload/download preferences including bandwidth throttling.
 */

import type { TransferSettings } from '@/types/settings';

import { formatBandwidth } from '@/types/bandwidth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface TransfersSectionProps {
    settings: TransferSettings;
    onSettingChange: <K extends keyof TransferSettings>(key: K, value: TransferSettings[K]) => void;
}

/** Preset bandwidth limits in bytes/sec */
const BANDWIDTH_PRESETS = [
    { value: 0, label: 'Unlimited' },
    { value: 125 * 1024, label: '1 Mbps' },
    { value: 625 * 1024, label: '5 Mbps' },
    { value: 1.25 * 1024 * 1024, label: '10 Mbps' },
    { value: 2.5 * 1024 * 1024, label: '20 Mbps' },
    { value: 6.25 * 1024 * 1024, label: '50 Mbps' },
    { value: 12.5 * 1024 * 1024, label: '100 Mbps' },
];

export function TransfersSection({ settings, onSettingChange }: TransfersSectionProps) {
    return (
        <div className='space-y-6'>
            <Card>
                <CardHeader>
                    <CardTitle>Concurrency</CardTitle>
                    <CardDescription>Control how many files transfer simultaneously</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='concurrent-uploads'>Concurrent uploads</Label>
                            <p className='text-sm text-muted-foreground'>Maximum number of simultaneous uploads</p>
                        </div>
                        <Select
                            value={String(settings.maxConcurrentUploads)}
                            onValueChange={(value) => value && onSettingChange('maxConcurrentUploads', parseInt(value, 10))}
                        >
                            <SelectTrigger className='w-24' id='concurrent-uploads'>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {[1, 2, 3, 4, 5, 6, 8, 10].map((num) => (
                                    <SelectItem key={num} value={String(num)}>
                                        {num}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='concurrent-downloads'>Concurrent downloads</Label>
                            <p className='text-sm text-muted-foreground'>Maximum number of simultaneous downloads</p>
                        </div>
                        <Select
                            value={String(settings.maxConcurrentDownloads)}
                            onValueChange={(value) => value && onSettingChange('maxConcurrentDownloads', parseInt(value, 10))}
                        >
                            <SelectTrigger className='w-24' id='concurrent-downloads'>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {[1, 2, 3, 4, 5, 6, 8, 10].map((num) => (
                                    <SelectItem key={num} value={String(num)}>
                                        {num}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Multipart Uploads</CardTitle>
                    <CardDescription>Settings for large file uploads</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='multipart-threshold'>Multipart threshold</Label>
                            <p className='text-sm text-muted-foreground'>Files larger than this will use multipart upload</p>
                        </div>
                        <Select
                            value={String(settings.multipartThresholdMb)}
                            onValueChange={(value) => value && onSettingChange('multipartThresholdMb', parseInt(value, 10))}
                        >
                            <SelectTrigger className='w-28' id='multipart-threshold'>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {[50, 100, 250, 500, 1000].map((mb) => (
                                    <SelectItem key={mb} value={String(mb)}>
                                        {mb >= 1000 ? `${mb / 1000} GB` : `${mb} MB`}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Error Handling</CardTitle>
                    <CardDescription>How to handle failed transfers</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='auto-retry'>Auto-retry failed transfers</Label>
                            <p className='text-sm text-muted-foreground'>Automatically retry transfers that fail</p>
                        </div>
                        <Switch
                            id='auto-retry'
                            checked={settings.autoRetryFailedTransfers}
                            onCheckedChange={(checked) => onSettingChange('autoRetryFailedTransfers', checked)}
                        />
                    </div>

                    {settings.autoRetryFailedTransfers && (
                        <div className='flex items-center justify-between'>
                            <div className='space-y-0.5'>
                                <Label htmlFor='retry-attempts'>Retry attempts</Label>
                                <p className='text-sm text-muted-foreground'>Number of times to retry failed transfers</p>
                            </div>
                            <Select
                                value={String(settings.retryAttempts)}
                                onValueChange={(value) => value && onSettingChange('retryAttempts', parseInt(value, 10))}
                            >
                                <SelectTrigger className='w-24' id='retry-attempts'>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {[1, 2, 3, 5, 10].map((num) => (
                                        <SelectItem key={num} value={String(num)}>
                                            {num}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>File Handling</CardTitle>
                    <CardDescription>Options for downloaded and uploaded files</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='preserve-timestamps'>Preserve timestamps</Label>
                            <p className='text-sm text-muted-foreground'>Keep original modification times on downloaded files</p>
                        </div>
                        <Switch
                            id='preserve-timestamps'
                            checked={settings.preserveTimestamps}
                            onCheckedChange={(checked) => onSettingChange('preserveTimestamps', checked)}
                        />
                    </div>

                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='overwrite-confirm'>Overwrite without confirmation</Label>
                            <p className='text-sm text-muted-foreground'>Skip confirmation when overwriting existing files</p>
                        </div>
                        <Switch
                            id='overwrite-confirm'
                            checked={settings.overwriteWithoutConfirm}
                            onCheckedChange={(checked) => onSettingChange('overwriteWithoutConfirm', checked)}
                        />
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Bandwidth Throttling</CardTitle>
                    <CardDescription>Limit upload and download speeds to manage bandwidth usage</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='bandwidth-throttling'>Enable bandwidth throttling</Label>
                            <p className='text-sm text-muted-foreground'>Limit transfer speeds to conserve bandwidth</p>
                        </div>
                        <Switch
                            id='bandwidth-throttling'
                            checked={settings.bandwidthThrottlingEnabled}
                            onCheckedChange={(checked) => onSettingChange('bandwidthThrottlingEnabled', checked)}
                        />
                    </div>

                    {settings.bandwidthThrottlingEnabled && (
                        <>
                            <div className='flex items-center justify-between'>
                                <div className='space-y-0.5'>
                                    <Label htmlFor='upload-speed-limit'>Upload speed limit</Label>
                                    <p className='text-sm text-muted-foreground'>Maximum upload speed ({formatBandwidth(settings.uploadSpeedLimit)})</p>
                                </div>
                                <Select
                                    value={String(settings.uploadSpeedLimit)}
                                    onValueChange={(value) => value && onSettingChange('uploadSpeedLimit', parseFloat(value))}
                                >
                                    <SelectTrigger className='w-32' id='upload-speed-limit'>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {BANDWIDTH_PRESETS.map((preset) => (
                                            <SelectItem key={preset.value} value={String(preset.value)}>
                                                {preset.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className='flex items-center justify-between'>
                                <div className='space-y-0.5'>
                                    <Label htmlFor='download-speed-limit'>Download speed limit</Label>
                                    <p className='text-sm text-muted-foreground'>Maximum download speed ({formatBandwidth(settings.downloadSpeedLimit)})</p>
                                </div>
                                <Select
                                    value={String(settings.downloadSpeedLimit)}
                                    onValueChange={(value) => value && onSettingChange('downloadSpeedLimit', parseFloat(value))}
                                >
                                    <SelectTrigger className='w-32' id='download-speed-limit'>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {BANDWIDTH_PRESETS.map((preset) => (
                                            <SelectItem key={preset.value} value={String(preset.value)}>
                                                {preset.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
