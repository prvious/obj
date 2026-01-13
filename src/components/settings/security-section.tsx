/**
 * Security Section
 *
 * Settings section for security and privacy preferences.
 */

import type { SecuritySettings } from '@/types/settings';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface SecuritySectionProps {
    settings: SecuritySettings;
    onSettingChange: <K extends keyof SecuritySettings>(key: K, value: SecuritySettings[K]) => void;
}

export function SecuritySection({ settings, onSettingChange }: SecuritySectionProps) {
    return (
        <div className='space-y-6'>
            <Card>
                <CardHeader>
                    <CardTitle>Vault Security</CardTitle>
                    <CardDescription>Manage credential vault security settings</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='auto-lock'>Auto-lock vault</Label>
                            <p className='text-sm text-muted-foreground'>Lock the vault after a period of inactivity</p>
                        </div>
                        <Select
                            value={String(settings.autoLockMinutes)}
                            onValueChange={(value) => value && onSettingChange('autoLockMinutes', parseInt(value, 10))}
                        >
                            <SelectTrigger className='w-32' id='auto-lock'>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value='0'>Never</SelectItem>
                                <SelectItem value='5'>5 minutes</SelectItem>
                                <SelectItem value='15'>15 minutes</SelectItem>
                                <SelectItem value='30'>30 minutes</SelectItem>
                                <SelectItem value='60'>1 hour</SelectItem>
                                <SelectItem value='120'>2 hours</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Clipboard Security</CardTitle>
                    <CardDescription>Control clipboard behavior for sensitive data</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='clear-clipboard'>Clear clipboard</Label>
                            <p className='text-sm text-muted-foreground'>Automatically clear clipboard after copying sensitive data</p>
                        </div>
                        <Select
                            value={String(settings.clearClipboardSeconds)}
                            onValueChange={(value) => value && onSettingChange('clearClipboardSeconds', parseInt(value, 10))}
                        >
                            <SelectTrigger className='w-32' id='clear-clipboard'>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value='0'>Never</SelectItem>
                                <SelectItem value='10'>10 seconds</SelectItem>
                                <SelectItem value='30'>30 seconds</SelectItem>
                                <SelectItem value='60'>1 minute</SelectItem>
                                <SelectItem value='120'>2 minutes</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Privacy</CardTitle>
                    <CardDescription>Control how sensitive information is displayed</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='mask-access-keys'>Mask access keys</Label>
                            <p className='text-sm text-muted-foreground'>Hide access keys in the UI by default</p>
                        </div>
                        <Switch
                            id='mask-access-keys'
                            checked={settings.maskAccessKeys}
                            onCheckedChange={(checked) => onSettingChange('maskAccessKeys', checked)}
                        />
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Confirmations</CardTitle>
                    <CardDescription>Safety confirmations for destructive actions</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='confirm-delete'>Confirm before delete</Label>
                            <p className='text-sm text-muted-foreground'>Show confirmation dialog before deleting objects</p>
                        </div>
                        <Switch
                            id='confirm-delete'
                            checked={settings.confirmBeforeDelete}
                            onCheckedChange={(checked) => onSettingChange('confirmBeforeDelete', checked)}
                        />
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
