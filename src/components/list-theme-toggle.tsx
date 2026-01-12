import { Moon, Sun, Monitor } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

type Theme = 'light' | 'dark' | 'system';

function getTheme(): Theme {
    if (typeof window === 'undefined') return 'system';
    const stored = localStorage.getItem('theme') as Theme | null;
    return stored || 'system';
}

function setTheme(theme: Theme) {
    localStorage.setItem('theme', theme);
    applyTheme(theme);
}

function applyTheme(theme: Theme) {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');

    if (theme === 'system') {
        const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        root.classList.add(systemTheme);
    } else {
        root.classList.add(theme);
    }
}

export function ListThemeToggle() {
    const [theme, setThemeState] = useState<Theme>('system');
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const stored = getTheme();
        setThemeState(stored);
        applyTheme(stored);

        // Listen for system theme changes
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const handleChange = () => {
            if (getTheme() === 'system') {
                applyTheme('system');
            }
        };

        mediaQuery.addEventListener('change', handleChange);
        return () => mediaQuery.removeEventListener('change', handleChange);
    }, []);

    const handleThemeChange = (newTheme: Theme) => {
        setThemeState(newTheme);
        setTheme(newTheme);
        setOpen(false);
    };

    const getIcon = () => {
        if (theme === 'light') return <Sun className='size-3' />;
        if (theme === 'dark') return <Moon className='size-3' />;
        return <Monitor className='size-3' />;
    };

    const getLabel = () => {
        if (theme === 'light') return 'Light';
        if (theme === 'dark') return 'Dark';
        return 'System';
    };

    return (
        <div className='fixed bottom-6 left-6 z-50'>
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger className='inline-flex h-auto items-center gap-1.5 p-0 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline'>
                    {getIcon()}
                    <span>{getLabel()}</span>
                </PopoverTrigger>
                <PopoverContent className='w-36 p-1' align='start' side='top'>
                    <div className='flex flex-col gap-0.5'>
                        <Button
                            variant={theme === 'light' ? 'secondary' : 'ghost'}
                            size='sm'
                            className='justify-start gap-2 text-xs font-normal'
                            onClick={() => handleThemeChange('light')}
                        >
                            <Sun className='size-3' />
                            <span>Light</span>
                        </Button>
                        <Button
                            variant={theme === 'dark' ? 'secondary' : 'ghost'}
                            size='sm'
                            className='justify-start gap-2 text-xs font-normal'
                            onClick={() => handleThemeChange('dark')}
                        >
                            <Moon className='size-3' />
                            <span>Dark</span>
                        </Button>
                        <Button
                            variant={theme === 'system' ? 'secondary' : 'ghost'}
                            size='sm'
                            className='justify-start gap-2 text-xs font-normal'
                            onClick={() => handleThemeChange('system')}
                        >
                            <Monitor className='size-3' />
                            <span>System</span>
                        </Button>
                    </div>
                </PopoverContent>
            </Popover>
        </div>
    );
}
