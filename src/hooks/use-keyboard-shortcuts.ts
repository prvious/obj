/**
 * Keyboard Shortcuts Hook
 *
 * Provides a reusable hook for handling keyboard shortcuts with platform-aware modifier keys.
 */

import { useCallback, useEffect } from 'react';

/** Platform detection - true if running on macOS */
const isMac = typeof navigator !== 'undefined' && navigator.platform.includes('Mac');

/** Get the platform-specific modifier key symbol */
export const getModKey = () => (isMac ? '⌘' : 'Ctrl');

/** Get the platform-specific modifier key name */
export const getModKeyName = () => (isMac ? 'Command' : 'Control');

/** Shortcut definition */
export interface KeyboardShortcut {
    /** Key code (e.g., 'f5', 'delete', 'u') */
    key: string;
    /** Whether modifier key (Ctrl/Cmd) is required */
    modKey?: boolean;
    /** Whether Shift key is required */
    shiftKey?: boolean;
    /** Whether Alt key is required */
    altKey?: boolean;
    /** Handler function to call when shortcut is triggered */
    handler: () => void;
    /** Description of the shortcut (for help dialog) */
    description?: string;
    /** Whether the shortcut is currently enabled */
    enabled?: boolean;
}

/** Options for useKeyboardShortcuts hook */
export interface UseKeyboardShortcutsOptions {
    /** Array of shortcuts to register */
    shortcuts: KeyboardShortcut[];
    /** Whether shortcuts are globally enabled (default: true) */
    enabled?: boolean;
    /** Whether to prevent default browser behavior (default: true) */
    preventDefault?: boolean;
}

/**
 * Check if an element is an input-like element that should receive keyboard input
 */
function isInputElement(element: Element | null): boolean {
    if (!element) return false;
    const tagName = element.tagName.toLowerCase();
    return tagName === 'input' || tagName === 'textarea' || tagName === 'select' || (element as HTMLElement).isContentEditable;
}

/**
 * Custom hook for handling keyboard shortcuts
 *
 * @param options - Shortcut configuration options
 */
export function useKeyboardShortcuts(options: UseKeyboardShortcutsOptions) {
    const { shortcuts, enabled = true, preventDefault = true } = options;

    const handleKeyDown = useCallback(
        (event: KeyboardEvent) => {
            // Skip if shortcuts are disabled globally
            if (!enabled) return;

            // Get the active element
            const activeElement = document.activeElement;
            const isInInput = isInputElement(activeElement);

            // Normalize the key to lowercase for comparison
            const key = event.key.toLowerCase();

            // Check each shortcut
            for (const shortcut of shortcuts) {
                // Skip disabled shortcuts
                if (shortcut.enabled === false) continue;

                // Check if the key matches
                const shortcutKey = shortcut.key.toLowerCase();
                if (key !== shortcutKey) continue;

                // Check modifier keys
                const modKeyPressed = event.metaKey || event.ctrlKey;
                const modKeyRequired = shortcut.modKey ?? false;
                const shiftKeyRequired = shortcut.shiftKey ?? false;
                const altKeyRequired = shortcut.altKey ?? false;

                // Verify all modifier requirements
                if (modKeyRequired !== modKeyPressed) continue;
                if (shiftKeyRequired !== event.shiftKey) continue;
                if (altKeyRequired !== event.altKey) continue;

                // Skip shortcuts that don't use modifiers when in an input field
                // (except for special keys like Escape, F-keys)
                if (isInInput && !modKeyRequired && !shortcut.key.startsWith('f') && shortcut.key !== 'escape') {
                    continue;
                }

                // Prevent default behavior
                if (preventDefault) {
                    event.preventDefault();
                    event.stopPropagation();
                }

                // Call the handler
                shortcut.handler();
                return;
            }
        },
        [shortcuts, enabled, preventDefault],
    );

    useEffect(() => {
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleKeyDown]);
}

/** Pre-defined shortcut keys for common actions */
export const SHORTCUT_KEYS = {
    REFRESH: 'f5',
    DELETE: 'delete',
    UPLOAD: 'u',
    DOWNLOAD: 'd',
    SEARCH: 'f',
    NEW_FOLDER: 'n',
    HELP: '?',
    ESCAPE: 'escape',
    SELECT_ALL: 'a',
} as const;

/** Format a shortcut for display (e.g., "Ctrl+U" or "⌘+U") */
export function formatShortcut(shortcut: Pick<KeyboardShortcut, 'key' | 'modKey' | 'shiftKey' | 'altKey'>): string {
    const parts: string[] = [];

    if (shortcut.modKey) {
        parts.push(getModKey());
    }
    if (shortcut.altKey) {
        parts.push('Alt');
    }
    if (shortcut.shiftKey) {
        parts.push('Shift');
    }

    // Format the key nicely
    let keyDisplay = shortcut.key.toUpperCase();
    if (keyDisplay === 'DELETE') keyDisplay = 'Del';
    if (keyDisplay === 'ESCAPE') keyDisplay = 'Esc';
    if (keyDisplay === '?') keyDisplay = '?';

    parts.push(keyDisplay);

    return parts.join('+');
}
