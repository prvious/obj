/**
 * Route Guards Utility
 *
 * Provides validation functions for route beforeLoad guards.
 * These utilities help ensure resources exist before rendering routes.
 */

import type { S3ConnectionSanitized } from '@/types/connection';

// In-memory cache of connections loaded from storage
// This will be populated by the app on startup
let connectionsCache: S3ConnectionSanitized[] = [];

/**
 * Set the connections cache
 * Called when connections are loaded from storage
 */
export function setConnectionsCache(connections: S3ConnectionSanitized[]): void {
    connectionsCache = connections;
}

/**
 * Get all available connections
 *
 * @returns Array of sanitized connections from cache
 */
export function getConnections(): S3ConnectionSanitized[] {
    return connectionsCache;
}

/**
 * Validate that a connection exists by ID
 *
 * @param connectionId - The connection ID to validate
 * @returns The connection if found, null otherwise
 */
export function validateConnection(connectionId: string | undefined): S3ConnectionSanitized | null {
    if (!connectionId) {
        return null;
    }

    const connections = getConnections();
    return connections.find((c) => c.id === connectionId) ?? null;
}

/**
 * Check if a connection ID is valid
 *
 * @param connectionId - The connection ID to check
 * @returns True if the connection exists
 */
export function isValidConnectionId(connectionId: string | undefined): boolean {
    return validateConnection(connectionId) !== null;
}
