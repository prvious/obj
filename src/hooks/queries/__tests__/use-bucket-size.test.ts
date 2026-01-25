/**
 * Bucket Size Hook Unit Tests
 *
 * Tests for the useBucketSize and useTotalObjectCount hooks.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { mockIPC } from '@tauri-apps/api/mocks';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { useBucketSize, useTotalObjectCount, bucketSizeKeys } from '../use-bucket-size';

// Create a wrapper with QueryClient
const createWrapper = () => {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: {
                retry: false,
            },
        },
    });
    return ({ children }: { children: ReactNode }) => {
        const { createElement } = require('react');
        return createElement(QueryClientProvider, { client: queryClient }, children);
    };
};

describe('Bucket Size Hooks', () => {
    beforeEach(() => {
        vi.clearAllMocks();

        // Mock the get_bucket_size Tauri command
        mockIPC((cmd, args) => {
            if (cmd === 'get_bucket_size') {
                const input = (args as { input: { bucketName: string; prefix?: string } }).input;

                // Simulate different results based on prefix
                if (input.prefix === 'folder/') {
                    return Promise.resolve({
                        bucketName: input.bucketName,
                        totalSize: 512,
                        objectCount: 1,
                        formattedSize: '512 B',
                    });
                }

                return Promise.resolve({
                    bucketName: input.bucketName,
                    totalSize: 3584,
                    objectCount: 3,
                    formattedSize: '3.5 KB',
                });
            }
            return Promise.reject(new Error(`Unknown command: ${cmd}`));
        });
    });

    describe('bucketSizeKeys', () => {
        it('should generate correct query keys', () => {
            expect(bucketSizeKeys.all).toEqual(['bucketSize']);
            expect(bucketSizeKeys.sizes()).toEqual(['bucketSize', 'size']);
            expect(bucketSizeKeys.size('conn-1', 'my-bucket')).toEqual(['bucketSize', 'size', 'conn-1', 'my-bucket', '']);
            expect(bucketSizeKeys.size('conn-1', 'my-bucket', 'folder/')).toEqual(['bucketSize', 'size', 'conn-1', 'my-bucket', 'folder/']);
        });
    });

    describe('useBucketSize', () => {
        it('should fetch bucket size and object count', async () => {
            const { result } = renderHook(() => useBucketSize('test-connection', 'test-bucket'), {
                wrapper: createWrapper(),
            });

            // Initially loading
            expect(result.current.isLoading).toBe(true);

            // Wait for data to load
            await waitFor(() => {
                expect(result.current.isSuccess).toBe(true);
            });

            // Check returned data includes object count
            expect(result.current.data).toEqual({
                bucketName: 'test-bucket',
                totalSize: 3584,
                objectCount: 3,
                formattedSize: '3.5 KB',
            });
        });

        it('should not fetch when connectionId is undefined', () => {
            const { result } = renderHook(() => useBucketSize(undefined, 'test-bucket'), {
                wrapper: createWrapper(),
            });

            expect(result.current.isLoading).toBe(false);
            expect(result.current.fetchStatus).toBe('idle');
        });

        it('should not fetch when bucketName is undefined', () => {
            const { result } = renderHook(() => useBucketSize('test-connection', undefined), {
                wrapper: createWrapper(),
            });

            expect(result.current.isLoading).toBe(false);
            expect(result.current.fetchStatus).toBe('idle');
        });

        it('should not fetch when enabled is false', () => {
            const { result } = renderHook(() => useBucketSize('test-connection', 'test-bucket', { enabled: false }), {
                wrapper: createWrapper(),
            });

            expect(result.current.isLoading).toBe(false);
            expect(result.current.fetchStatus).toBe('idle');
        });

        it('should fetch with prefix filter', async () => {
            const { result } = renderHook(() => useBucketSize('test-connection', 'test-bucket', { prefix: 'folder/' }), {
                wrapper: createWrapper(),
            });

            await waitFor(() => {
                expect(result.current.isSuccess).toBe(true);
            });

            // Should return filtered results
            expect(result.current.data?.objectCount).toBe(1);
            expect(result.current.data?.totalSize).toBe(512);
        });
    });

    describe('useTotalObjectCount', () => {
        it('should return objectCount from the query result', async () => {
            const { result } = renderHook(() => useTotalObjectCount('test-connection', 'test-bucket'), {
                wrapper: createWrapper(),
            });

            await waitFor(() => {
                expect(result.current.isSuccess).toBe(true);
            });

            // Should have objectCount as a direct property
            expect(result.current.objectCount).toBe(3);
        });

        it('should return undefined objectCount while loading', () => {
            const { result } = renderHook(() => useTotalObjectCount('test-connection', 'test-bucket'), {
                wrapper: createWrapper(),
            });

            // During loading, objectCount should be undefined
            expect(result.current.objectCount).toBeUndefined();
        });

        it('should filter by prefix', async () => {
            const { result } = renderHook(() => useTotalObjectCount('test-connection', 'test-bucket', { prefix: 'folder/' }), {
                wrapper: createWrapper(),
            });

            await waitFor(() => {
                expect(result.current.isSuccess).toBe(true);
            });

            expect(result.current.objectCount).toBe(1);
        });
    });
});
