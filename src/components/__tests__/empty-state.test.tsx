/**
 * Empty State Component Unit Tests
 *
 * Tests for the EmptyState and CompactEmptyState components.
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Database, Search } from 'lucide-react';
import { EmptyState, CompactEmptyState } from '../empty-state';

describe('EmptyState Component', () => {
    describe('Default Variant', () => {
        it('should render with default props', () => {
            render(<EmptyState />);

            expect(screen.getByText('No items found')).toBeInTheDocument();
            expect(screen.getByText('There are no items to display here.')).toBeInTheDocument();
        });

        it('should render with custom title and description', () => {
            render(<EmptyState title='Custom Title' description='Custom description text' />);

            expect(screen.getByText('Custom Title')).toBeInTheDocument();
            expect(screen.getByText('Custom description text')).toBeInTheDocument();
        });

        it('should apply custom className', () => {
            render(<EmptyState className='custom-class' data-testid='empty-state' />);

            const element = screen.getByTestId('empty-state');
            expect(element).toHaveClass('custom-class');
        });

        it('should render with custom data-testid', () => {
            render(<EmptyState data-testid='custom-empty-state' />);

            expect(screen.getByTestId('custom-empty-state')).toBeInTheDocument();
        });
    });

    describe('No Connections Variant', () => {
        it('should render no-connections variant with default content', () => {
            render(<EmptyState variant='no-connections' />);

            expect(screen.getByText('No connections yet')).toBeInTheDocument();
            expect(screen.getByText(/Connect to your S3-compatible storage/)).toBeInTheDocument();
        });

        it('should render tips for no-connections variant', () => {
            render(<EmptyState variant='no-connections' />);

            expect(screen.getByText('Quick tips')).toBeInTheDocument();
            expect(screen.getByText(/Supports AWS S3, MinIO, Wasabi/)).toBeInTheDocument();
            expect(screen.getByText(/credentials are stored securely/)).toBeInTheDocument();
        });

        it('should render action button when provided', () => {
            const handleClick = vi.fn();
            render(<EmptyState variant='no-connections' action={{ label: 'Add Connection', onClick: handleClick }} />);

            const button = screen.getByTestId('empty-state-primary-action');
            expect(button).toBeInTheDocument();
            expect(button).toHaveTextContent('Add Connection');

            fireEvent.click(button);
            expect(handleClick).toHaveBeenCalledTimes(1);
        });
    });

    describe('No Buckets Variant', () => {
        it('should render no-buckets variant with default content', () => {
            render(<EmptyState variant='no-buckets' />);

            expect(screen.getByText('No buckets found')).toBeInTheDocument();
            expect(screen.getByText(/This connection has no buckets yet/)).toBeInTheDocument();
        });

        it('should render tips for no-buckets variant', () => {
            render(<EmptyState variant='no-buckets' />);

            expect(screen.getByText('Quick tips')).toBeInTheDocument();
            expect(screen.getByText(/Buckets are containers/)).toBeInTheDocument();
        });

        it('should render action button for bucket creation', () => {
            const handleClick = vi.fn();
            render(<EmptyState variant='no-buckets' action={{ label: 'Create Bucket', onClick: handleClick }} />);

            const button = screen.getByTestId('empty-state-primary-action');
            expect(button).toHaveTextContent('Create Bucket');

            fireEvent.click(button);
            expect(handleClick).toHaveBeenCalledTimes(1);
        });
    });

    describe('Empty Folder Variant', () => {
        it('should render empty-folder variant with default content', () => {
            render(<EmptyState variant='empty-folder' />);

            expect(screen.getByText('This folder is empty')).toBeInTheDocument();
            expect(screen.getByText(/Upload files or create a new folder/)).toBeInTheDocument();
        });

        it('should render tips for empty-folder variant', () => {
            render(<EmptyState variant='empty-folder' />);

            expect(screen.getByText('Quick tips')).toBeInTheDocument();
            expect(screen.getByText(/Drag and drop files/)).toBeInTheDocument();
        });
    });

    describe('No Results Variant', () => {
        it('should render no-results variant with default content', () => {
            render(<EmptyState variant='no-results' />);

            expect(screen.getByText('No matches found')).toBeInTheDocument();
            expect(screen.getByText(/search or filter didn't match/)).toBeInTheDocument();
        });

        it('should render tips for no-results variant', () => {
            render(<EmptyState variant='no-results' />);

            expect(screen.getByText('Quick tips')).toBeInTheDocument();
            expect(screen.getByText(/Check for typos/)).toBeInTheDocument();
        });

        it('should allow hiding tips by passing empty array', () => {
            render(<EmptyState variant='no-results' tips={[]} />);

            expect(screen.queryByText('Quick tips')).not.toBeInTheDocument();
        });
    });

    describe('Custom Icon', () => {
        it('should render custom icon when provided', () => {
            render(<EmptyState icon={Database} data-testid='custom-icon-state' />);

            // The custom icon should be rendered within the component
            const emptyState = screen.getByTestId('custom-icon-state');
            expect(emptyState).toBeInTheDocument();

            // Check that the Database icon is in the DOM
            const iconContainer = emptyState.querySelector('.bg-primary\\/10');
            expect(iconContainer).toBeInTheDocument();
        });
    });

    describe('Action Buttons', () => {
        it('should render primary action button', () => {
            const handlePrimary = vi.fn();
            render(<EmptyState action={{ label: 'Primary Action', onClick: handlePrimary }} />);

            const button = screen.getByTestId('empty-state-primary-action');
            expect(button).toHaveTextContent('Primary Action');

            fireEvent.click(button);
            expect(handlePrimary).toHaveBeenCalledTimes(1);
        });

        it('should render secondary action button', () => {
            const handlePrimary = vi.fn();
            const handleSecondary = vi.fn();
            render(<EmptyState action={{ label: 'Primary', onClick: handlePrimary }} secondaryAction={{ label: 'Secondary', onClick: handleSecondary }} />);

            const secondaryButton = screen.getByTestId('empty-state-secondary-action');
            expect(secondaryButton).toHaveTextContent('Secondary');

            fireEvent.click(secondaryButton);
            expect(handleSecondary).toHaveBeenCalledTimes(1);
        });

        it('should support action button variants', () => {
            const handleClick = vi.fn();
            render(<EmptyState action={{ label: 'Outline Button', onClick: handleClick, variant: 'outline' }} />);

            const button = screen.getByTestId('empty-state-primary-action');
            expect(button).toBeInTheDocument();
        });

        it('should support custom action icons', () => {
            const handleClick = vi.fn();
            render(<EmptyState action={{ label: 'With Icon', onClick: handleClick, icon: Search }} />);

            const button = screen.getByTestId('empty-state-primary-action');
            expect(button).toBeInTheDocument();
        });
    });

    describe('Custom Tips', () => {
        it('should render custom tips when provided', () => {
            const customTips = ['Custom tip 1', 'Custom tip 2', 'Custom tip 3'];
            render(<EmptyState tips={customTips} />);

            expect(screen.getByText('Quick tips')).toBeInTheDocument();
            expect(screen.getByText('Custom tip 1')).toBeInTheDocument();
            expect(screen.getByText('Custom tip 2')).toBeInTheDocument();
            expect(screen.getByText('Custom tip 3')).toBeInTheDocument();
        });

        it('should render numbered tips', () => {
            render(<EmptyState variant='no-connections' />);

            // Check that numbered tips are rendered
            const tipsList = screen.getByText('Quick tips').closest('div');
            expect(tipsList).toBeInTheDocument();
        });
    });

    describe('Children', () => {
        it('should render custom children', () => {
            render(
                <EmptyState>
                    <div data-testid='custom-child'>Custom content</div>
                </EmptyState>,
            );

            expect(screen.getByTestId('custom-child')).toBeInTheDocument();
            expect(screen.getByText('Custom content')).toBeInTheDocument();
        });
    });

    describe('SVG Illustrations', () => {
        it('should render illustration for no-connections variant', () => {
            const { container } = render(<EmptyState variant='no-connections' />);

            const svg = container.querySelector('svg');
            expect(svg).toBeInTheDocument();
        });

        it('should render illustration for no-buckets variant', () => {
            const { container } = render(<EmptyState variant='no-buckets' />);

            const svg = container.querySelector('svg');
            expect(svg).toBeInTheDocument();
        });

        it('should render illustration for empty-folder variant', () => {
            const { container } = render(<EmptyState variant='empty-folder' />);

            const svg = container.querySelector('svg');
            expect(svg).toBeInTheDocument();
        });

        it('should render illustration for no-results variant', () => {
            const { container } = render(<EmptyState variant='no-results' />);

            const svg = container.querySelector('svg');
            expect(svg).toBeInTheDocument();
        });
    });
});

describe('CompactEmptyState Component', () => {
    describe('Empty Variant', () => {
        it('should render empty variant with default message', () => {
            render(<CompactEmptyState />);

            expect(screen.getByText('This folder is empty')).toBeInTheDocument();
        });

        it('should render empty variant with custom message', () => {
            render(<CompactEmptyState message='No files here' />);

            expect(screen.getByText('No files here')).toBeInTheDocument();
        });
    });

    describe('Search Variant', () => {
        it('should render search variant with default message', () => {
            render(<CompactEmptyState variant='search' />);

            expect(screen.getByText('No items match your search')).toBeInTheDocument();
        });

        it('should render search variant with custom message', () => {
            render(<CompactEmptyState variant='search' message='No results for your query' />);

            expect(screen.getByText('No results for your query')).toBeInTheDocument();
        });
    });

    describe('Styling', () => {
        it('should apply custom className', () => {
            render(<CompactEmptyState className='custom-compact-class' data-testid='compact-empty' />);

            const element = screen.getByTestId('compact-empty');
            expect(element).toHaveClass('custom-compact-class');
        });
    });

    describe('Icon Rendering', () => {
        it('should render FolderOpen icon for empty variant', () => {
            const { container } = render(<CompactEmptyState variant='empty' />);

            const svg = container.querySelector('svg');
            expect(svg).toBeInTheDocument();
        });

        it('should render Search icon for search variant', () => {
            const { container } = render(<CompactEmptyState variant='search' />);

            const svg = container.querySelector('svg');
            expect(svg).toBeInTheDocument();
        });
    });
});
