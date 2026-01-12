import { useEffect } from 'react';
import { useStore } from '@nanostores/react';
import { atom } from 'nanostores';

export type Theme = 'light' | 'dark' | 'system';

export const themeStore = atom<Theme>('system');

function getTheme(): Theme {
    if (typeof window === 'undefined') return 'system';
    const stored = localStorage.getItem('theme') as Theme | null;
    return stored || 'system';
}

function setTheme(theme: Theme) {
    localStorage.setItem('theme', theme);
    applyTheme(theme);
    themeStore.set(theme);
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

export function useTheme() {
    const theme = useStore(themeStore);

    useEffect(() => {
        const stored = getTheme();
        themeStore.set(stored);
        applyTheme(stored);

        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const handleChange = () => {
            if (getTheme() === 'system') {
                applyTheme('system');
            }
        };

        mediaQuery.addEventListener('change', handleChange);
        return () => mediaQuery.removeEventListener('change', handleChange);
    }, []);

    return {
        theme,
        setTheme,
    };
}
