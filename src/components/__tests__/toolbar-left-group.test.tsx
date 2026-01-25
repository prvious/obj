/**
 * ToolbarLeftGroup Component Unit Tests
 *
 * Tests for the ToolbarLeftGroup component which provides:
 * - Refresh button with loading state
 * - Expandable search input behavior
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToolbarLeftGroup } from '../toolbar-left-group';

describe('ToolbarLeftGroup Component', () => {
    const mockOnRefresh = vi.fn();
    const mockOnSearchChange = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('Refresh Button', () => {
        it('should render refresh button by default', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} />);

            const refreshBtn = screen.getByTestId('toolbar-refresh-btn');
            expect(refreshBtn).toBeInTheDocument();
            expect(refreshBtn).toHaveTextContent('Refresh');
        });

        it('should call onRefresh when clicked', async () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} />);

            const refreshBtn = screen.getByTestId('toolbar-refresh-btn');
            await userEvent.click(refreshBtn);

            expect(mockOnRefresh).toHaveBeenCalledTimes(1);
        });

        it('should show loading state with spinning icon', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} isLoading={true} />);

            const refreshBtn = screen.getByTestId('toolbar-refresh-btn');
            expect(refreshBtn).toBeDisabled();

            const icon = screen.getByTestId('refresh-icon');
            expect(icon).toHaveClass('animate-spin');
        });

        it('should not have spinning icon when not loading', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} isLoading={false} />);

            const icon = screen.getByTestId('refresh-icon');
            expect(icon).not.toHaveClass('animate-spin');
        });

        it('should render custom refresh label', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} refreshLabel='Reload' />);

            const refreshBtn = screen.getByTestId('toolbar-refresh-btn');
            expect(refreshBtn).toHaveTextContent('Reload');
        });

        it('should hide refresh button when showRefresh is false', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} showRefresh={false} />);

            expect(screen.queryByTestId('toolbar-refresh-btn')).not.toBeInTheDocument();
        });
    });

    describe('Search Input - Collapsed State', () => {
        it('should show search expand button by default', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} />);

            const expandBtn = screen.getByTestId('expand-search-btn');
            expect(expandBtn).toBeInTheDocument();
        });

        it('should expand search when expand button is clicked', async () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} />);

            const expandBtn = screen.getByTestId('expand-search-btn');
            await userEvent.click(expandBtn);

            expect(screen.getByTestId('search-expanded')).toBeInTheDocument();
            expect(screen.getByTestId('toolbar-search-input')).toBeInTheDocument();
        });

        it('should hide search button when showSearch is false', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} showSearch={false} />);

            expect(screen.queryByTestId('expand-search-btn')).not.toBeInTheDocument();
        });

        it('should be disabled when searchDisabled is true', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} searchDisabled={true} />);

            const expandBtn = screen.getByTestId('expand-search-btn');
            expect(expandBtn).toBeDisabled();
        });
    });

    describe('Search Input - Expanded State', () => {
        it('should show search input when defaultExpanded is true', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} defaultExpanded={true} />);

            expect(screen.getByTestId('search-expanded')).toBeInTheDocument();
            expect(screen.getByTestId('toolbar-search-input')).toBeInTheDocument();
        });

        it('should render with custom placeholder', () => {
            render(
                <ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} defaultExpanded={true} searchPlaceholder='Filter items...' />,
            );

            const input = screen.getByTestId('toolbar-search-input');
            expect(input).toHaveAttribute('placeholder', 'Filter items...');
        });

        it('should call onSearchChange when typing', async () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} defaultExpanded={true} />);

            const input = screen.getByTestId('toolbar-search-input');
            await userEvent.type(input, 'test');

            expect(mockOnSearchChange).toHaveBeenCalledTimes(4); // Once for each character
            expect(mockOnSearchChange).toHaveBeenLastCalledWith('test');
        });

        it('should collapse search and clear value when X button is clicked', async () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} defaultExpanded={true} searchValue='test' />);

            const collapseBtn = screen.getByTestId('collapse-search-btn');
            await userEvent.click(collapseBtn);

            expect(screen.queryByTestId('search-expanded')).not.toBeInTheDocument();
            expect(screen.getByTestId('expand-search-btn')).toBeInTheDocument();
            expect(mockOnSearchChange).toHaveBeenCalledWith('');
        });

        it('should collapse search when Escape key is pressed', async () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} defaultExpanded={true} />);

            const input = screen.getByTestId('toolbar-search-input');
            await userEvent.type(input, 'test');
            fireEvent.keyDown(input, { key: 'Escape' });

            await waitFor(() => {
                expect(screen.queryByTestId('search-expanded')).not.toBeInTheDocument();
            });
            expect(mockOnSearchChange).toHaveBeenLastCalledWith('');
        });

        it('should display initial search value', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} defaultExpanded={true} searchValue='initial value' />);

            const input = screen.getByTestId('toolbar-search-input');
            expect(input).toHaveValue('initial value');
        });

        it('should show escape hint when search has value', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} defaultExpanded={true} searchValue='test' />);

            expect(screen.getByText('Press Escape to clear')).toBeInTheDocument();
        });
    });

    describe('Custom Styling', () => {
        it('should apply custom className', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} className='custom-toolbar-class' />);

            const group = screen.getByTestId('toolbar-left-group');
            expect(group).toHaveClass('custom-toolbar-class');
        });
    });

    describe('Combined Functionality', () => {
        it('should render both refresh and search buttons', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} />);

            expect(screen.getByTestId('toolbar-refresh-btn')).toBeInTheDocument();
            expect(screen.getByTestId('expand-search-btn')).toBeInTheDocument();
        });

        it('should allow refresh while search is expanded', async () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} defaultExpanded={true} />);

            const refreshBtn = screen.getByTestId('toolbar-refresh-btn');
            await userEvent.click(refreshBtn);

            expect(mockOnRefresh).toHaveBeenCalledTimes(1);
            expect(screen.getByTestId('search-expanded')).toBeInTheDocument();
        });
    });

    describe('Filter Panel Integration', () => {
        it('should render filter panel when provided', () => {
            const filterPanel = <div data-testid='mock-filter-panel'>Filter Panel</div>;
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} filterPanel={filterPanel} />);

            expect(screen.getByTestId('mock-filter-panel')).toBeInTheDocument();
            expect(screen.getByText('Filter Panel')).toBeInTheDocument();
        });

        it('should not render filter panel when not provided', () => {
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} />);

            expect(screen.queryByTestId('mock-filter-panel')).not.toBeInTheDocument();
        });

        it('should render filter panel alongside refresh and search', () => {
            const filterPanel = <div data-testid='mock-filter-panel'>Filters</div>;
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} filterPanel={filterPanel} />);

            expect(screen.getByTestId('toolbar-refresh-btn')).toBeInTheDocument();
            expect(screen.getByTestId('expand-search-btn')).toBeInTheDocument();
            expect(screen.getByTestId('mock-filter-panel')).toBeInTheDocument();
        });

        it('should render filter panel with search expanded', async () => {
            const filterPanel = <button data-testid='mock-filter-btn'>Filter</button>;
            render(<ToolbarLeftGroup onRefresh={mockOnRefresh} onSearchChange={mockOnSearchChange} defaultExpanded={true} filterPanel={filterPanel} />);

            expect(screen.getByTestId('search-expanded')).toBeInTheDocument();
            expect(screen.getByTestId('mock-filter-btn')).toBeInTheDocument();
        });
    });
});
