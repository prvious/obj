/**
 * Startup Types
 * TypeScript interfaces for app startup operations
 */

import { invoke } from '@tauri-apps/api/core';

/**
 * Startup route response
 */
export interface StartupRoute {
    /** The route to navigate to on startup */
    route: string;
}

/**
 * Get the startup route based on active connection
 * Returns the route to the active connection if it exists, otherwise returns the home route
 *
 * @returns The route to navigate to on startup
 */
export async function getStartupRoute(): Promise<StartupRoute> {
    return await invoke<StartupRoute>('get_startup_route');
}
