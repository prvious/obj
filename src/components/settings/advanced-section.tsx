/**
 * Advanced Section
 *
 * Settings section for advanced/power user preferences.
 */

import type { AdvancedSettings } from '@/types/settings';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface AdvancedSectionProps {
    settings: AdvancedSettings;
    onSettingChange: <K extends keyof AdvancedSettings>(key: K, value: AdvancedSettings[K]) => void;
}

const COMMON_REGIONS = [
    { value: 'us-east-1', label: 'US East (N. Virginia)' },
    { value: 'us-east-2', label: 'US East (Ohio)' },
    { value: 'us-west-1', label: 'US West (N. California)' },
    { value: 'us-west-2', label: 'US West (Oregon)' },
    { value: 'eu-west-1', label: 'Europe (Ireland)' },
    { value: 'eu-west-2', label: 'Europe (London)' },
    { value: 'eu-central-1', label: 'Europe (Frankfurt)' },
    { value: 'ap-northeast-1', label: 'Asia Pacific (Tokyo)' },
    { value: 'ap-southeast-1', label: 'Asia Pacific (Singapore)' },
    { value: 'ap-southeast-2', label: 'Asia Pacific (Sydney)' },
];

export function AdvancedSection({ settings, onSettingChange }: AdvancedSectionProps) {
    return (
        <div className='space-y-6'>
            <Card>
                <CardHeader>
                    <CardTitle>Default Region</CardTitle>
                    <CardDescription>Default AWS region for new connections</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='default-region'>Region</Label>
                            <p className='text-sm text-muted-foreground'>Used when creating new connections</p>
                        </div>
                        <Select value={settings.defaultRegion} onValueChange={(value) => value && onSettingChange('defaultRegion', value)}>
                            <SelectTrigger className='w-52' id='default-region'>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {COMMON_REGIONS.map((region) => (
                                    <SelectItem key={region.value} value={region.value}>
                                        {region.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>File Display</CardTitle>
                    <CardDescription>Options for file listing</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='show-hidden'>Show hidden files</Label>
                            <p className='text-sm text-muted-foreground'>Display files and folders starting with a dot</p>
                        </div>
                        <Switch
                            id='show-hidden'
                            checked={settings.showHiddenFiles}
                            onCheckedChange={(checked) => onSettingChange('showHiddenFiles', checked)}
                        />
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Network</CardTitle>
                    <CardDescription>Network and request settings</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='request-timeout'>Request timeout</Label>
                            <p className='text-sm text-muted-foreground'>Timeout for S3 operations in seconds</p>
                        </div>
                        <Select
                            value={String(settings.requestTimeoutSeconds)}
                            onValueChange={(value) => value && onSettingChange('requestTimeoutSeconds', parseInt(value, 10))}
                        >
                            <SelectTrigger className='w-28' id='request-timeout'>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value='15'>15 sec</SelectItem>
                                <SelectItem value='30'>30 sec</SelectItem>
                                <SelectItem value='60'>1 min</SelectItem>
                                <SelectItem value='120'>2 min</SelectItem>
                                <SelectItem value='300'>5 min</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className='space-y-3'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='custom-user-agent'>Custom user agent</Label>
                            <p className='text-sm text-muted-foreground'>Override the default user agent for S3 requests (optional)</p>
                        </div>
                        <Input
                            id='custom-user-agent'
                            placeholder='Leave empty for default'
                            value={settings.customUserAgent}
                            onChange={(e) => onSettingChange('customUserAgent', e.target.value)}
                        />
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Debugging</CardTitle>
                    <CardDescription>Options for troubleshooting issues</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='debug-logging'>Debug logging</Label>
                            <p className='text-sm text-muted-foreground'>Enable detailed logging for troubleshooting</p>
                        </div>
                        <Switch id='debug-logging' checked={settings.debugLogging} onCheckedChange={(checked) => onSettingChange('debugLogging', checked)} />
                    </div>

                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='verbose-network'>Verbose network logging</Label>
                            <p className='text-sm text-muted-foreground'>Log all S3 requests and responses</p>
                        </div>
                        <Switch
                            id='verbose-network'
                            checked={settings.verboseNetworkLogging}
                            onCheckedChange={(checked) => onSettingChange('verboseNetworkLogging', checked)}
                        />
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
