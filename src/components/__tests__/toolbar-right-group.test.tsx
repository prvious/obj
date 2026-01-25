/**
 * ToolbarRightGroup Component Unit Tests
 *
 * Tests for the ToolbarRightGroup component which provides:
 * - Upload dropdown with files and folder options
 * - Create folder button
 * - Keyboard shortcuts button
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToolbarRightGroup } from '../toolbar-right-group';

describe('ToolbarRightGroup Component', () => {
    const mockOnUploadFiles = vi.fn();
    const mockOnUploadFolder = vi.fn();
    const mockOnCreateFolder = vi.fn();
    const mockOnShowShortcuts = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('Upload Dropdown', () => {
        it('should render upload dropdown trigger by default', () => {
            render(<ToolbarRightGroup />);

            const uploadTrigger = screen.getByTestId('upload-dropdown-trigger');
            expect(uploadTrigger).toBeInTheDocument();
            expect(uploadTrigger).toHaveTextContent('Upload');
        });

        it('should open dropdown when clicked', async () => {
            const user = userEvent.setup();
            render(<ToolbarRightGroup onUploadFiles={mockOnUploadFiles} onUploadFolder={mockOnUploadFolder} />);

            const uploadTrigger = screen.getByTestId('upload-dropdown-trigger');
            await user.click(uploadTrigger);

            await waitFor(() => {
                expect(screen.getByTestId('upload-dropdown-content')).toBeInTheDocument();
            });
            expect(screen.getByTestId('upload-files-option')).toBeInTheDocument();
            expect(screen.getByTestId('upload-folder-option')).toBeInTheDocument();
        });

        it('should show "Upload Files" option with keyboard shortcut', async () => {
            const user = userEvent.setup();
            render(<ToolbarRightGroup onUploadFiles={mockOnUploadFiles} />);

            const uploadTrigger = screen.getByTestId('upload-dropdown-trigger');
            await user.click(uploadTrigger);

            await waitFor(() => {
                const uploadFilesOption = screen.getByTestId('upload-files-option');
                expect(uploadFilesOption).toHaveTextContent('Upload Files');
            });
        });

        it('should show "Upload Folder" option', async () => {
            const user = userEvent.setup();
            render(<ToolbarRightGroup onUploadFolder={mockOnUploadFolder} />);

            const uploadTrigger = screen.getByTestId('upload-dropdown-trigger');
            await user.click(uploadTrigger);

            await waitFor(() => {
                const uploadFolderOption = screen.getByTestId('upload-folder-option');
                expect(uploadFolderOption).toHaveTextContent('Upload Folder');
            });
        });

        it('should call onUploadFiles when "Upload Files" is clicked', async () => {
            const user = userEvent.setup();
            render(<ToolbarRightGroup onUploadFiles={mockOnUploadFiles} />);

            const uploadTrigger = screen.getByTestId('upload-dropdown-trigger');
            await user.click(uploadTrigger);

            await waitFor(() => {
                expect(screen.getByTestId('upload-files-option')).toBeInTheDocument();
            });

            const uploadFilesOption = screen.getByTestId('upload-files-option');
            await user.click(uploadFilesOption);

            expect(mockOnUploadFiles).toHaveBeenCalledTimes(1);
        });

        it('should call onUploadFolder when "Upload Folder" is clicked', async () => {
            const user = userEvent.setup();
            render(<ToolbarRightGroup onUploadFolder={mockOnUploadFolder} />);

            const uploadTrigger = screen.getByTestId('upload-dropdown-trigger');
            await user.click(uploadTrigger);

            await waitFor(() => {
                expect(screen.getByTestId('upload-folder-option')).toBeInTheDocument();
            });

            const uploadFolderOption = screen.getByTestId('upload-folder-option');
            await user.click(uploadFolderOption);

            expect(mockOnUploadFolder).toHaveBeenCalledTimes(1);
        });

        it('should disable upload dropdown when uploadDisabled is true', () => {
            render(<ToolbarRightGroup uploadDisabled={true} />);

            const uploadTrigger = screen.getByTestId('upload-dropdown-trigger');
            expect(uploadTrigger).toBeDisabled();
        });

        it('should hide upload dropdown when showUpload is false', () => {
            render(<ToolbarRightGroup showUpload={false} />);

            expect(screen.queryByTestId('upload-dropdown-trigger')).not.toBeInTheDocument();
        });
    });

    describe('Create Folder Button', () => {
        it('should render create folder button by default', () => {
            render(<ToolbarRightGroup />);

            const createFolderBtn = screen.getByTestId('create-folder-btn');
            expect(createFolderBtn).toBeInTheDocument();
            expect(createFolderBtn).toHaveTextContent('Create Folder');
        });

        it('should call onCreateFolder when clicked', async () => {
            const user = userEvent.setup();
            render(<ToolbarRightGroup onCreateFolder={mockOnCreateFolder} />);

            const createFolderBtn = screen.getByTestId('create-folder-btn');
            await user.click(createFolderBtn);

            expect(mockOnCreateFolder).toHaveBeenCalledTimes(1);
        });

        it('should disable create folder button when createFolderDisabled is true', () => {
            render(<ToolbarRightGroup createFolderDisabled={true} />);

            const createFolderBtn = screen.getByTestId('create-folder-btn');
            expect(createFolderBtn).toBeDisabled();
        });

        it('should hide create folder button when showCreateFolder is false', () => {
            render(<ToolbarRightGroup showCreateFolder={false} />);

            expect(screen.queryByTestId('create-folder-btn')).not.toBeInTheDocument();
        });
    });

    describe('Shortcuts Button', () => {
        it('should render shortcuts button by default', () => {
            render(<ToolbarRightGroup />);

            const shortcutsBtn = screen.getByTestId('shortcuts-btn');
            expect(shortcutsBtn).toBeInTheDocument();
        });

        it('should call onShowShortcuts when clicked', async () => {
            const user = userEvent.setup();
            render(<ToolbarRightGroup onShowShortcuts={mockOnShowShortcuts} />);

            const shortcutsBtn = screen.getByTestId('shortcuts-btn');
            await user.click(shortcutsBtn);

            expect(mockOnShowShortcuts).toHaveBeenCalledTimes(1);
        });

        it('should hide shortcuts button when showShortcuts is false', () => {
            render(<ToolbarRightGroup showShortcuts={false} />);

            expect(screen.queryByTestId('shortcuts-btn')).not.toBeInTheDocument();
        });
    });

    describe('Custom Styling', () => {
        it('should apply custom className', () => {
            render(<ToolbarRightGroup className='custom-toolbar-class' />);

            const group = screen.getByTestId('toolbar-right-group');
            expect(group).toHaveClass('custom-toolbar-class');
        });
    });

    describe('Combined Functionality', () => {
        it('should render all buttons by default', () => {
            render(<ToolbarRightGroup />);

            expect(screen.getByTestId('upload-dropdown-trigger')).toBeInTheDocument();
            expect(screen.getByTestId('create-folder-btn')).toBeInTheDocument();
            expect(screen.getByTestId('shortcuts-btn')).toBeInTheDocument();
        });

        it('should render only specified buttons when others are hidden', () => {
            render(<ToolbarRightGroup showUpload={false} showCreateFolder={false} showShortcuts={true} />);

            expect(screen.queryByTestId('upload-dropdown-trigger')).not.toBeInTheDocument();
            expect(screen.queryByTestId('create-folder-btn')).not.toBeInTheDocument();
            expect(screen.getByTestId('shortcuts-btn')).toBeInTheDocument();
        });

        it('should handle all callbacks independently', async () => {
            const user = userEvent.setup();
            render(
                <ToolbarRightGroup
                    onUploadFiles={mockOnUploadFiles}
                    onUploadFolder={mockOnUploadFolder}
                    onCreateFolder={mockOnCreateFolder}
                    onShowShortcuts={mockOnShowShortcuts}
                />,
            );

            // Click create folder
            await user.click(screen.getByTestId('create-folder-btn'));
            expect(mockOnCreateFolder).toHaveBeenCalledTimes(1);

            // Click shortcuts
            await user.click(screen.getByTestId('shortcuts-btn'));
            expect(mockOnShowShortcuts).toHaveBeenCalledTimes(1);

            // Open dropdown and click upload files
            await user.click(screen.getByTestId('upload-dropdown-trigger'));
            await waitFor(() => {
                expect(screen.getByTestId('upload-files-option')).toBeInTheDocument();
            });
            await user.click(screen.getByTestId('upload-files-option'));
            expect(mockOnUploadFiles).toHaveBeenCalledTimes(1);
        });
    });
});
