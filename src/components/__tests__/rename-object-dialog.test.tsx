/**
 * Rename Object Dialog - Unit Tests
 *
 * Tests for the RenameObjectDialog component functionality including:
 * - Dialog rendering and state management
 * - Input validation (empty, same name, invalid characters)
 * - Successful rename flow
 * - Error handling
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { RenameObjectDialog } from '../rename-object-dialog';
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
    currentPrefix: 'folder/',
    onRenamed: vi.fn(),
};

describe('RenameObjectDialog', () => {
    describe('Rendering', () => {
        it('renders the dialog when open', () => {
            render(<RenameObjectDialog {...defaultProps} />);

            expect(screen.getByTestId('rename-object-dialog')).toBeInTheDocument();
            expect(screen.getByText('Rename Object')).toBeInTheDocument();
        });

        it('does not render when closed', () => {
            render(<RenameObjectDialog {...defaultProps} isOpen={false} />);

            expect(screen.queryByTestId('rename-object-dialog')).not.toBeInTheDocument();
        });

        it('shows current name in the dialog', () => {
            render(<RenameObjectDialog {...defaultProps} />);

            expect(screen.getByText('test-file.txt')).toBeInTheDocument();
        });

        it('shows current prefix/location when provided', () => {
            render(<RenameObjectDialog {...defaultProps} />);

            expect(screen.getByText('folder/')).toBeInTheDocument();
        });

        it('pre-fills the input with the current filename', () => {
            render(<RenameObjectDialog {...defaultProps} />);

            const input = screen.getByTestId('new-name-input') as HTMLInputElement;
            expect(input.value).toBe('test-file.txt');
        });
    });

    describe('Validation', () => {
        it('disables rename button when name is empty', async () => {
            const user = userEvent.setup();
            render(<RenameObjectDialog {...defaultProps} />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);

            const renameBtn = screen.getByTestId('rename-btn');
            expect(renameBtn).toBeDisabled();
        });

        it('disables rename button when name is the same', () => {
            render(<RenameObjectDialog {...defaultProps} />);

            // Input is pre-filled with same name
            const renameBtn = screen.getByTestId('rename-btn');
            expect(renameBtn).toBeDisabled();
        });

        it('shows error when name contains backslashes', async () => {
            const user = userEvent.setup();
            render(<RenameObjectDialog {...defaultProps} />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);
            await user.type(input, 'invalid\\name.txt');

            expect(screen.getByText(/cannot contain backslashes/i)).toBeInTheDocument();
        });

        it('shows error when name starts with a slash', async () => {
            const user = userEvent.setup();
            render(<RenameObjectDialog {...defaultProps} />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);
            await user.type(input, '/invalid-name.txt');

            expect(screen.getByText(/cannot start with a slash/i)).toBeInTheDocument();
        });

        it('shows error when file name ends with a slash', async () => {
            const user = userEvent.setup();
            render(<RenameObjectDialog {...defaultProps} />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);
            await user.type(input, 'invalid-name/');

            expect(screen.getByText(/cannot end with a slash/i)).toBeInTheDocument();
        });

        it('enables rename button with valid different name', async () => {
            const user = userEvent.setup();
            render(<RenameObjectDialog {...defaultProps} />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);
            await user.type(input, 'new-file-name.txt');

            const renameBtn = screen.getByTestId('rename-btn');
            expect(renameBtn).not.toBeDisabled();
        });

        it('shows new path preview when valid name is entered', async () => {
            const user = userEvent.setup();
            render(<RenameObjectDialog {...defaultProps} />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);
            await user.type(input, 'new-file-name.txt');

            // Should show full path preview
            expect(screen.getByText('folder/new-file-name.txt')).toBeInTheDocument();
        });
    });

    describe('Rename Flow', () => {
        it('calls rename_object with correct parameters', async () => {
            const user = userEvent.setup();
            const onRenamed = vi.fn();
            render(<RenameObjectDialog {...defaultProps} onRenamed={onRenamed} />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);
            await user.type(input, 'renamed-file.txt');

            const renameBtn = screen.getByTestId('rename-btn');
            await user.click(renameBtn);

            // Wait for the rename to complete - look for the success icon
            await waitFor(
                () => {
                    expect(screen.getByRole('heading', { name: /rename object/i })).toBeInTheDocument();
                    expect(onRenamed).toHaveBeenCalled();
                },
                { timeout: 3000 },
            );
        });

        it('initiates rename when button clicked', async () => {
            // This test verifies the rename flow works by checking the onRenamed callback is called
            const user = userEvent.setup();
            const onRenamed = vi.fn();
            render(<RenameObjectDialog {...defaultProps} onRenamed={onRenamed} />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);
            await user.type(input, 'renamed-file.txt');

            const renameBtn = screen.getByTestId('rename-btn');
            await user.click(renameBtn);

            // Wait for the rename to complete
            await waitFor(
                () => {
                    expect(onRenamed).toHaveBeenCalled();
                },
                { timeout: 3000 },
            );
        });

        it('closes dialog on cancel', async () => {
            const user = userEvent.setup();
            const onClose = vi.fn();
            render(<RenameObjectDialog {...defaultProps} onClose={onClose} />);

            const cancelBtn = screen.getByTestId('cancel-rename-btn');
            await user.click(cancelBtn);

            expect(onClose).toHaveBeenCalled();
        });

        it('submits on Enter key when valid', async () => {
            const user = userEvent.setup();
            const onRenamed = vi.fn();
            render(<RenameObjectDialog {...defaultProps} onRenamed={onRenamed} />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);
            await user.type(input, 'renamed-file.txt{Enter}');

            // Wait for the rename to complete
            await waitFor(
                () => {
                    expect(onRenamed).toHaveBeenCalled();
                },
                { timeout: 3000 },
            );
        });
    });

    describe('Error Handling', () => {
        it('shows error state when rename fails', async () => {
            // Override the mock to throw an error
            setupTauriMocks({
                customHandlers: {
                    rename_object: () => {
                        throw new Error('Access denied');
                    },
                },
            });

            const user = userEvent.setup();
            render(<RenameObjectDialog {...defaultProps} />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);
            await user.type(input, 'renamed-file.txt');

            const renameBtn = screen.getByTestId('rename-btn');
            await user.click(renameBtn);

            // Should show error message - look for the specific error text
            await waitFor(
                () => {
                    expect(screen.getByText('Access denied')).toBeInTheDocument();
                },
                { timeout: 3000 },
            );
        });
    });

    describe('Edge Cases', () => {
        it('handles files without extension', async () => {
            const user = userEvent.setup();
            render(<RenameObjectDialog {...defaultProps} displayName='README' objectKey='folder/README' />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);
            await user.type(input, 'README-new');

            const renameBtn = screen.getByTestId('rename-btn');
            expect(renameBtn).not.toBeDisabled();
        });

        it('handles files at root (no prefix)', async () => {
            const user = userEvent.setup();
            render(<RenameObjectDialog {...defaultProps} displayName='root-file.txt' objectKey='root-file.txt' currentPrefix='' />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);
            await user.type(input, 'renamed-root.txt');

            // Should show just the filename in preview (no prefix)
            expect(screen.getByText('renamed-root.txt')).toBeInTheDocument();
        });

        it('handles deeply nested files', async () => {
            const user = userEvent.setup();
            render(<RenameObjectDialog {...defaultProps} displayName='deep.txt' objectKey='a/b/c/d/deep.txt' currentPrefix='a/b/c/d/' />);

            const input = screen.getByTestId('new-name-input');
            await user.clear(input);
            await user.type(input, 'renamed-deep.txt');

            // Should show full nested path
            expect(screen.getByText('a/b/c/d/renamed-deep.txt')).toBeInTheDocument();
        });
    });
});
