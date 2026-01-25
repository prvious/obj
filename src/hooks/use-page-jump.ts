/**
 * Page Jump Hook
 *
 * A React hook for handling page jumps in token-based pagination systems.
 * This hook manages the state and logic for collecting continuation tokens
 * sequentially when a user wants to jump to a specific page.
 */

import { useState, useCallback, useRef } from 'react';
import { collectPageTokens, initialPageJumpState, type CollectPageTokensOptions, type PageJumpState } from '@/lib/page-jump';

/**
 * Options for the usePageJump hook
 */
export interface UsePageJumpOptions {
    /** The bucket name to list objects from */
    bucketName: string;
    /** Connection ID to use for the S3 operation */
    connectionId: string;
    /** Optional prefix to filter objects */
    prefix?: string;
    /** Optional delimiter for grouping objects (typically "/") */
    delimiter?: string;
    /** Number of items per page */
    pageSize: number;
    /** Current page number (1-indexed) */
    currentPage: number;
    /** Current array of continuation tokens */
    continuationTokens: (string | undefined)[];
    /** Callback to update the continuation tokens */
    onTokensUpdate: (tokens: (string | undefined)[]) => void;
    /** Callback to update the current page */
    onPageChange: (page: number) => void;
    /** Callback when jump completes successfully with the next continuation token */
    onJumpComplete?: (nextContinuationToken: string | undefined, hasMorePages: boolean) => void;
}

/**
 * Return type for the usePageJump hook
 */
export interface UsePageJumpReturn {
    /** Current state of the page jump operation */
    state: PageJumpState;
    /** Function to initiate a page jump */
    jumpToPage: (targetPage: number) => Promise<void>;
    /** Function to cancel an in-progress page jump */
    cancelJump: () => void;
    /** Whether a page jump can be initiated (not currently jumping) */
    canJump: boolean;
}

/**
 * Hook for managing page jumps in token-based pagination.
 *
 * This hook provides a clean interface for jumping to a specific page
 * in a paginated list that uses continuation tokens (like S3's ListObjects API).
 *
 * @example
 * ```tsx
 * function BucketList() {
 *   const [currentPage, setCurrentPage] = useState(1);
 *   const [tokens, setTokens] = useState<(string | undefined)[]>([undefined]);
 *
 *   const { state, jumpToPage, cancelJump, canJump } = usePageJump({
 *     bucketName: 'my-bucket',
 *     connectionId: 'conn-123',
 *     pageSize: 100,
 *     currentPage,
 *     continuationTokens: tokens,
 *     onTokensUpdate: setTokens,
 *     onPageChange: setCurrentPage,
 *   });
 *
 *   return (
 *     <PaginationControls
 *       currentPage={currentPage}
 *       onPageChange={(page) => jumpToPage(page)}
 *       isLoading={state.isJumping}
 *     />
 *   );
 * }
 * ```
 */
export function usePageJump(options: UsePageJumpOptions): UsePageJumpReturn {
    const { bucketName, connectionId, prefix, delimiter, pageSize, currentPage, continuationTokens, onTokensUpdate, onPageChange, onJumpComplete } = options;

    const [state, setState] = useState<PageJumpState>(initialPageJumpState);
    const abortControllerRef = useRef<AbortController | null>(null);

    /**
     * Jump to a specific page by collecting all intermediate tokens
     */
    const jumpToPage = useCallback(
        async (targetPage: number) => {
            // Don't allow jumping while already jumping
            if (state.isJumping) {
                return;
            }

            // If jumping to the same page, do nothing
            if (targetPage === currentPage) {
                return;
            }

            // If jumping backwards and we already have the token, just change the page
            if (targetPage < currentPage && targetPage <= continuationTokens.length) {
                onPageChange(targetPage);
                return;
            }

            // Create a new abort controller for this jump
            abortControllerRef.current = new AbortController();

            // Update state to show we're jumping
            setState({
                isJumping: true,
                currentProgress: continuationTokens.length,
                targetPage,
                error: null,
            });

            try {
                const collectOptions: CollectPageTokensOptions = {
                    bucketName,
                    connectionId,
                    prefix,
                    delimiter,
                    pageSize,
                    targetPage,
                    existingTokens: continuationTokens,
                    onProgress: (current) => {
                        setState((prev) => ({
                            ...prev,
                            currentProgress: current,
                        }));
                    },
                    abortSignal: abortControllerRef.current.signal,
                };

                const result = await collectPageTokens(collectOptions);

                // Update the tokens
                onTokensUpdate(result.tokens);

                if (result.targetPageExists) {
                    // Jump to the target page
                    onPageChange(targetPage);

                    // Notify about the next token
                    onJumpComplete?.(result.nextContinuationToken, result.hasMorePages);
                } else {
                    // Target page doesn't exist (reached end of data)
                    setState((prev) => ({
                        ...prev,
                        error: `Page ${targetPage} does not exist`,
                    }));
                }
            } catch (error) {
                // Handle cancellation
                if (error instanceof Error && error.message === 'Page jump cancelled') {
                    setState((prev) => ({
                        ...prev,
                        isJumping: false,
                        error: null,
                    }));
                    return;
                }

                // Handle other errors
                const errorMessage = error instanceof Error ? error.message : String(error);
                setState((prev) => ({
                    ...prev,
                    error: errorMessage,
                }));
            } finally {
                setState((prev) => ({
                    ...prev,
                    isJumping: false,
                }));
                abortControllerRef.current = null;
            }
        },
        [state.isJumping, currentPage, continuationTokens, bucketName, connectionId, prefix, delimiter, pageSize, onTokensUpdate, onPageChange, onJumpComplete],
    );

    /**
     * Cancel an in-progress page jump
     */
    const cancelJump = useCallback(() => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
    }, []);

    return {
        state,
        jumpToPage,
        cancelJump,
        canJump: !state.isJumping,
    };
}
