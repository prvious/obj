import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, Settings } from 'lucide-react';

import { SettingsPanel } from '@/components/settings/settings-panel';
import { ListThemeToggle } from '@/components/list-theme-toggle';

export const Route = createFileRoute('/(credential-manager)/settings')({
    component: SettingsPage,
});

function SettingsPage() {
    return (
        <div className='flex min-h-svh w-full flex-col bg-muted p-6 md:p-10' data-testid='settings-page'>
            <div className='mx-auto flex w-full max-w-4xl flex-1 flex-col'>
                <div className='mb-6 flex items-center gap-4'>
                    <Link to='/' className='flex size-7 items-center justify-center rounded-md hover:bg-muted dark:hover:bg-muted/50'>
                        <ArrowLeft className='size-5' />
                        <span className='sr-only'>Back to connections</span>
                    </Link>
                    <div className='flex items-center gap-3'>
                        <div className='flex size-10 items-center justify-center rounded-lg border bg-background'>
                            <Settings className='size-5' />
                        </div>
                        <span className='text-lg font-semibold'>Settings</span>
                    </div>
                </div>

                <div className='flex-1 rounded-lg border bg-card p-6'>
                    <SettingsPanel />
                </div>
            </div>
            <ListThemeToggle />
        </div>
    );
}
