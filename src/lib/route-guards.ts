/**
 * Route Guards Utility
 *
 * Provides validation functions for route beforeLoad guards.
 * These utilities help ensure resources exist before rendering routes.
 */

import type { S3ConnectionSanitized } from '@/types/connection';

/**
 * Sample connections for demonstration
 * In production, these would be loaded from storage
 */
const SAMPLE_CONNECTIONS: S3ConnectionSanitized[] = [
    {
        id: 'conn-1',
        name: 'Production AWS',
        endpoint: 'https://s3.amazonaws.com',
        region: 'us-east-1',
        accessKey: 'AKIAIOSFODNN7EXAMPLE',
        provider: 'AWS_S3',
        pathStyle: false,
    },
    {
        id: 'conn-2',
        name: 'Local MinIO',
        endpoint: 'http://localhost:9000',
        region: 'us-east-1',
        accessKey: 'minioadmin',
        provider: 'MINIO',
        pathStyle: true,
    },
    {
        id: 'conn-3',
        name: 'Wasabi Storage',
        endpoint: 'https://s3.wasabisys.com',
        region: 'us-east-1',
        accessKey: 'WASABI_ACCESS_KEY',
        provider: 'WASABI',
        pathStyle: false,
    },
];

/**
 * Get all available connections
 *
 * @returns Array of sanitized connections
 */
export function getConnections(): S3ConnectionSanitized[] {
    return SAMPLE_CONNECTIONS;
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
