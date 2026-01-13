/**
 * Keyboard Shortcuts Help Dialog
 *
 * Displays a dialog showing all available keyboard shortcuts in the application.
 */

import { Keyboard } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { getModKey } from '@/hooks';

interface ShortcutEntry {
    keys: string;
    description: string;
}

interface ShortcutGroup {
    title: string;
    shortcuts: ShortcutEntry[];
}

/** Build the list of keyboard shortcuts */
function getShortcuts(): ShortcutGroup[] {
    const modKey = getModKey();

    return [
        {
            title: 'General',
            shortcuts: [
                { keys: '?', description: 'Show keyboard shortcuts help' },
                { keys: 'F5', description: 'Refresh current view' },
                { keys: 'Esc', description: 'Clear selection / Close dialog' },
            ],
        },
        {
            title: 'File Operations',
            shortcuts: [
                { keys: `${modKey}+U`, description: 'Upload files' },
                { keys: `${modKey}+D`, description: 'Download selected files' },
                { keys: 'Del', description: 'Delete selected files' },
                { keys: `${modKey}+Shift+N`, description: 'Create new folder' },
            ],
        },
        {
            title: 'Selection',
            shortcuts: [
                { keys: `${modKey}+A`, description: 'Select all files' },
                { keys: `${modKey}+Click`, description: 'Toggle selection' },
                { keys: 'Shift+Click', description: 'Select range' },
            ],
        },
        {
            title: 'Search',
            shortcuts: [{ keys: `${modKey}+F`, description: 'Focus search filter' }],
        },
    ];
}

interface KeyboardShortcutsDialogProps {
    isOpen: boolean;
    onClose: () => void;
}

export function KeyboardShortcutsDialog({ isOpen, onClose }: KeyboardShortcutsDialogProps) {
    const shortcutGroups = getShortcuts();

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className='sm:max-w-md' data-testid='keyboard-shortcuts-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <Keyboard className='size-5' />
                        Keyboard Shortcuts
                    </DialogTitle>
                    <DialogDescription>Quick reference for all available keyboard shortcuts</DialogDescription>
                </DialogHeader>

                <div className='space-y-4'>
                    {shortcutGroups.map((group) => (
                        <div key={group.title}>
                            <h3 className='mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase'>{group.title}</h3>
                            <div className='space-y-1'>
                                {group.shortcuts.map((shortcut) => (
                                    <div key={shortcut.keys} className='flex items-center justify-between py-1'>
                                        <span className='text-sm text-foreground'>{shortcut.description}</span>
                                        <kbd className='rounded border border-border bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground'>
                                            {shortcut.keys}
                                        </kbd>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>

                <div className='mt-2 text-center text-xs text-muted-foreground'>
                    Press <kbd className='rounded border border-border bg-muted px-1.5 py-0.5 font-mono'>Esc</kbd> or click outside to close
                </div>
            </DialogContent>
        </Dialog>
    );
}
