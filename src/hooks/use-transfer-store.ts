/**
 * useTransferStore Hook
 *
 * Global store for managing transfer (upload/download) state.
 * This hook maintains transfer state regardless of whether the Transfer Manager sheet is open,
 * ensuring that uploads and downloads are always tracked and visible when the sheet opens.
 */

import { useState, useEffect, useCallback, useRef } from 'react';

import type { TransferItem } from '@/types/transfer-manager';
import {
    uploadProgressToTransferItem,
    bulkUploadProgressToTransferItem,
    folderUploadProgressToTransferItem,
    downloadProgressToTransferItem,
    bulkDownloadProgressToTransferItem,
    queueItemToTransferItem,
    uploadQueueItemToTransferItem,
} from '@/types/transfer-manager';

import { onUploadProgress, onBulkUploadProgress, onFolderUploadProgress } from '@/types/upload';
import { onDownloadProgress, onBulkDownloadProgress } from '@/types/download';
import { onDownloadQueueUpdate, getDownloadQueueState } from '@/types/download-queue';
import { onUploadQueueUpdate, getUploadQueueState } from '@/types/upload-queue';

/**
 * Singleton store for transfer state
 * This ensures all components share the same state
 */
class TransferStoreManager {
    private static instance: TransferStoreManager | null = null;
    private transfers: Map<string, TransferItem> = new Map();
    private listeners: Set<(transfers: Map<string, TransferItem>) => void> = new Set();
    private unlisteners: Array<() => void> = [];
    private isInitialized = false;
    private initPromise: Promise<void> | null = null;

    private constructor() {}

    static getInstance(): TransferStoreManager {
        if (!TransferStoreManager.instance) {
            TransferStoreManager.instance = new TransferStoreManager();
        }
        return TransferStoreManager.instance;
    }

    /**
     * Initialize the store and set up event listeners
     * This should be called once when the app starts
     */
    async initialize(): Promise<void> {
        if (this.isInitialized) {
            return;
        }

        // Prevent multiple concurrent initializations
        if (this.initPromise) {
            return this.initPromise;
        }

        this.initPromise = this.doInitialize();
        await this.initPromise;
        this.initPromise = null;
    }

    private async doInitialize(): Promise<void> {
        try {
            // Load initial queue states
            const [downloadQueueState, uploadQueueState] = await Promise.all([getDownloadQueueState(), getUploadQueueState()]);

            // Populate initial state from queues
            downloadQueueState.items.forEach((item) => {
                this.transfers.set(item.id, queueItemToTransferItem(item));
            });

            uploadQueueState.items.forEach((item) => {
                this.transfers.set(item.id, uploadQueueItemToTransferItem(item));
            });

            // Subscribe to all transfer events
            const unlistenUpload = await onUploadProgress((progress) => {
                this.updateTransfer(progress.uploadId, uploadProgressToTransferItem(progress));
            });
            this.unlisteners.push(unlistenUpload);

            const unlistenBulkUpload = await onBulkUploadProgress((progress) => {
                this.updateTransfer(progress.bulkUploadId, bulkUploadProgressToTransferItem(progress));
            });
            this.unlisteners.push(unlistenBulkUpload);

            const unlistenFolderUpload = await onFolderUploadProgress((progress) => {
                this.updateTransfer(progress.folderUploadId, folderUploadProgressToTransferItem(progress));
            });
            this.unlisteners.push(unlistenFolderUpload);

            const unlistenDownload = await onDownloadProgress((progress) => {
                this.updateTransfer(progress.downloadId, downloadProgressToTransferItem(progress));
            });
            this.unlisteners.push(unlistenDownload);

            const unlistenBulkDownload = await onBulkDownloadProgress((progress) => {
                this.updateTransfer(progress.bulkDownloadId, bulkDownloadProgressToTransferItem(progress));
            });
            this.unlisteners.push(unlistenBulkDownload);

            const unlistenDownloadQueue = await onDownloadQueueUpdate((state) => {
                state.items.forEach((item) => {
                    this.updateTransfer(item.id, queueItemToTransferItem(item));
                });
            });
            this.unlisteners.push(unlistenDownloadQueue);

            const unlistenUploadQueue = await onUploadQueueUpdate((state) => {
                state.items.forEach((item) => {
                    this.updateTransfer(item.id, uploadQueueItemToTransferItem(item));
                });
            });
            this.unlisteners.push(unlistenUploadQueue);

            this.isInitialized = true;
            this.notifyListeners();
        } catch (error) {
            console.error('Failed to initialize transfer store:', error);
        }
    }

