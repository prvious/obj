/**
 * Download Queue Types Unit Tests
 *
 * Tests for the download queue management type definitions and helper functions.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { mockIPC } from '@tauri-apps/api/mocks';

import {
    formatFileSize,
    formatDuration,
    getStatusText,
    getStatusColor,
    getPriorityText,
    type DownloadQueueItem,
    type QueueStateUpdate,
    type DownloadStatus,
    type DownloadPriority,
    type QueueSettings,
} from '../download-queue';

describe('Download Queue Helper Functions', () => {
    describe('formatFileSize', () => {
        it('should format 0 bytes correctly', () => {
            expect(formatFileSize(0)).toBe('0 B');
        });

        it('should format bytes correctly', () => {
            expect(formatFileSize(500)).toBe('500 B');
        });

        it('should format kilobytes correctly', () => {
            expect(formatFileSize(1024)).toBe('1 KB');
            expect(formatFileSize(1536)).toBe('1.5 KB');
        });

        it('should format megabytes correctly', () => {
            expect(formatFileSize(1048576)).toBe('1 MB');
            expect(formatFileSize(1572864)).toBe('1.5 MB');
        });

        it('should format gigabytes correctly', () => {
            expect(formatFileSize(1073741824)).toBe('1 GB');
            expect(formatFileSize(1610612736)).toBe('1.5 GB');
        });

        it('should format terabytes correctly', () => {
            expect(formatFileSize(1099511627776)).toBe('1 TB');
        });
    });

    describe('formatDuration', () => {
        it('should format seconds only', () => {
            expect(formatDuration(30000)).toBe('30s');
            expect(formatDuration(59000)).toBe('59s');
        });

        it('should format minutes correctly', () => {
            expect(formatDuration(60000)).toBe('1m');
            expect(formatDuration(90000)).toBe('1m 30s');
            expect(formatDuration(120000)).toBe('2m');
        });

        it('should format hours correctly', () => {
            expect(formatDuration(3600000)).toBe('1h');
            expect(formatDuration(3660000)).toBe('1h 1m');
            expect(formatDuration(7200000)).toBe('2h');
        });
    });

    describe('getStatusText', () => {
        it('should return correct text for each status', () => {
            expect(getStatusText('queued')).toBe('Queued');
            expect(getStatusText('downloading')).toBe('Downloading');
            expect(getStatusText('paused')).toBe('Paused');
            expect(getStatusText('completed')).toBe('Completed');
            expect(getStatusText('cancelled')).toBe('Cancelled');
            expect(getStatusText('failed')).toBe('Failed');
            expect(getStatusText('retrying')).toBe('Retrying');
        });
    });

    describe('getStatusColor', () => {
        it('should return correct colors for each status', () => {
            expect(getStatusColor('queued')).toBe('text-muted-foreground');
            expect(getStatusColor('downloading')).toBe('text-blue-500');
            expect(getStatusColor('paused')).toBe('text-yellow-500');
            expect(getStatusColor('completed')).toBe('text-green-500');
            expect(getStatusColor('cancelled')).toBe('text-gray-500');
            expect(getStatusColor('failed')).toBe('text-red-500');
            expect(getStatusColor('retrying')).toBe('text-orange-500');
        });
    });

    describe('getPriorityText', () => {
        it('should return correct text for each priority', () => {
            expect(getPriorityText('low')).toBe('Low');
            expect(getPriorityText('normal')).toBe('Normal');
            expect(getPriorityText('high')).toBe('High');
        });
    });
});

describe('Download Queue Types', () => {
    describe('DownloadQueueItem interface', () => {
        it('should accept valid download queue items', () => {
            const item: DownloadQueueItem = {
                id: 'test-id',
                connectionId: 'conn-1',
                bucketName: 'test-bucket',
                objectKey: 'folder/file.txt',
                fileName: 'file.txt',
                downloadPath: '/downloads',
                savePath: '/downloads/file.txt',
                status: 'queued',
                priority: 'normal',
                totalBytes: 1024,
                downloadedBytes: 0,
                percentage: 0,
                speed: '0 B/s',
                eta: 'Waiting...',
                retryCount: 0,
                maxRetries: 3,
                addedAt: Date.now(),
                bytesBeforePause: 0,
            };

            expect(item.id).toBe('test-id');
            expect(item.status).toBe('queued');
            expect(item.priority).toBe('normal');
        });

        it('should accept optional fields', () => {
            const item: DownloadQueueItem = {
                id: 'test-id',
                connectionId: 'conn-1',
                bucketName: 'test-bucket',
                objectKey: 'folder/file.txt',
                fileName: 'file.txt',
                downloadPath: '/downloads',
                savePath: '/downloads/file.txt',
                status: 'failed',
                priority: 'high',
                totalBytes: 1024,
                downloadedBytes: 512,
                percentage: 50,
                speed: '1 MB/s',
                eta: '1s',
                retryCount: 2,
                maxRetries: 3,
                errorMessage: 'Network error',
                addedAt: Date.now(),
                startedAt: Date.now(),
                completedAt: undefined,
                bytesBeforePause: 0,
            };

            expect(item.errorMessage).toBe('Network error');
            expect(item.startedAt).toBeDefined();
            expect(item.completedAt).toBeUndefined();
        });
    });

    describe('QueueSettings interface', () => {
        it('should accept valid queue settings', () => {
            const settings: QueueSettings = {
                maxConcurrent: 3,
                maxRetries: 3,
                retryDelayMs: 2000,
                autoStart: true,
            };

            expect(settings.maxConcurrent).toBe(3);
            expect(settings.autoStart).toBe(true);
        });
    });

    describe('QueueStateUpdate interface', () => {
        it('should accept valid queue state updates', () => {
            const state: QueueStateUpdate = {
                items: [],
                settings: {
                    maxConcurrent: 3,
                    maxRetries: 3,
                    retryDelayMs: 2000,
                    autoStart: true,
                },
                activeCount: 0,
                queuedCount: 0,
                completedCount: 0,
                failedCount: 0,
                totalBytes: 0,
                totalDownloadedBytes: 0,
                overallPercentage: 0,
            };

            expect(state.items).toHaveLength(0);
            expect(state.settings.maxConcurrent).toBe(3);
        });
    });

    describe('DownloadStatus type', () => {
        it('should accept all valid statuses', () => {
            const statuses: DownloadStatus[] = ['queued', 'downloading', 'paused', 'completed', 'cancelled', 'failed', 'retrying'];

            expect(statuses).toHaveLength(7);
        });
    });

    describe('DownloadPriority type', () => {
        it('should accept all valid priorities', () => {
            const priorities: DownloadPriority[] = ['low', 'normal', 'high'];

            expect(priorities).toHaveLength(3);
        });
    });
});

describe('Download Queue API Functions (mocked)', () => {
    beforeEach(() => {
        // Mock the IPC calls
        mockIPC((cmd, _args) => {
            if (cmd === 'get_download_queue_state') {
                return {
                    items: [],
                    settings: {
                        maxConcurrent: 3,
                        maxRetries: 3,
                        retryDelayMs: 2000,
                        autoStart: true,
                    },
                    activeCount: 0,
                    queuedCount: 0,
                    completedCount: 0,
                    failedCount: 0,
                    totalBytes: 0,
                    totalDownloadedBytes: 0,
                    overallPercentage: 0,
                };
            }
            if (cmd === 'add_to_download_queue') {
                return {
                    downloadIds: ['test-id-1', 'test-id-2'],
                    addedCount: 2,
                };
            }
            if (cmd === 'get_download_queue_settings') {
                return {
                    maxConcurrent: 3,
                    maxRetries: 3,
                    retryDelayMs: 2000,
                    autoStart: true,
                };
            }
            // Default for other commands
            return undefined;
        });
    });

    it('should mock getDownloadQueueState correctly', async () => {
        // Dynamic import to ensure mocks are applied
        const { getDownloadQueueState } = await import('../download-queue');
        const state = await getDownloadQueueState();

        expect(state).toBeDefined();
        expect(state.items).toHaveLength(0);
        expect(state.settings.maxConcurrent).toBe(3);
    });

    it('should mock addToDownloadQueue correctly', async () => {
        const { addToDownloadQueue } = await import('../download-queue');
        const response = await addToDownloadQueue({
            connectionId: 'test-conn',
            bucketName: 'test-bucket',
            objectKeys: ['file1.txt', 'file2.txt'],
        });

        expect(response).toBeDefined();
        expect(response.addedCount).toBe(2);
        expect(response.downloadIds).toHaveLength(2);
    });

    it('should mock getDownloadQueueSettings correctly', async () => {
        const { getDownloadQueueSettings } = await import('../download-queue');
        const settings = await getDownloadQueueSettings();

        expect(settings).toBeDefined();
        expect(settings.maxConcurrent).toBe(3);
        expect(settings.autoStart).toBe(true);
    });
});
