/**
 * Utilities for persisting the active connection ID
 */

const ACTIVE_CONNECTION_KEY = 'active-connection-id';

/**
 * Save the active connection ID to localStorage
 */
export function saveActiveConnection(connectionId: string): void {
    try {
        localStorage.setItem(ACTIVE_CONNECTION_KEY, connectionId);
    } catch (error) {
        console.error('Failed to save active connection:', error);
    }
}

/**
 * Get the saved active connection ID from localStorage
 */
export function getActiveConnection(): string | null {
    try {
        return localStorage.getItem(ACTIVE_CONNECTION_KEY);
    } catch (error) {
        console.error('Failed to get active connection:', error);
        return null;
    }
}

/**
 * Clear the saved active connection ID
 */
export function clearActiveConnection(): void {
    try {
        localStorage.removeItem(ACTIVE_CONNECTION_KEY);
    } catch (error) {
        console.error('Failed to clear active connection:', error);
    }
}
