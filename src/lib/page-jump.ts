/**
 * Page Jump Utilities
 *
 * Utilities for handling page jumps in token-based pagination systems like S3.
 * S3's ListObjects API uses continuation tokens, which requires sequential fetching
 * to reach a specific page. This module provides functions to collect tokens
 * sequentially when a user wants to jump to a specific page.
 */

import { invoke } from '@tauri-apps/api/core';
import type { ListObjectsInput, ListObjectsResponse } from '@/types/object';

/**
 * Options for collecting page tokens
 */
export interface CollectPageTokensOptions {
    /** The bucket name to list objects from */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** Optional prefix to filter objects */
    prefix?: string;
    /** Optional delimiter for grouping objects */
    delimiter?: string;
    /** Number of items per page */
    pageSize: number;
    /** Target page number (1-indexed) */
    targetPage: number;
    /** Already collected tokens (token at index i is for page i+1) */
    existingTokens: (string | undefined)[];
    /** Optional callback for progress updates */
    onProgress?: (currentPage: number, targetPage: number) => void;
    /** Optional abort signal to cancel the operation */
    abortSignal?: AbortSignal;
}

/**
 * Result of collecting page tokens
 */
export interface CollectPageTokensResult {
    /** Updated array of tokens (token at index i is for page i+1) */
    tokens: (string | undefined)[];
    /** Whether the target page exists (not truncated before reaching it) */
    targetPageExists: boolean;
    /** The token for the target page (undefined for first page) */
    targetPageToken: string | undefined;
    /** Whether there are more pages after the target */
    hasMorePages: boolean;
    /** Next continuation token after the target page (if any) */
    nextContinuationToken?: string;
}

/**
 * Collects continuation tokens sequentially to enable jumping to a specific page.
 *
 * S3's ListObjects API only returns the next continuation token, so to jump to page N,
 * we need to fetch pages 1 through N-1 to collect all intermediate tokens.
 *
 * This function optimizes by:
 * - Reusing already collected tokens
 * - Starting from the last known token
 * - Supporting cancellation via AbortSignal
 *
 * @example
 * ```typescript
 * // Jump to page 5 from page 1
 * const result = await collectPageTokens({
 *   bucketName: 'my-bucket',
 *   connectionId: 'conn-123',
 *   pageSize: 100,
 *   targetPage: 5,
 *   existingTokens: [undefined], // Only have token for page 1
 *   onProgress: (current, target) => {
 *     console.log(`Fetching page ${current} of ${target}`);
 *   },
 * });
 *
 * if (result.targetPageExists) {
 *   // Use result.targetPageToken to fetch the target page
 *   // Use result.tokens to update the token cache
 * }
 * ```
 */
export async function collectPageTokens(options: CollectPageTokensOptions): Promise<CollectPageTokensResult> {
    const { bucketName, connectionId, prefix, delimiter, pageSize, targetPage, existingTokens, onProgress, abortSignal } = options;

    // Validate target page
    if (targetPage < 1) {
        throw new Error('Target page must be at least 1');
    }

    // If we already have the token for the target page, return immediately
    if (existingTokens.length >= targetPage) {
        return {
            tokens: existingTokens,
            targetPageExists: true,
            targetPageToken: existingTokens[targetPage - 1],
            hasMorePages: existingTokens.length > targetPage,
            nextContinuationToken: existingTokens.length > targetPage ? existingTokens[targetPage] : undefined,
        };
    }

    // Copy existing tokens to avoid mutation
    const tokens = [...existingTokens];

    // Start from the last page we have a token for
    let currentPage = tokens.length;
    let currentToken = tokens[currentPage - 1];
    let isTruncated = true;
    let nextToken: string | undefined;

    // Fetch pages sequentially until we reach the target or run out of pages
    while (currentPage < targetPage && isTruncated) {
        // Check for cancellation
        if (abortSignal?.aborted) {
            throw new Error('Page jump cancelled');
        }

        // Report progress
        onProgress?.(currentPage, targetPage);

        // Build the request for the current page
        const input: ListObjectsInput = {
            bucketName,
            connectionId,
            prefix: prefix || undefined,
            delimiter,
            maxKeys: pageSize,
            continuationToken: currentToken,
        };

        // Fetch the page
        const response = await invoke<ListObjectsResponse>('list_objects', { input });

        // Store the next token
        nextToken = response.nextContinuationToken;
        isTruncated = response.isTruncated;

        // Move to the next page
        currentPage++;
        currentToken = nextToken;

        // Store the token for this page (token at index i is for page i+1)
        if (currentPage <= targetPage) {
            tokens[currentPage - 1] = currentToken;
        }
    }

    // Check if we reached the target page
    const targetPageExists = currentPage >= targetPage;

    return {
        tokens,
        targetPageExists,
        targetPageToken: targetPageExists ? tokens[targetPage - 1] : undefined,
        hasMorePages: isTruncated,
        nextContinuationToken: nextToken,
    };
}

/**
 * State for managing page jump operations
 */
export interface PageJumpState {
    /** Whether a page jump is in progress */
    isJumping: boolean;
    /** Current progress (page being fetched) */
    currentProgress: number;
    /** Target page */
    targetPage: number;
    /** Error message if the jump failed */
    error: string | null;
}

/**
 * Initial state for page jump operations
 */
export const initialPageJumpState: PageJumpState = {
    isJumping: false,
    currentProgress: 0,
    targetPage: 0,
    error: null,
};
