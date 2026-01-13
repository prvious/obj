/**
 * Connection Export/Import Types
 * TypeScript interfaces matching the Rust structs for connection import/export
 */

import { invoke } from '@tauri-apps/api/core';

/**
 * Exported connection credentials (plaintext, only when no password protection)
 */
export interface ExportedCredentials {
    accessKey: string;
    secretKey: string;
}

/**
 * Exported connection data
 */
export interface ExportedConnection {
    id: string;
    name: string;
    endpoint: string;
    region: string;
    provider: string;
    pathStyle: boolean;
    /** Encrypted credentials (when password protected) */
    encryptedCredentials?: string;
    /** Nonce for decryption */
    nonce?: string;
    /** Plaintext credentials (when no password protection) */
    credentials?: ExportedCredentials;
}

/**
 * Connection export file structure
 */
export interface ConnectionExport {
    version: string;
    exportedAt: string;
    passwordProtected: boolean;
    connectionCount: number;
    connections: ExportedConnection[];
}

/**
 * Import result for a single connection
 */
export interface ImportConnectionResult {
    name: string;
    success: boolean;
    error?: string;
    duplicate: boolean;
    action?: string;
}

/**
 * Import result summary
 */
export interface ImportResult {
    total: number;
    imported: number;
    skipped: number;
    failed: number;
    results: ImportConnectionResult[];
}

/**
 * Merge strategy for handling duplicates during import
 */
export type MergeStrategy = 'skip' | 'overwrite' | 'rename';

/**
 * Input for import operation
 */
export interface ImportInput {
    exportData: string;
    password?: string;
    mergeStrategy: MergeStrategy;
}

// Tauri invoke wrappers

/**
 * Export connections to encrypted JSON
 */
export async function exportConnections(connectionIds?: string[], password?: string): Promise<string> {
    return invoke<string>('export_connections', {
        connectionIds,
        password,
    });
}

/**
 * Import connections from exported JSON
 */
export async function importConnections(input: ImportInput): Promise<ImportResult> {
    return invoke<ImportResult>('import_connections', { input });
}

/**
 * Validate an export file without importing
 */
export async function validateExportFile(exportData: string): Promise<ConnectionExport> {
    return invoke<ConnectionExport>('validate_export_file', { exportData });
}

/**
 * Check if export file is password protected
 */
export async function isExportPasswordProtected(exportData: string): Promise<boolean> {
    return invoke<boolean>('is_export_password_protected', { exportData });
}

/**
 * Download export data as a file
 */
export function downloadExportFile(exportData: string, filename?: string): void {
    const blob = new Blob([exportData], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || `obj-connections-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

/**
 * Read import file content
 */
export function readImportFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            const content = event.target?.result as string;
            resolve(content);
        };
        reader.onerror = () => {
            reject(new Error('Failed to read file'));
        };
        reader.readAsText(file);
    });
}
