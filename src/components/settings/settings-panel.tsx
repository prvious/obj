/**
 * Settings Panel
 *
 * Main settings panel component with tabbed sections.
 */

import { useState, useRef } from 'react';
import { toast } from 'sonner';
import { Palette, ArrowUpDown, Shield, Wrench, Download, Upload, RotateCcw } from 'lucide-react';

import type { AppSettings } from '@/types/settings';
import { useSettings } from '@/hooks/use-settings';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';

import { AppearanceSection } from './appearance-section';
import { TransfersSection } from './transfers-section';
import { SecuritySection } from './security-section';
import { AdvancedSection } from './advanced-section';

const TABS = [
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'transfers', label: 'Transfers', icon: ArrowUpDown },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'advanced', label: 'Advanced', icon: Wrench },
] as const;

type TabId = (typeof TABS)[number]['id'];

export function SettingsPanel() {
    const [activeTab, setActiveTab] = useState<TabId>('appearance');
    const [showResetDialog, setShowResetDialog] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const { settings, isLoading, updateSetting, resetAllSettings, downloadSettings, importFromFile } = useSettings();

    const handleSettingChange = <S extends keyof AppSettings, K extends keyof AppSettings[S]>(section: S, key: K, value: AppSettings[S][K]) => {
        updateSetting(section, key, value);
    };

    const handleExport = () => {
        try {
            downloadSettings();
            toast.success('Settings exported', {
                description: 'Your settings have been downloaded as a JSON file.',
            });
        } catch (error) {
            toast.error('Export failed', {
                description: error instanceof Error ? error.message : 'Failed to export settings',
            });
        }
    };

    const handleImportClick = () => {
        fileInputRef.current?.click();
    };

    const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        try {
            await importFromFile(file);
            toast.success('Settings imported', {
                description: 'Your settings have been restored from the file.',
            });
        } catch (error) {
            toast.error('Import failed', {
                description: error instanceof Error ? error.message : 'Failed to import settings',
            });
        }

        // Reset the input so the same file can be selected again
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleReset = () => {
        resetAllSettings();
        setShowResetDialog(false);
        toast.success('Settings reset', {
            description: 'All settings have been restored to their defaults.',
        });
    };

    if (isLoading) {
        return (
            <div className='flex h-full items-center justify-center'>
                <div className='text-muted-foreground'>Loading settings...</div>
            </div>
        );
    }

    return (
        <div className='flex h-full flex-col' data-testid='settings-panel'>
            <div className='flex items-center justify-between border-b pb-4'>
                <div>
                    <h1 className='text-2xl font-bold tracking-tight'>Settings</h1>
                    <p className='text-sm text-muted-foreground'>Manage your application preferences</p>
                </div>
                <div className='flex items-center gap-2'>
                    <Button variant='outline' size='sm' onClick={handleExport}>
                        <Download className='mr-2 size-4' />
                        Export
                    </Button>
                    <Button variant='outline' size='sm' onClick={handleImportClick}>
                        <Upload className='mr-2 size-4' />
                        Import
                    </Button>
                    <Button variant='outline' size='sm' onClick={() => setShowResetDialog(true)}>
                        <RotateCcw className='mr-2 size-4' />
                        Reset
                    </Button>
                    <input
                        ref={fileInputRef}
                        type='file'
                        accept='.json,application/json'
                        className='hidden'
                        onChange={handleImport}
                        data-testid='settings-import-input'
                    />
                </div>
            </div>

            <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as TabId)} className='mt-6 flex flex-1 flex-col overflow-hidden'>
                <TabsList className='grid w-full grid-cols-4'>
                    {TABS.map((tab) => (
                        <TabsTrigger key={tab.id} value={tab.id} className='flex items-center gap-2' data-testid={`settings-tab-${tab.id}`}>
                            <tab.icon className='size-4' />
                            <span className='hidden sm:inline'>{tab.label}</span>
                        </TabsTrigger>
                    ))}
                </TabsList>

                <ScrollArea className='mt-6 flex-1'>
                    <div className='pr-4'>
                        <TabsContent value='appearance' className='mt-0'>
                            <AppearanceSection settings={settings.appearance} onSettingChange={(key, value) => handleSettingChange('appearance', key, value)} />
                        </TabsContent>

                        <TabsContent value='transfers' className='mt-0'>
                            <TransfersSection settings={settings.transfers} onSettingChange={(key, value) => handleSettingChange('transfers', key, value)} />
                        </TabsContent>

                        <TabsContent value='security' className='mt-0'>
                            <SecuritySection settings={settings.security} onSettingChange={(key, value) => handleSettingChange('security', key, value)} />
                        </TabsContent>

                        <TabsContent value='advanced' className='mt-0'>
                            <AdvancedSection settings={settings.advanced} onSettingChange={(key, value) => handleSettingChange('advanced', key, value)} />
                        </TabsContent>
                    </div>
                </ScrollArea>
            </Tabs>

            <AlertDialog open={showResetDialog} onOpenChange={setShowResetDialog}>
                <AlertDialogContent data-testid='reset-settings-dialog'>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Reset Settings</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to reset all settings to their defaults? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleReset} data-testid='confirm-reset-btn'>
                            Reset All
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