    /**
     * Update a transfer item and notify listeners
     */
    private updateTransfer(id: string, item: TransferItem): void {
        this.transfers.set(id, item);
        this.notifyListeners();
    }

    /**
     * Notify all listeners of state changes
     */
    private notifyListeners(): void {
        this.listeners.forEach((listener) => {
            listener(new Map(this.transfers));
        });
    }

    /**
     * Subscribe to transfer state changes
     */
    subscribe(listener: (transfers: Map<string, TransferItem>) => void): () => void {
        this.listeners.add(listener);
        // Immediately call with current state
        listener(new Map(this.transfers));
        return () => {
            this.listeners.delete(listener);
        };
    }

    /**
     * Get current transfers
     */
    getTransfers(): Map<string, TransferItem> {
        return new Map(this.transfers);
    }

    /**
     * Clear completed transfers (for non-queue items)
     */
    clearCompletedNonQueue(): void {
        const newTransfers = new Map(this.transfers);
        newTransfers.forEach((item, key) => {
            if (item.status === 'completed' && item.operationType !== 'queue') {
                newTransfers.delete(key);
            }
        });
        this.transfers = newTransfers;
        this.notifyListeners();
    }

    /**
     * Clear failed transfers (for non-queue items)
     */
    clearFailedNonQueue(): void {
        const newTransfers = new Map(this.transfers);
        newTransfers.forEach((item, key) => {
            if ((item.status === 'failed' || item.status === 'cancelled') && item.operationType !== 'queue') {
                newTransfers.delete(key);
            }
        });
        this.transfers = newTransfers;
        this.notifyListeners();
    }

    /**
     * Check if initialized
     */
    getIsInitialized(): boolean {
        return this.isInitialized;
    }

    /**
     * Cleanup - call when the app is unmounting
     */
    cleanup(): void {
        this.unlisteners.forEach((unlisten) => unlisten());
        this.unlisteners = [];
        this.listeners.clear();
        this.transfers.clear();
        this.isInitialized = false;
    }
}

/**
 * React hook for accessing the global transfer store
 *
 * This hook:
 * - Initializes the global transfer store on first use
 * - Subscribes to transfer state changes
 * - Provides the current transfer state
 *
 * @returns Transfer store state and actions
 */
export function useTransferStore() {
    const [transfers, setTransfers] = useState<Map<string, TransferItem>>(new Map());
    const [isInitialized, setIsInitialized] = useState(false);
    const storeRef = useRef<TransferStoreManager | null>(null);

    useEffect(() => {
        const store = TransferStoreManager.getInstance();
        storeRef.current = store;

        // Initialize the store
        store.initialize().then(() => {
            setIsInitialized(store.getIsInitialized());
        });

        // Subscribe to changes
        const unsubscribe = store.subscribe((newTransfers) => {
            setTransfers(newTransfers);
        });

        return () => {
            unsubscribe();
        };
    }, []);

    const clearCompletedNonQueue = useCallback(() => {
        storeRef.current?.clearCompletedNonQueue();
    }, []);

    const clearFailedNonQueue = useCallback(() => {
        storeRef.current?.clearFailedNonQueue();
    }, []);

    return {
        transfers,
        isInitialized,
        clearCompletedNonQueue,
        clearFailedNonQueue,
    };
}

/**
 * Initialize the transfer store globally
 * Call this once when the app starts to ensure events are captured
 * even before the Transfer Manager is opened
 */
export async function initializeTransferStore(): Promise<void> {
    const store = TransferStoreManager.getInstance();
    await store.initialize();
}

export default useTransferStore;
