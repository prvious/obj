/**
 * Appearance Section
 *
 * Settings section for appearance preferences including theme, date format, etc.
 */

import { Monitor, Moon, Sun } from 'lucide-react';

import type { AppearanceSettings } from '@/types/settings';
import type { Theme } from '@/lib/theme-provider';
import { useTheme } from '@/lib/theme-provider';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface AppearanceSectionProps {
    settings: AppearanceSettings;
    onSettingChange: <K extends keyof AppearanceSettings>(key: K, value: AppearanceSettings[K]) => void;
}

export function AppearanceSection({ settings, onSettingChange }: AppearanceSectionProps) {
    const { setTheme } = useTheme();

    const handleThemeChange = (value: unknown) => {
        if (typeof value !== 'string') return;
        const theme = value as Theme;
        onSettingChange('theme', theme);
        // Also update the global theme provider
        setTheme(theme);
    };
    return (
        <div className='space-y-6'>
            <Card>
                <CardHeader>
                    <CardTitle>Theme</CardTitle>
                    <CardDescription>Choose your preferred color theme</CardDescription>
                </CardHeader>
                <CardContent>
                    <RadioGroup value={settings.theme} onValueChange={handleThemeChange} className='grid grid-cols-3 gap-4'>
                        <div>
                            <RadioGroupItem value='light' id='theme-light' className='peer sr-only' />
                            <Label
                                htmlFor='theme-light'
                                className='flex cursor-pointer flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-4 peer-data-[state=checked]:border-primary hover:bg-accent hover:text-accent-foreground [&:has([data-state=checked])]:border-primary'
                            >
                                <Sun className='mb-3 size-6' />
                                Light
                            </Label>
                        </div>
                        <div>
                            <RadioGroupItem value='dark' id='theme-dark' className='peer sr-only' />
                            <Label
                                htmlFor='theme-dark'
                                className='flex cursor-pointer flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-4 peer-data-[state=checked]:border-primary hover:bg-accent hover:text-accent-foreground [&:has([data-state=checked])]:border-primary'
                            >
                                <Moon className='mb-3 size-6' />
                                Dark
                            </Label>
                        </div>
                        <div>
                            <RadioGroupItem value='system' id='theme-system' className='peer sr-only' />
                            <Label
                                htmlFor='theme-system'
                                className='flex cursor-pointer flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-4 peer-data-[state=checked]:border-primary hover:bg-accent hover:text-accent-foreground [&:has([data-state=checked])]:border-primary'
                            >
                                <Monitor className='mb-3 size-6' />
                                System
                            </Label>
                        </div>
                    </RadioGroup>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Display Options</CardTitle>
                    <CardDescription>Customize how information is displayed</CardDescription>
                </CardHeader>
                <CardContent className='space-y-6'>
                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='human-readable-sizes'>Human-readable file sizes</Label>
                            <p className='text-sm text-muted-foreground'>Show file sizes as KB, MB, GB instead of bytes</p>
                        </div>
                        <Switch
                            id='human-readable-sizes'
                            checked={settings.humanReadableSizes}
                            onCheckedChange={(checked) => onSettingChange('humanReadableSizes', checked)}
                        />
                    </div>

                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='date-format'>Date format</Label>
                            <p className='text-sm text-muted-foreground'>How timestamps are displayed</p>
                        </div>
                        <Select
                            value={settings.dateFormat}
                            onValueChange={(value) => value && onSettingChange('dateFormat', value as AppearanceSettings['dateFormat'])}
                        >
                            <SelectTrigger className='w-40' id='date-format'>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value='relative'>Relative (2 days ago)</SelectItem>
                                <SelectItem value='absolute'>Absolute (Jan 15, 2025)</SelectItem>
                                <SelectItem value='iso'>ISO (2025-01-15)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className='flex items-center justify-between'>
                        <div className='space-y-0.5'>
                            <Label htmlFor='compact-mode'>Compact mode</Label>
                            <p className='text-sm text-muted-foreground'>Use a denser UI layout with smaller spacing</p>
                        </div>
                        <Switch id='compact-mode' checked={settings.compactMode} onCheckedChange={(checked) => onSettingChange('compactMode', checked)} />
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
