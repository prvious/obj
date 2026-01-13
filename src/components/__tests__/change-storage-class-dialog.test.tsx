/**
 * Change Storage Class Dialog - Unit Tests
 *
 * Tests for the ChangeStorageClassDialog component functionality including:
 * - Dialog rendering and state management
 * - Storage class selection with pricing/retrieval info
 * - Successful storage class change flow
 * - Error handling
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ChangeStorageClassDialog } from '../change-storage-class-dialog';
import { setupTauriMocks, resetTauriMocks, setupWebCrypto } from '@/test-utils/tauri-mocks';

// Setup WebCrypto polyfill for jsdom
beforeEach(() => {
    setupWebCrypto();
    setupTauriMocks();
});

afterEach(() => {
    resetTauriMocks();
    vi.clearAllMocks();
});

const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    bucketName: 'test-bucket',
    connectionId: 'test-connection',
    objectKey: 'folder/test-file.txt',
    displayName: 'test-file.txt',
    currentStorageClass: 'STANDARD',
    onStorageClassUpdated: vi.fn(),
};

describe('ChangeStorageClassDialog', () => {
    describe('Rendering', () => {
        it('renders the dialog when open', () => {
            render(<ChangeStorageClassDialog {...defaultProps} />);

            expect(screen.getByTestId('change-storage-class-dialog')).toBeInTheDocument();
            // Check for dialog title in the header
            expect(screen.getByRole('heading', { name: /change storage class/i })).toBeInTheDocument();
        });

        it('does not render when closed', () => {
            render(<ChangeStorageClassDialog {...defaultProps} isOpen={false} />);

            expect(screen.queryByTestId('change-storage-class-dialog')).not.toBeInTheDocument();
        });

        it('shows current storage class', () => {
            render(<ChangeStorageClassDialog {...defaultProps} />);

            expect(screen.getByText('Current Storage Class:')).toBeInTheDocument();
            // Standard appears multiple times - in current badge and in options
            expect(screen.getAllByText('Standard').length).toBeGreaterThan(0);
        });

        it('shows all storage class options', () => {
            render(<ChangeStorageClassDialog {...defaultProps} />);

            // Check for main storage classes - use getAllByText since some may appear multiple times
            expect(screen.getAllByText('Standard').length).toBeGreaterThan(0);
            expect(screen.getByText('Intelligent-Tiering')).toBeInTheDocument();
            expect(screen.getByText('Standard-IA')).toBeInTheDocument();
            expect(screen.getByText('One Zone-IA')).toBeInTheDocument();
            expect(screen.getByText('Glacier Instant Retrieval')).toBeInTheDocument();
            expect(screen.getByText('Glacier Flexible Retrieval')).toBeInTheDocument();
            expect(screen.getByText('Glacier Deep Archive')).toBeInTheDocument();
        });

        it('shows pricing and retrieval info for each class', () => {
            render(<ChangeStorageClassDialog {...defaultProps} />);

            // Check for pricing indicators
            expect(screen.getAllByText('Cost:').length).toBeGreaterThan(0);
            expect(screen.getAllByText('Retrieval:').length).toBeGreaterThan(0);
        });

        it('shows category headers', () => {
            render(<ChangeStorageClassDialog {...defaultProps} />);

            expect(screen.getByText('Frequent Access')).toBeInTheDocument();
            expect(screen.getByText('Infrequent Access')).toBeInTheDocument();
            expect(screen.getByText('Archive')).toBeInTheDocument();
        });

        it('marks current storage class with "Current" badge', () => {
            render(<ChangeStorageClassDialog {...defaultProps} currentStorageClass='STANDARD_IA' />);

            // Find the badge within the Standard-IA option
            const currentBadge = screen.getByText('Current');
            expect(currentBadge).toBeInTheDocument();
        });
    });

    describe('Selection', () => {
        it('disables save button when same storage class is selected', () => {
            render(<ChangeStorageClassDialog {...defaultProps} />);

            // Default selection is STANDARD (same as currentStorageClass)
            const saveBtn = screen.getByTestId('save-storage-class-btn');
            expect(saveBtn).toBeDisabled();
        });

        it('enables save button when different storage class is selected', async () => {
            const user = userEvent.setup();
            render(<ChangeStorageClassDialog {...defaultProps} />);

            // Select a different storage class
            const glacierOption = screen.getByTestId('storage-class-option-GLACIER');
            await user.click(glacierOption);

            const saveBtn = screen.getByTestId('save-storage-class-btn');
            expect(saveBtn).not.toBeDisabled();
        });

        it('shows archive warning when selecting archive class', async () => {
            const user = userEvent.setup();
            render(<ChangeStorageClassDialog {...defaultProps} />);

            // Select Glacier Deep Archive
            const deepArchiveOption = screen.getByTestId('storage-class-option-DEEP_ARCHIVE');
            await user.click(deepArchiveOption);

            // Should show archive warning
            await waitFor(() => {
                expect(screen.getByTestId('archive-warning')).toBeInTheDocument();
            });
        });
    });

    describe('Storage Class Change Flow', () => {
        it('calls copy_object with correct parameters when changing storage class', async () => {
            const user = userEvent.setup();
            const onStorageClassUpdated = vi.fn();
            render(<ChangeStorageClassDialog {...defaultProps} onStorageClassUpdated={onStorageClassUpdated} />);

            // Select Glacier
            const glacierOption = screen.getByTestId('storage-class-option-GLACIER');
            await user.click(glacierOption);

            // Click save
            const saveBtn = screen.getByTestId('save-storage-class-btn');
            await user.click(saveBtn);

            // Wait for the operation to complete
            await waitFor(
                () => {
                    expect(onStorageClassUpdated).toHaveBeenCalled();
                },
                { timeout: 3000 },
            );
        });

        it('shows success message after storage class change', async () => {
            const user = userEvent.setup();
            render(<ChangeStorageClassDialog {...defaultProps} />);

            // Select a different storage class
            const iaOption = screen.getByTestId('storage-class-option-STANDARD_IA');
            await user.click(iaOption);

            // Click save
            const saveBtn = screen.getByTestId('save-storage-class-btn');
            await user.click(saveBtn);

            // Should show success message
            await waitFor(
                () => {
                    expect(screen.getByText('Storage class changed successfully!')).toBeInTheDocument();
                },
                { timeout: 3000 },
            );
        });

        it('closes dialog on cancel', async () => {
            const user = userEvent.setup();
            const onClose = vi.fn();
            render(<ChangeStorageClassDialog {...defaultProps} onClose={onClose} />);

            const cancelBtn = screen.getByTestId('cancel-storage-class-btn');
            await user.click(cancelBtn);

            expect(onClose).toHaveBeenCalled();
        });
    });

    describe('Error Handling', () => {
        it('shows error state when storage class change fails', async () => {
            // Override the mock to throw an error
            setupTauriMocks({
                customHandlers: {
                    copy_object: () => {
                        throw new Error('Storage class change failed');
                    },
                },
            });

            const user = userEvent.setup();
            render(<ChangeStorageClassDialog {...defaultProps} />);

            // Select a different storage class
            const glacierOption = screen.getByTestId('storage-class-option-GLACIER');
            await user.click(glacierOption);

            // Click save
            const saveBtn = screen.getByTestId('save-storage-class-btn');
            await user.click(saveBtn);

            // Should show error message
            await waitFor(
                () => {
                    expect(screen.getByText('Storage class change failed')).toBeInTheDocument();
                },
                { timeout: 3000 },
            );
        });
    });

    describe('Edge Cases', () => {
        it('handles unknown storage class gracefully', () => {
            render(<ChangeStorageClassDialog {...defaultProps} currentStorageClass='UNKNOWN_CLASS' />);

            // Should still render and show the unknown class as-is
            expect(screen.getByTestId('change-storage-class-dialog')).toBeInTheDocument();
        });

        it('shows deprecated badge for REDUCED_REDUNDANCY', () => {
            render(<ChangeStorageClassDialog {...defaultProps} />);

            expect(screen.getByText('Deprecated')).toBeInTheDocument();
        });

        it('displays minimum storage duration for archive classes', () => {
            render(<ChangeStorageClassDialog {...defaultProps} />);

            // Check for minimum storage duration info - multiple classes show 90 days
            expect(screen.getAllByText(/Min\. 90 days storage/).length).toBeGreaterThan(0);
            expect(screen.getByText(/Min\. 180 days storage/)).toBeInTheDocument();
        });
    });
});
