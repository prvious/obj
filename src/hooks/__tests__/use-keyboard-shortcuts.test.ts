/**
 * Keyboard Shortcuts Hook Unit Tests
 *
 * Tests for the useKeyboardShortcuts hook and related helper functions.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useKeyboardShortcuts, getModKey, getModKeyName, formatShortcut, SHORTCUT_KEYS, type KeyboardShortcut } from '../use-keyboard-shortcuts';

describe('Keyboard Shortcuts Helper Functions', () => {
    describe('getModKey', () => {
        // Note: isMac is evaluated at module load time, so we test the actual value
        // based on the test environment's platform
        it('should return a valid modifier key string', () => {
            const modKey = getModKey();
            expect(['⌘', 'Ctrl']).toContain(modKey);
        });
    });

    describe('getModKeyName', () => {
        it('should return a valid modifier key name', () => {
            const modKeyName = getModKeyName();
            expect(['Command', 'Control']).toContain(modKeyName);
        });
    });

    describe('formatShortcut', () => {
        it('should format a simple key', () => {
            const result = formatShortcut({ key: 'f5' });
            expect(result).toBe('F5');
        });

        it('should format key with modKey (platform-dependent)', () => {
            const result = formatShortcut({ key: 'u', modKey: true });
            // Should contain the key and a modifier
            expect(result).toMatch(/^(Ctrl|⌘)\+U$/);
        });

        it('should format key with modKey and shiftKey (platform-dependent)', () => {
            const result = formatShortcut({ key: 'n', modKey: true, shiftKey: true });
            // Should contain Shift and the key
            expect(result).toMatch(/^(Ctrl|⌘)\+Shift\+N$/);
        });

        it('should format Delete key nicely', () => {
            const result = formatShortcut({ key: 'delete' });
            expect(result).toBe('Del');
        });

        it('should format Escape key nicely', () => {
            const result = formatShortcut({ key: 'escape' });
            expect(result).toBe('Esc');
        });

        it('should handle question mark key', () => {
            const result = formatShortcut({ key: '?' });
            expect(result).toBe('?');
        });

        it('should format with altKey', () => {
            const result = formatShortcut({ key: 'a', altKey: true });
            expect(result).toBe('Alt+A');
        });
    });

    describe('SHORTCUT_KEYS constants', () => {
        it('should have all expected shortcut keys defined', () => {
            expect(SHORTCUT_KEYS.REFRESH).toBe('f5');
            expect(SHORTCUT_KEYS.DELETE).toBe('delete');
            expect(SHORTCUT_KEYS.UPLOAD).toBe('u');
            expect(SHORTCUT_KEYS.DOWNLOAD).toBe('d');
            expect(SHORTCUT_KEYS.SEARCH).toBe('f');
            expect(SHORTCUT_KEYS.NEW_FOLDER).toBe('n');
            expect(SHORTCUT_KEYS.HELP).toBe('?');
            expect(SHORTCUT_KEYS.ESCAPE).toBe('escape');
            expect(SHORTCUT_KEYS.SELECT_ALL).toBe('a');
        });
    });
});

describe('useKeyboardShortcuts Hook', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('should call handler when shortcut key is pressed', () => {
        const handler = vi.fn();
        const shortcuts: KeyboardShortcut[] = [{ key: 'f5', handler }];

        renderHook(() => useKeyboardShortcuts({ shortcuts }));

        // Simulate F5 key press
        act(() => {
            const event = new KeyboardEvent('keydown', {
                key: 'F5',
                bubbles: true,
            });
            window.dispatchEvent(event);
        });

        expect(handler).toHaveBeenCalledTimes(1);
    });

    it('should call handler with modifier key when required', () => {
        const handler = vi.fn();
        const shortcuts: KeyboardShortcut[] = [{ key: 'u', modKey: true, handler }];

        renderHook(() => useKeyboardShortcuts({ shortcuts }));

        // Without modifier - should not call
        act(() => {
            const event = new KeyboardEvent('keydown', {
                key: 'u',
                bubbles: true,
            });
            window.dispatchEvent(event);
        });
        expect(handler).not.toHaveBeenCalled();

        // With Ctrl modifier - should call
        act(() => {
            const event = new KeyboardEvent('keydown', {
                key: 'u',
                ctrlKey: true,
                bubbles: true,
            });
            window.dispatchEvent(event);
        });
        expect(handler).toHaveBeenCalledTimes(1);
    });

    it('should call handler with Meta key (Mac Cmd) when modKey required', () => {
        const handler = vi.fn();
        const shortcuts: KeyboardShortcut[] = [{ key: 'd', modKey: true, handler }];

        renderHook(() => useKeyboardShortcuts({ shortcuts }));

        // With Meta modifier (Mac Cmd)
        act(() => {
            const event = new KeyboardEvent('keydown', {
                key: 'd',
                metaKey: true,
                bubbles: true,
            });
            window.dispatchEvent(event);
        });
        expect(handler).toHaveBeenCalledTimes(1);
    });

    it('should require shift key when specified', () => {
        const handler = vi.fn();
        const shortcuts: KeyboardShortcut[] = [{ key: 'n', modKey: true, shiftKey: true, handler }];

        renderHook(() => useKeyboardShortcuts({ shortcuts }));

        // Without shift - should not call
        act(() => {
            const event = new KeyboardEvent('keydown', {
                key: 'n',
                ctrlKey: true,
                bubbles: true,
            });
            window.dispatchEvent(event);
        });
        expect(handler).not.toHaveBeenCalled();

        // With shift - should call
        act(() => {
            const event = new KeyboardEvent('keydown', {
                key: 'n',
                ctrlKey: true,
                shiftKey: true,
                bubbles: true,
            });
            window.dispatchEvent(event);
        });
        expect(handler).toHaveBeenCalledTimes(1);
    });

    it('should not call handler when disabled', () => {
        const handler = vi.fn();
        const shortcuts: KeyboardShortcut[] = [{ key: 'f5', handler, enabled: false }];

        renderHook(() => useKeyboardShortcuts({ shortcuts }));

        act(() => {
            const event = new KeyboardEvent('keydown', {
                key: 'F5',
                bubbles: true,
            });
            window.dispatchEvent(event);
        });

        expect(handler).not.toHaveBeenCalled();
    });

    it('should not call handler when globally disabled', () => {
        const handler = vi.fn();
        const shortcuts: KeyboardShortcut[] = [{ key: 'f5', handler }];

        renderHook(() => useKeyboardShortcuts({ shortcuts, enabled: false }));

        act(() => {
            const event = new KeyboardEvent('keydown', {
                key: 'F5',
                bubbles: true,
            });
            window.dispatchEvent(event);
        });

        expect(handler).not.toHaveBeenCalled();
    });

    it('should prevent default when preventDefault is true', () => {
        const handler = vi.fn();
        const shortcuts: KeyboardShortcut[] = [{ key: 'f5', handler }];

        renderHook(() => useKeyboardShortcuts({ shortcuts, preventDefault: true }));

        const mockPreventDefault = vi.fn();
        const mockStopPropagation = vi.fn();

        act(() => {
            const event = new KeyboardEvent('keydown', {
                key: 'F5',
                bubbles: true,
            });
            Object.defineProperty(event, 'preventDefault', { value: mockPreventDefault });
            Object.defineProperty(event, 'stopPropagation', { value: mockStopPropagation });
            window.dispatchEvent(event);
        });

        expect(handler).toHaveBeenCalled();
        expect(mockPreventDefault).toHaveBeenCalled();
        expect(mockStopPropagation).toHaveBeenCalled();
    });

    it('should handle multiple shortcuts', () => {
        const handler1 = vi.fn();
        const handler2 = vi.fn();
        const shortcuts: KeyboardShortcut[] = [
            { key: 'f5', handler: handler1 },
            { key: 'escape', handler: handler2 },
        ];

        renderHook(() => useKeyboardShortcuts({ shortcuts }));

        act(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F5', bubbles: true }));
        });
        expect(handler1).toHaveBeenCalledTimes(1);
        expect(handler2).not.toHaveBeenCalled();

        act(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        });
        expect(handler1).toHaveBeenCalledTimes(1);
        expect(handler2).toHaveBeenCalledTimes(1);
    });

    it('should clean up event listener on unmount', () => {
        const handler = vi.fn();
        const shortcuts: KeyboardShortcut[] = [{ key: 'f5', handler }];

        const { unmount } = renderHook(() => useKeyboardShortcuts({ shortcuts }));

        // Handler works before unmount
        act(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F5', bubbles: true }));
        });
        expect(handler).toHaveBeenCalledTimes(1);

        // Unmount the hook
        unmount();

        // Handler should not be called after unmount
        act(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F5', bubbles: true }));
        });
        expect(handler).toHaveBeenCalledTimes(1);
    });

    it('should handle case-insensitive key matching', () => {
        const handler = vi.fn();
        const shortcuts: KeyboardShortcut[] = [{ key: 'f5', handler }];

        renderHook(() => useKeyboardShortcuts({ shortcuts }));

        // Lowercase
        act(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f5', bubbles: true }));
        });
        expect(handler).toHaveBeenCalledTimes(1);

        // Uppercase
        act(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F5', bubbles: true }));
        });
        expect(handler).toHaveBeenCalledTimes(2);
    });

    it('should handle question mark key for help', () => {
        const handler = vi.fn();
        const shortcuts: KeyboardShortcut[] = [{ key: '?', handler }];

        renderHook(() => useKeyboardShortcuts({ shortcuts }));

        act(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }));
        });
        expect(handler).toHaveBeenCalledTimes(1);
    });
});
