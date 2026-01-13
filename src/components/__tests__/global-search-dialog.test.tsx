/**
 * Global Search Dialog Component Unit Tests
 *
 * Tests for the GlobalSearchDialog component.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { mockIPC } from '@tauri-apps/api/mocks';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Mock TanStack Router
vi.mock('@tanstack/react-router', () => ({
    useNavigate: () => vi.fn(),
}));

// Import after mocking
import { GlobalSearchDialog } from '../global-search-dialog';

// Create a wrapper with QueryClient
const createWrapper = () => {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: {
                retry: false,
            },
        },
    });
    return ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
};

describe('GlobalSearchDialog Component', () => {
    const defaultProps = {
        isOpen: true,
        onClose: vi.fn(),
        connectionId: 'test-connection-id',
    };

    beforeEach(() => {
        vi.clearAllMocks();
        // Clear localStorage before each test
        localStorage.clear();

        // Mock the global_search Tauri command
        mockIPC((cmd) => {
            if (cmd === 'global_search') {
                return Promise.resolve({
                    totalCount: 0,
                    bucketsSearched: 0,
                    bucketsWithErrors: 0,
                    buckets: [],
                    query: '',
                    truncated: false,
                    durationMs: 100,
                });
            }
            return Promise.reject(new Error(`Unknown command: ${cmd}`));
        });
    });

    describe('Dialog Rendering', () => {
        it('should render when isOpen is true', () => {
            render(<GlobalSearchDialog {...defaultProps} />, { wrapper: createWrapper() });

            expect(screen.getByText('Search All Buckets')).toBeInTheDocument();
            expect(screen.getByPlaceholderText('Search for files...')).toBeInTheDocument();
        });

        it('should not render when isOpen is false', () => {
            render(<GlobalSearchDialog {...defaultProps} isOpen={false} />, { wrapper: createWrapper() });

            expect(screen.queryByText('Search All Buckets')).not.toBeInTheDocument();
        });

        it('should show initial state message', () => {
            render(<GlobalSearchDialog {...defaultProps} />, { wrapper: createWrapper() });

            expect(screen.getByText('Start typing to search across all buckets')).toBeInTheDocument();
            expect(screen.getByText('Minimum 2 characters required')).toBeInTheDocument();
        });
    });

    describe('Search Input', () => {
        it('should update search input value on typing', () => {
            render(<GlobalSearchDialog {...defaultProps} />, { wrapper: createWrapper() });

            const input = screen.getByPlaceholderText('Search for files...');
            fireEvent.change(input, { target: { value: 'test' } });

            expect(input).toHaveValue('test');
        });

        it('should show minimum characters message for short queries', async () => {
            render(<GlobalSearchDialog {...defaultProps} />, { wrapper: createWrapper() });

            const input = screen.getByPlaceholderText('Search for files...');
            fireEvent.change(input, { target: { value: 'a' } });

            await waitFor(() => {
                expect(screen.getByText('Type at least 2 characters to search')).toBeInTheDocument();
            });
        });

        it('should clear search input when X button is clicked', () => {
            render(<GlobalSearchDialog {...defaultProps} />, { wrapper: createWrapper() });

            const input = screen.getByPlaceholderText('Search for files...');
            fireEvent.change(input, { target: { value: 'test' } });

            // Find the clear button (the button with X icon next to input)
            // The clear button is positioned absolutely with specific classes
            const inputContainer = input.parentElement;
            const clearButton = inputContainer?.querySelector('button');
            expect(clearButton).toBeInTheDocument();
            fireEvent.click(clearButton!);

            expect(input).toHaveValue('');
        });
    });

    describe('Search Results', () => {
        it('should show loading state while searching', async () => {
            // Mock a slow response
            mockIPC((cmd) => {
                if (cmd === 'global_search') {
                    return new Promise((resolve) => {
                        setTimeout(
                            () =>
                                resolve({
                                    totalCount: 0,
                                    bucketsSearched: 0,
                                    bucketsWithErrors: 0,
                                    buckets: [],
                                    query: 'test',
                                    truncated: false,
                                    durationMs: 100,
                                }),
                            100,
                        );
                    });
                }
                return Promise.reject(new Error(`Unknown command: ${cmd}`));
            });

            render(<GlobalSearchDialog {...defaultProps} />, { wrapper: createWrapper() });

            const input = screen.getByPlaceholderText('Search for files...');
            fireEvent.change(input, { target: { value: 'test query' } });

            // Loading state should appear
            await waitFor(
                () => {
                    expect(screen.getByText('Searching...')).toBeInTheDocument();
                },
                { timeout: 1000 },
            );
        });

        it('should show no results message when search returns empty', async () => {
            mockIPC((cmd) => {
                if (cmd === 'global_search') {
                    return Promise.resolve({
                        totalCount: 0,
                        bucketsSearched: 2,
                        bucketsWithErrors: 0,
                        buckets: [],
                        query: 'nonexistent',
                        truncated: false,
                        durationMs: 50,
                    });
                }
                return Promise.reject(new Error(`Unknown command: ${cmd}`));
            });

            render(<GlobalSearchDialog {...defaultProps} />, { wrapper: createWrapper() });

            const input = screen.getByPlaceholderText('Search for files...');
            fireEvent.change(input, { target: { value: 'nonexistent' } });

            await waitFor(
                () => {
                    expect(screen.getByText(/No results found for/)).toBeInTheDocument();
                },
                { timeout: 2000 },
            );
        });

        it('should display search results grouped by bucket', async () => {
            mockIPC((cmd) => {
                if (cmd === 'global_search') {
                    return Promise.resolve({
                        totalCount: 2,
                        bucketsSearched: 1,
                        bucketsWithErrors: 0,
                        buckets: [
                            {
                                bucketName: 'test-bucket',
                                resultCount: 2,
                                hasMore: false,
                                results: [
                                    {
                                        bucketName: 'test-bucket',
                                        key: 'folder/test-file.txt',
                                        size: 1024,
                                        lastModified: '2024-01-15T10:30:00Z',
                                        storageClass: 'STANDARD',
                                        matchStart: 7,
                                        matchEnd: 11,
                                    },
                                    {
                                        bucketName: 'test-bucket',
                                        key: 'test-document.pdf',
                                        size: 2048,
                                        lastModified: '2024-01-14T09:00:00Z',
                                        storageClass: 'STANDARD',
                                        matchStart: 0,
                                        matchEnd: 4,
                                    },
                                ],
                                error: null,
                            },
                        ],
                        query: 'test',
                        truncated: false,
                        durationMs: 75,
                    });
                }
                return Promise.reject(new Error(`Unknown command: ${cmd}`));
            });

            render(<GlobalSearchDialog {...defaultProps} />, { wrapper: createWrapper() });

            const input = screen.getByPlaceholderText('Search for files...');
            fireEvent.change(input, { target: { value: 'test' } });

            await waitFor(
                () => {
                    expect(screen.getByText('test-bucket')).toBeInTheDocument();
                    expect(screen.getByText('2 results')).toBeInTheDocument();
                },
                { timeout: 2000 },
            );
        });
    });

    describe('Search History', () => {
        it('should show search history when available', async () => {
            // Pre-populate search history
            const historyEntry = {
                query: 'previous search',
                timestamp: new Date().toISOString(),
                resultCount: 5,
                connectionId: 'test-connection-id',
            };
            localStorage.setItem('obj-search-history', JSON.stringify([historyEntry]));

            render(<GlobalSearchDialog {...defaultProps} />, { wrapper: createWrapper() });

            await waitFor(() => {
                expect(screen.getByText('Recent searches')).toBeInTheDocument();
                expect(screen.getByText('previous search')).toBeInTheDocument();
                expect(screen.getByText('5 results')).toBeInTheDocument();
            });
        });

        it('should select search history entry when clicked', async () => {
            const historyEntry = {
                query: 'previous search',
                timestamp: new Date().toISOString(),
                resultCount: 5,
                connectionId: 'test-connection-id',
            };
            localStorage.setItem('obj-search-history', JSON.stringify([historyEntry]));

            render(<GlobalSearchDialog {...defaultProps} />, { wrapper: createWrapper() });

            await waitFor(() => {
                const historyButton = screen.getByText('previous search');
                fireEvent.click(historyButton);
            });

            const input = screen.getByPlaceholderText('Search for files...');
            expect(input).toHaveValue('previous search');
        });

        it('should clear search history when Clear button is clicked', async () => {
            const historyEntry = {
                query: 'previous search',
                timestamp: new Date().toISOString(),
                resultCount: 5,
                connectionId: 'test-connection-id',
            };
            localStorage.setItem('obj-search-history', JSON.stringify([historyEntry]));

            render(<GlobalSearchDialog {...defaultProps} />, { wrapper: createWrapper() });

            await waitFor(() => {
                const clearButton = screen.getByText('Clear');
                fireEvent.click(clearButton);
            });

            expect(screen.queryByText('previous search')).not.toBeInTheDocument();
        });
    });

    describe('Dialog Close', () => {
        it('should call onClose when dialog is closed', async () => {
            render(<GlobalSearchDialog {...defaultProps} />, { wrapper: createWrapper() });

            // Find and click the close button (X in dialog header)
            const closeButtons = screen.getAllByRole('button');
            // The close button should be the one without text
            const closeButton = closeButtons.find((btn) => btn.querySelector('svg'));
            if (closeButton) {
                fireEvent.click(closeButton);
            }

            await waitFor(() => {
                expect(defaultProps.onClose).toHaveBeenCalled();
            });
        });
    });
});
