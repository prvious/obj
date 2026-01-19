/**
 * Centralized File Preview Dialog
 *
 * This component detects file type by extension and MIME type, then routes
 * to the appropriate preview component (image, text, PDF, document, or unsupported).
 *
 * Usage:
 * ```tsx
 * <FilePreviewDialog
 *     isOpen={isOpen}
 *     onClose={handleClose}
 *     bucketName="my-bucket"
 *     connectionId="conn-123"
 *     objectKey="path/to/file.pdf"
 *     displayName="file.pdf"
 *     onDownload={handleDownload}
 * />
 * ```
 */

import { useState, useEffect, useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';

import { ImagePreviewDialog } from '@/components/image-preview-dialog';
import { TextPreviewDialog } from '@/components/text-preview-dialog';
import { PdfPreviewDialog } from '@/components/pdf-preview-dialog';
import { DocumentPreviewDialog } from '@/components/document-preview-dialog';
import { UnsupportedPreviewDialog } from '@/components/unsupported-preview-dialog';
import { MediaPreviewDialog } from '@/components/media-preview-dialog';
import { detectPreviewType, type PreviewType } from '@/lib/file-types';
import type { GetObjectMetadataInput, GetObjectMetadataResponse } from '@/types/object';

export interface FilePreviewDialogProps {
    /** Whether the dialog is open */
    isOpen: boolean;
    /** Callback when the dialog is closed */
    onClose: () => void;
    /** Bucket name containing the object */
    bucketName: string;
    /** Connection ID to use */
    connectionId: string;
    /** Object key to preview */
    objectKey: string;
    /** Display name for the object */
    displayName: string;
    /** Callback to download the file */
    onDownload?: (key: string) => void;
    /** Optional content type hint (from metadata if already fetched) */
    contentTypeHint?: string;
}

/**
 * FilePreviewDialog - A centralized preview system that routes to appropriate preview components
 *
 * Detection Flow:
 * 1. First, determine preview type from file extension
 * 2. If no match, optionally fetch metadata to get MIME type
 * 3. Route to appropriate preview component based on detected type
 */
export function FilePreviewDialog({ isOpen, onClose, bucketName, connectionId, objectKey, displayName, onDownload, contentTypeHint }: FilePreviewDialogProps) {
    // Detect preview type - start with extension-based detection
    const [previewType, setPreviewType] = useState<PreviewType>(() => detectPreviewType(displayName, contentTypeHint));
    const [_isDetecting, setIsDetecting] = useState(false);

    // Detect file type when dialog opens or file changes
    useEffect(() => {
        if (!isOpen || !objectKey) return;

        // Start with extension-based detection
        const extensionType = detectPreviewType(displayName, contentTypeHint);

        // If we get a definitive type from extension, use it
        if (extensionType !== 'unsupported') {
            setPreviewType(extensionType);
            setIsDetecting(false);
            return;
        }

        // If no content type hint and extension detection failed,
        // fetch metadata to try MIME type detection
        if (!contentTypeHint) {
            setIsDetecting(true);

            invoke<GetObjectMetadataResponse>('get_object_metadata', {
                input: {
                    bucketName,
                    connectionId,
                    objectKey,
                } as GetObjectMetadataInput,
            })
                .then((response) => {
                    const contentType = response.systemMetadata?.contentType;
                    const detectedType = detectPreviewType(displayName, contentType);
                    setPreviewType(detectedType);
                })
                .catch(() => {
                    // If metadata fetch fails, stay with extension-based detection
                    setPreviewType(extensionType);
                })
                .finally(() => {
                    setIsDetecting(false);
                });
        } else {
            setPreviewType(extensionType);
        }
    }, [isOpen, objectKey, displayName, contentTypeHint, bucketName, connectionId]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            // Reset to extension-based detection for next open
            setPreviewType(detectPreviewType(displayName, contentTypeHint));
            setIsDetecting(false);
        }
    }, [isOpen, displayName, contentTypeHint]);

    // Handle close
    const handleClose = useCallback(() => {
        onClose();
    }, [onClose]);

    // While detecting, show nothing (the underlying dialog will show loading)
    // We pass through to the appropriate dialog component immediately
    // since each dialog handles its own loading state

    // Common props for all preview dialogs
    const commonProps = {
        isOpen,
        onClose: handleClose,
        bucketName,
        connectionId,
        objectKey,
        displayName,
        onDownload,
    };

    // Route to appropriate preview component based on detected type
    switch (previewType) {
        case 'image':
            return <ImagePreviewDialog {...commonProps} />;

        case 'text':
            return <TextPreviewDialog {...commonProps} />;

        case 'pdf':
            return <PdfPreviewDialog {...commonProps} />;

        case 'document':
            return <DocumentPreviewDialog {...commonProps} />;

        case 'video':
            return <MediaPreviewDialog {...commonProps} mediaType='video' />;

        case 'audio':
            return <MediaPreviewDialog {...commonProps} mediaType='audio' />;

        case 'unsupported':
        default:
            // If still detecting, show unsupported preview (it handles loading state)
            // Once detection completes, it will re-render with the correct type
            return <UnsupportedPreviewDialog {...commonProps} />;
    }
}

/**
 * Hook for managing file preview dialog state
 *
 * Usage:
 * ```tsx
 * const { isOpen, item, openPreview, closePreview } = useFilePreview();
 *
 * // In context menu handler:
 * openPreview(bucketItem);
 *
 * // In component:
 * <FilePreviewDialog
 *     isOpen={isOpen}
 *     onClose={closePreview}
 *     objectKey={item?.key ?? ''}
 *     displayName={item?.displayName ?? ''}
 *     // ...other props
 * />
 * ```
 */
export interface BucketItem {
    key: string;
    displayName: string;
    type: 'folder' | 'file';
    size: string;
    lastModified: string;
    lastModifiedRaw: string;
    sizeBytes: number;
    storageClass: string;
}

export interface UseFilePreviewReturn {
    /** Whether the preview dialog is open */
    isOpen: boolean;
    /** The item being previewed */
    item: BucketItem | null;
    /** Open the preview dialog for an item */
    openPreview: (item: BucketItem) => void;
    /** Close the preview dialog */
    closePreview: () => void;
}

export function useFilePreview(): UseFilePreviewReturn {
    const [isOpen, setIsOpen] = useState(false);
    const [item, setItem] = useState<BucketItem | null>(null);

    const openPreview = useCallback((bucketItem: BucketItem) => {
        // Only allow previewing files, not folders
        if (bucketItem.type === 'file') {
            setItem(bucketItem);
            setIsOpen(true);
        }
    }, []);

    const closePreview = useCallback(() => {
        setIsOpen(false);
        // Clear item after a short delay to prevent flash during close animation
        setTimeout(() => {
            setItem(null);
        }, 200);
    }, []);

    return {
        isOpen,
        item,
        openPreview,
        closePreview,
    };
}

// Re-export types and utilities for convenience
export { detectPreviewType, canPreview, getPreviewTypeLabel } from '@/lib/file-types';
export type { PreviewType } from '@/lib/file-types';
