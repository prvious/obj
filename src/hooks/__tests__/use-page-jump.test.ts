/**
 * Page Jump Hook Tests
 *
 * Tests for the usePageJump React hook.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { usePageJump, type UsePageJumpOptions } from '../use-page-jump';
import type { ListObjectsResponse } from '@/types/object';

// Mock the tauri invoke function
vi.mock('@tauri-apps/api/core', () => ({
    invoke: vi.fn(),
}));

import { invoke } from '@tauri-apps/api/core';
const mockInvoke = vi.mocked(invoke);

describe('usePageJump', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.resetAllMocks();
    });

    const createOptions = (overrides: Partial<UsePageJumpOptions> = {}): UsePageJumpOptions => ({
        bucketName: 'test-bucket',
        connectionId: 'conn-123',
        pageSize: 100,
        currentPage: 1,
        continuationTokens: [undefined],
        onTokensUpdate: vi.fn(),
        onPageChange: vi.fn(),
        ...overrides,
    });

    it('should initialize with correct state', () => {
        const options = createOptions();
        const { result } = renderHook(() => usePageJump(options));

        expect(result.current.state).toEqual({
            isJumping: false,
            currentProgress: 0,
            targetPage: 0,
            error: null,
        });
        expect(result.current.canJump).toBe(true);
    });

    it('should jump to a page that already has a token', async () => {
        const onPageChange = vi.fn();
        const options = createOptions({
            currentPage: 3,
            continuationTokens: [undefined, 'token-2', 'token-3'],
            onPageChange,
        });

        const { result } = renderHook(() => usePageJump(options));

        await act(async () => {
            await result.current.jumpToPage(2);
        });

        // Should just change page without fetching
        expect(mockInvoke).not.toHaveBeenCalled();
        expect(onPageChange).toHaveBeenCalledWith(2);
    });

    it('should not jump if already on the same page', async () => {
        const onPageChange = vi.fn();
        const options = createOptions({
            currentPage: 2,
            onPageChange,
        });

        const { result } = renderHook(() => usePageJump(options));

        await act(async () => {
            await result.current.jumpToPage(2);
        });

        expect(mockInvoke).not.toHaveBeenCalled();
        expect(onPageChange).not.toHaveBeenCalled();
    });

    it('should collect tokens when jumping forward', async () => {
        const onTokensUpdate = vi.fn();
        const onPageChange = vi.fn();
        const onJumpComplete = vi.fn();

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

        const options = createOptions({
            onTokensUpdate,
            onPageChange,
            onJumpComplete,
        });

        const { result } = renderHook(() => usePageJump(options));

        await act(async () => {
            await result.current.jumpToPage(3);
        });

        // Should have updated tokens
        expect(onTokensUpdate).toHaveBeenCalledWith([undefined, 'token-2', 'token-3']);
        expect(onPageChange).toHaveBeenCalledWith(3);
        expect(onJumpComplete).toHaveBeenCalledWith('token-3', true);
    });

    it('should update state during jump', async () => {
        const onTokensUpdate = vi.fn();
        const onPageChange = vi.fn();

        // Create a delayed mock to observe intermediate state
        mockInvoke.mockImplementation(
            () =>
                new Promise((resolve) => {
                    setTimeout(() => {
                        resolve({
                            objects: [],
                            commonPrefixes: [],
                            nextContinuationToken: 'token-2',
                            isTruncated: false,
                        } as ListObjectsResponse);
                    }, 10);
                }),
        );

        const options = createOptions({
            onTokensUpdate,
            onPageChange,
        });

        const { result } = renderHook(() => usePageJump(options));

        // Start the jump
        act(() => {
            result.current.jumpToPage(2);
        });

        // Should be jumping
        expect(result.current.state.isJumping).toBe(true);
        expect(result.current.canJump).toBe(false);

        // Wait for completion
        await waitFor(() => {
            expect(result.current.state.isJumping).toBe(false);
        });

        expect(result.current.canJump).toBe(true);
    });

    it('should handle errors gracefully', async () => {
        const error = new Error('Network error');
        mockInvoke.mockRejectedValueOnce(error);

        const options = createOptions();

        const { result } = renderHook(() => usePageJump(options));

        await act(async () => {
            await result.current.jumpToPage(5);
        });

        expect(result.current.state.error).toBe('Network error');
        expect(result.current.state.isJumping).toBe(false);
    });

    it('should set error when target page does not exist', async () => {
        mockInvoke.mockResolvedValueOnce({
            objects: [],
            commonPrefixes: [],
            nextContinuationToken: undefined,
            isTruncated: false,
        } as ListObjectsResponse);

        const onPageChange = vi.fn();
        const options = createOptions({ onPageChange });

        const { result } = renderHook(() => usePageJump(options));

        await act(async () => {
            await result.current.jumpToPage(5);
        });

        expect(result.current.state.error).toBe('Page 5 does not exist');
        expect(onPageChange).not.toHaveBeenCalled();
    });

    it('should cancel jump when cancelJump is called', async () => {
        // Create a promise that we control
        let resolvePromise: (value: ListObjectsResponse) => void;
        const mockPromise = new Promise<ListObjectsResponse>((resolve) => {
            resolvePromise = resolve;
        });

        mockInvoke.mockReturnValue(mockPromise);

        const onPageChange = vi.fn();
        const options = createOptions({ onPageChange });

        const { result } = renderHook(() => usePageJump(options));

        // Start the jump (but don't await it)
        let jumpPromise: Promise<void>;
        act(() => {
            jumpPromise = result.current.jumpToPage(5);
        });

        // Should be jumping
        expect(result.current.state.isJumping).toBe(true);

        // Cancel it immediately
        act(() => {
            result.current.cancelJump();
        });

        // Resolve the mock to let the promise complete
        resolvePromise!({
            objects: [],
            commonPrefixes: [],
            nextContinuationToken: 'token-2',
            isTruncated: true,
        } as ListObjectsResponse);

        // Wait for the jump to complete
        await act(async () => {
            await jumpPromise;
        });

        // Should not be jumping anymore and no error
        expect(result.current.state.isJumping).toBe(false);
        expect(result.current.state.error).toBeNull();
        expect(onPageChange).not.toHaveBeenCalled();
    });

    it('should not allow concurrent jumps', async () => {
        mockInvoke.mockImplementation(
            () =>
                new Promise((resolve) => {
                    setTimeout(() => {
                        resolve({
                            objects: [],
                            commonPrefixes: [],
                            nextContinuationToken: 'token-2',
                            isTruncated: true,
                        } as ListObjectsResponse);
                    }, 50);
                }),
        );

        const options = createOptions();
        const { result } = renderHook(() => usePageJump(options));

        // Start first jump
        act(() => {
            result.current.jumpToPage(5);
        });

        // Try to start second jump (should be ignored)
        act(() => {
            result.current.jumpToPage(10);
        });

        // Only one invoke call should be made
        expect(mockInvoke).toHaveBeenCalledTimes(1);
    });

    it('should pass prefix and delimiter to API', async () => {
        mockInvoke.mockResolvedValueOnce({
            objects: [],
            commonPrefixes: [],
            nextContinuationToken: 'token-2',
            isTruncated: false,
        } as ListObjectsResponse);

        const options = createOptions({
            prefix: 'folder/',
            delimiter: '/',
        });

        const { result } = renderHook(() => usePageJump(options));

        await act(async () => {
            await result.current.jumpToPage(2);
        });

        expect(mockInvoke).toHaveBeenCalledWith('list_objects', {
            input: expect.objectContaining({
                prefix: 'folder/',
                delimiter: '/',
            }),
        });
    });
});
