/**
 * Folder Upload Types Unit Tests
 *
 * Tests for the folder upload type definitions and API functions.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { mockIPC } from '@tauri-apps/api/mocks';

import {
    formatFileSize,
    type FolderUploadMode,
    type UploadConflictStrategy,
    type ScanFolderForUploadInput,
    type ScanFolderForUploadResponse,
    type UploadFolderInput,
    type UploadFolderResponse,
    type FolderUploadProgress,
    type CancelFolderUploadInput,
    type CancelFolderUploadResponse,
} from '../upload';

describe('Folder Upload Types', () => {
    describe('FolderUploadMode type', () => {
        it('should accept hierarchical mode', () => {
            const mode: FolderUploadMode = 'hierarchical';
            expect(mode).toBe('hierarchical');
        });

        it('should accept flat mode', () => {
            const mode: FolderUploadMode = 'flat';
            expect(mode).toBe('flat');
        });
    });

    describe('UploadConflictStrategy type', () => {
        it('should accept all valid strategies', () => {
            const strategies: UploadConflictStrategy[] = ['rename', 'overwrite', 'skip'];
            expect(strategies).toHaveLength(3);
        });
    });

    describe('ScanFolderForUploadInput interface', () => {
        it('should accept input with folder path only', () => {
            const input: ScanFolderForUploadInput = {
                folderPath: '/path/to/folder',
            };

            expect(input.folderPath).toBe('/path/to/folder');
            expect(input.destinationPrefix).toBeUndefined();
        });

        it('should accept input with destination prefix', () => {
            const input: ScanFolderForUploadInput = {
                folderPath: '/path/to/folder',
                destinationPrefix: 'uploads/',
            };

            expect(input.folderPath).toBe('/path/to/folder');
            expect(input.destinationPrefix).toBe('uploads/');
        });
    });

    describe('ScanFolderForUploadResponse interface', () => {
        it('should accept valid scan response', () => {
            const response: ScanFolderForUploadResponse = {
                totalFiles: 10,
                totalBytes: 1048576,
                formattedSize: '1 MB',
                filePaths: ['file1.txt', 'subdir/file2.txt'],
                hasEmptyDirectories: true,
                emptyDirectoryCount: 2,
            };

            expect(response.totalFiles).toBe(10);
            expect(response.totalBytes).toBe(1048576);
            expect(response.formattedSize).toBe('1 MB');
            expect(response.filePaths).toHaveLength(2);
            expect(response.hasEmptyDirectories).toBe(true);
            expect(response.emptyDirectoryCount).toBe(2);
        });

        it('should accept scan response with no empty directories', () => {
            const response: ScanFolderForUploadResponse = {
                totalFiles: 5,
                totalBytes: 5000,
                formattedSize: '5 KB',
                filePaths: ['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt'],
                hasEmptyDirectories: false,
                emptyDirectoryCount: 0,
            };

            expect(response.hasEmptyDirectories).toBe(false);
            expect(response.emptyDirectoryCount).toBe(0);
        });
    });

    describe('UploadFolderInput interface', () => {
        it('should accept minimal input', () => {
            const input: UploadFolderInput = {
                bucketName: 'my-bucket',
                connectionId: 'conn-123',
                folderPath: '/local/folder',
            };

            expect(input.bucketName).toBe('my-bucket');
            expect(input.connectionId).toBe('conn-123');
            expect(input.folderPath).toBe('/local/folder');
        });

        it('should accept full input with all options', () => {
            const input: UploadFolderInput = {
                bucketName: 'my-bucket',
                connectionId: 'conn-123',
                folderPath: '/local/folder',
                destinationPrefix: 'destination/',
                uploadMode: 'hierarchical',
                conflictStrategy: 'rename',
                includeEmptyDirectories: true,
            };

            expect(input.destinationPrefix).toBe('destination/');
            expect(input.uploadMode).toBe('hierarchical');
            expect(input.conflictStrategy).toBe('rename');
            expect(input.includeEmptyDirectories).toBe(true);
        });
    });

    describe('UploadFolderResponse interface', () => {
        it('should accept valid upload response', () => {
            const response: UploadFolderResponse = {
                folderUploadId: 'uuid-123',
                totalFiles: 15,
                totalBytes: 2097152,
            };

            expect(response.folderUploadId).toBe('uuid-123');
            expect(response.totalFiles).toBe(15);
            expect(response.totalBytes).toBe(2097152);
        });
    });

    describe('FolderUploadProgress interface', () => {
        it('should accept uploading progress', () => {
            const progress: FolderUploadProgress = {
                folderUploadId: 'uuid-123',
                currentIndex: 5,
                totalFiles: 10,
                currentObjectKey: 'folder/file5.txt',
                currentFileName: 'file5.txt',
                currentUploadedBytes: 512,
                currentTotalBytes: 1024,
                currentPercentage: 50,
                totalUploadedBytes: 4096,
                totalBytes: 10240,
                overallPercentage: 40,
                speed: '1 MB/s',
                eta: '5s',
                status: 'uploading',
                failedFiles: [],
                skippedFiles: [],
            };

            expect(progress.status).toBe('uploading');
            expect(progress.currentIndex).toBe(5);
            expect(progress.overallPercentage).toBe(40);
        });

        it('should accept completed progress', () => {
            const progress: FolderUploadProgress = {
                folderUploadId: 'uuid-123',
                currentIndex: 10,
                totalFiles: 10,
                currentObjectKey: '',
                currentFileName: '',
                currentUploadedBytes: 0,
                currentTotalBytes: 0,
                currentPercentage: 100,
                totalUploadedBytes: 10240,
                totalBytes: 10240,
                overallPercentage: 100,
                speed: '0 B/s',
                eta: 'Complete',
                status: 'completed',
                failedFiles: [],
                skippedFiles: [],
            };

            expect(progress.status).toBe('completed');
            expect(progress.overallPercentage).toBe(100);
        });

        it('should accept completed with errors progress', () => {
            const progress: FolderUploadProgress = {
                folderUploadId: 'uuid-123',
                currentIndex: 10,
                totalFiles: 10,
                currentObjectKey: '',
                currentFileName: '',
                currentUploadedBytes: 0,
                currentTotalBytes: 0,
                currentPercentage: 100,
                totalUploadedBytes: 8192,
                totalBytes: 10240,
                overallPercentage: 100,
                speed: '0 B/s',
                eta: 'Complete',
                status: 'completed_with_errors',
                failedFiles: ['file1.txt', 'file2.txt'],
                skippedFiles: ['file3.txt'],
            };

            expect(progress.status).toBe('completed_with_errors');
            expect(progress.failedFiles).toHaveLength(2);
            expect(progress.skippedFiles).toHaveLength(1);
        });

        it('should accept error progress', () => {
            const progress: FolderUploadProgress = {
                folderUploadId: 'uuid-123',
                currentIndex: 3,
                totalFiles: 10,
                currentObjectKey: 'folder/file3.txt',
                currentFileName: 'file3.txt',
                currentUploadedBytes: 0,
                currentTotalBytes: 1024,
                currentPercentage: 0,
                totalUploadedBytes: 2048,
                totalBytes: 10240,
                overallPercentage: 20,
                speed: '0 B/s',
                eta: '-',
                status: 'error',
                errorMessage: 'Network connection lost',
                failedFiles: [],
                skippedFiles: [],
            };

            expect(progress.status).toBe('error');
            expect(progress.errorMessage).toBe('Network connection lost');
        });

        it('should accept cancelled progress', () => {
            const progress: FolderUploadProgress = {
                folderUploadId: 'uuid-123',
                currentIndex: 5,
                totalFiles: 10,
                currentObjectKey: 'folder/file5.txt',
                currentFileName: 'file5.txt',
                currentUploadedBytes: 256,
                currentTotalBytes: 1024,
                currentPercentage: 25,
                totalUploadedBytes: 4096,
                totalBytes: 10240,
                overallPercentage: 40,
                speed: '0 B/s',
                eta: '-',
                status: 'cancelled',
                errorMessage: 'Upload cancelled by user',
                failedFiles: [],
                skippedFiles: [],
            };

            expect(progress.status).toBe('cancelled');
        });
    });

    describe('CancelFolderUploadInput interface', () => {
        it('should accept valid cancel input', () => {
            const input: CancelFolderUploadInput = {
                folderUploadId: 'uuid-123',
            };

            expect(input.folderUploadId).toBe('uuid-123');
        });
    });

    describe('CancelFolderUploadResponse interface', () => {
        it('should accept successful cancellation response', () => {
            const response: CancelFolderUploadResponse = {
                folderUploadId: 'uuid-123',
                success: true,
            };

            expect(response.folderUploadId).toBe('uuid-123');
            expect(response.success).toBe(true);
        });

        it('should accept failed cancellation response', () => {
            const response: CancelFolderUploadResponse = {
                folderUploadId: 'uuid-456',
                success: false,
            };

            expect(response.folderUploadId).toBe('uuid-456');
            expect(response.success).toBe(false);
        });
    });
});

describe('formatFileSize helper', () => {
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
    });

    it('should format terabytes correctly', () => {
        expect(formatFileSize(1099511627776)).toBe('1 TB');
    });
});

describe('Folder Upload API Functions (mocked)', () => {
    beforeEach(() => {
        // Mock the IPC calls
        mockIPC((cmd, _args) => {
            if (cmd === 'scan_folder_for_upload') {
                return {
                    totalFiles: 5,
                    totalBytes: 5000,
                    formattedSize: '5 KB',
                    filePaths: ['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt'],
                    hasEmptyDirectories: false,
                    emptyDirectoryCount: 0,
                };
            }
            if (cmd === 'upload_folder') {
                return {
                    folderUploadId: 'test-folder-upload-id',
                    totalFiles: 5,
                    totalBytes: 5000,
                };
            }
            if (cmd === 'cancel_folder_upload') {
                return {
                    folderUploadId: 'test-folder-upload-id',
                    success: true,
                };
            }
            if (cmd === 'get_active_folder_uploads') {
                return ['upload-1', 'upload-2'];
            }
            return undefined;
        });
    });

    it('should mock scanFolderForUpload correctly', async () => {
        const { scanFolderForUpload } = await import('../upload');
        const response = await scanFolderForUpload({
            folderPath: '/test/folder',
        });

        expect(response).toBeDefined();
        expect(response.totalFiles).toBe(5);
        expect(response.formattedSize).toBe('5 KB');
    });

    it('should mock uploadFolder correctly', async () => {
        const { uploadFolder } = await import('../upload');
        const response = await uploadFolder({
            bucketName: 'test-bucket',
            connectionId: 'test-conn',
            folderPath: '/test/folder',
        });

        expect(response).toBeDefined();
        expect(response.folderUploadId).toBe('test-folder-upload-id');
        expect(response.totalFiles).toBe(5);
    });

    it('should mock cancelFolderUpload correctly', async () => {
        const { cancelFolderUpload } = await import('../upload');
        const response = await cancelFolderUpload('test-folder-upload-id');

        expect(response).toBeDefined();
        expect(response.success).toBe(true);
    });

    it('should mock getActiveFolderUploads correctly', async () => {
        const { getActiveFolderUploads } = await import('../upload');
        const uploads = await getActiveFolderUploads();

        expect(uploads).toBeDefined();
        expect(uploads).toHaveLength(2);
        expect(uploads).toContain('upload-1');
    });
});
