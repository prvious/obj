/**
 * Page Jump Utilities Tests
 *
 * Tests for the page jump functionality that collects tokens sequentially
 * for token-based pagination systems like S3.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { collectPageTokens, initialPageJumpState, type CollectPageTokensOptions } from '../page-jump';
import type { ListObjectsResponse } from '@/types/object';

// Mock the tauri invoke function
vi.mock('@tauri-apps/api/core', () => ({
    invoke: vi.fn(),
}));

import { invoke } from '@tauri-apps/api/core';
const mockInvoke = vi.mocked(invoke);

describe('collectPageTokens', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.resetAllMocks();
    });

    const baseOptions: Omit<CollectPageTokensOptions, 'targetPage' | 'existingTokens'> = {
        bucketName: 'test-bucket',
        connectionId: 'conn-123',
        pageSize: 100,
    };

    it('should return existing tokens if target page is already available', async () => {
        const existingTokens = [undefined, 'token-2', 'token-3'];

        const result = await collectPageTokens({
            ...baseOptions,
            targetPage: 2,
            existingTokens,
        });

        expect(mockInvoke).not.toHaveBeenCalled();
        expect(result.tokens).toEqual(existingTokens);
        expect(result.targetPageExists).toBe(true);
        expect(result.targetPageToken).toBe('token-2');
    });

    it('should fetch pages sequentially to reach target page', async () => {
        // Mock responses for pages 1, 2, 3
        mockInvoke
            .mockResolvedValueOnce({
                objects: [],
                commonPrefixes: [],
                nextContinuationToken: 'token-2',
                isTruncated: true,
            } as ListObjectsResponse)
            .mockResolvedValueOnce({
                objects: [],
                commonPrefixes: [],
                nextContinuationToken: 'token-3',
                isTruncated: true,
            } as ListObjectsResponse)
            .mockResolvedValueOnce({
                objects: [],
                commonPrefixes: [],
                nextContinuationToken: 'token-4',
                isTruncated: true,
            } as ListObjectsResponse);

        const result = await collectPageTokens({
            ...baseOptions,
            targetPage: 3,
            existingTokens: [undefined],
        });

        // Should have made 2 API calls (pages 1 and 2 to get tokens for 2 and 3)
        expect(mockInvoke).toHaveBeenCalledTimes(2);
        expect(result.tokens).toEqual([undefined, 'token-2', 'token-3']);
        expect(result.targetPageExists).toBe(true);
        expect(result.targetPageToken).toBe('token-3');
        expect(result.hasMorePages).toBe(true);
        expect(result.nextContinuationToken).toBe('token-3');
    });

    it('should start from last known token', async () => {
        mockInvoke.mockResolvedValueOnce({
            objects: [],
            commonPrefixes: [],
            nextContinuationToken: 'token-4',
            isTruncated: true,
        } as ListObjectsResponse);

        const existingTokens = [undefined, 'token-2', 'token-3'];

        const result = await collectPageTokens({
            ...baseOptions,
            targetPage: 4,
            existingTokens,
        });

        // Should only make 1 API call (starting from page 3 with token-3)
        expect(mockInvoke).toHaveBeenCalledTimes(1);
        expect(mockInvoke).toHaveBeenCalledWith('list_objects', {
            input: expect.objectContaining({
                continuationToken: 'token-3',
            }),
        });
        expect(result.tokens).toEqual([undefined, 'token-2', 'token-3', 'token-4']);
        expect(result.targetPageExists).toBe(true);
        expect(result.targetPageToken).toBe('token-4');
    });

    it('should handle reaching end of data before target page', async () => {
        mockInvoke.mockResolvedValueOnce({
            objects: [],
            commonPrefixes: [],
            nextContinuationToken: undefined,
            isTruncated: false,
        } as ListObjectsResponse);

        const result = await collectPageTokens({
            ...baseOptions,
            targetPage: 5,
            existingTokens: [undefined],
        });

        // Data ends after page 1, can't reach page 5
        expect(result.targetPageExists).toBe(false);
        expect(result.hasMorePages).toBe(false);
    });

    it('should call progress callback for each page', async () => {
        mockInvoke
            .mockResolvedValueOnce({
                objects: [],
                commonPrefixes: [],
                nextContinuationToken: 'token-2',
                isTruncated: true,
            } as ListObjectsResponse)
            .mockResolvedValueOnce({
                objects: [],
                commonPrefixes: [],
                nextContinuationToken: 'token-3',
                isTruncated: true,
            } as ListObjectsResponse);

        const onProgress = vi.fn();

        await collectPageTokens({
            ...baseOptions,
            targetPage: 3,
            existingTokens: [undefined],
            onProgress,
        });

        expect(onProgress).toHaveBeenCalledTimes(2);
        expect(onProgress).toHaveBeenCalledWith(1, 3);
        expect(onProgress).toHaveBeenCalledWith(2, 3);
    });

    it('should throw error for invalid target page', async () => {
        await expect(
            collectPageTokens({
                ...baseOptions,
                targetPage: 0,
                existingTokens: [undefined],
            }),
        ).rejects.toThrow('Target page must be at least 1');

        await expect(
            collectPageTokens({
                ...baseOptions,
                targetPage: -1,
                existingTokens: [undefined],
            }),
        ).rejects.toThrow('Target page must be at least 1');
    });

    it('should handle abort signal', async () => {
        const abortController = new AbortController();

        // Abort immediately
        abortController.abort();

        await expect(
            collectPageTokens({
                ...baseOptions,
                targetPage: 5,
                existingTokens: [undefined],
                abortSignal: abortController.signal,
            }),
        ).rejects.toThrow('Page jump cancelled');
    });

    it('should pass prefix and delimiter to API calls', async () => {
        mockInvoke.mockResolvedValueOnce({
            objects: [],
            commonPrefixes: [],
            nextContinuationToken: 'token-2',
            isTruncated: true,
        } as ListObjectsResponse);

        await collectPageTokens({
            ...baseOptions,
            prefix: 'folder/',
            delimiter: '/',
            targetPage: 2,
            existingTokens: [undefined],
        });

        expect(mockInvoke).toHaveBeenCalledWith('list_objects', {
            input: expect.objectContaining({
                prefix: 'folder/',
                delimiter: '/',
            }),
        });
    });

    it('should return first page token as undefined', async () => {
        const result = await collectPageTokens({
            ...baseOptions,
            targetPage: 1,
            existingTokens: [undefined],
        });

        expect(mockInvoke).not.toHaveBeenCalled();
        expect(result.targetPageToken).toBeUndefined();
        expect(result.targetPageExists).toBe(true);
    });
});

describe('initialPageJumpState', () => {
    it('should have correct initial values', () => {
        expect(initialPageJumpState).toEqual({
            isJumping: false,
            currentProgress: 0,
            targetPage: 0,
            error: null,
        });
    });
});
