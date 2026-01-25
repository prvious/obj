import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from '@/components/ui/pagination';
import { generatePageNumbers, isPageNumber } from '@/lib/pagination';

export const PAGE_SIZE_OPTIONS = [50, 100, 200, 500] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

interface PaginationControlsProps {
    /** Current page number (1-indexed) */
    currentPage: number;
    /** Number of items per page */
    pageSize: PageSize;
    /** Total count of items displayed on current page */
    currentPageItemCount: number;
    /** Whether there are more items to fetch (used when totalItems is not available) */
    hasNextPage?: boolean;
    /** Whether we're on the first page (used when totalItems is not available) */
    hasPreviousPage?: boolean;
    /** Total number of items across all pages (optional - enables "Page X of Y" display and page number buttons) */
    totalItems?: number;
    /** Whether data is being loaded */
    isLoading?: boolean;
    /** Callback when navigating to previous page */
    onPreviousPage: () => void;
    /** Callback when navigating to next page */
    onNextPage: () => void;
    /** Callback when page size changes */
    onPageSizeChange: (size: PageSize) => void;
    /** Callback when navigating to a specific page (optional - required for page number buttons) */
    onPageChange?: (page: number) => void;
}

export function PaginationControls({
    currentPage,
    pageSize,
    currentPageItemCount,
    hasNextPage,
    hasPreviousPage,
    totalItems,
    isLoading = false,
    onPreviousPage,
    onNextPage,
    onPageSizeChange,
    onPageChange,
}: PaginationControlsProps) {
    // Calculate total pages when totalItems is provided
    const totalPages = totalItems !== undefined ? Math.ceil(totalItems / pageSize) : undefined;

    // Calculate display range
    const startItem = (currentPage - 1) * pageSize + 1;
    const endItem = totalItems !== undefined ? Math.min(startItem + currentPageItemCount - 1, totalItems) : startItem + currentPageItemCount - 1;

    // Determine navigation state - use calculated values when totalItems is available,
    // otherwise fall back to explicit props (for cursor-based pagination like S3)
    const canGoNext = totalPages !== undefined ? currentPage < totalPages : (hasNextPage ?? false);
    const canGoPrevious = totalPages !== undefined ? currentPage > 1 : (hasPreviousPage ?? currentPage > 1);

    // Generate page numbers for display when totalPages is available and onPageChange is provided
    const pageItems = totalPages !== undefined && onPageChange ? generatePageNumbers({ currentPage, totalPages }) : [];

    return (
        <div className='flex items-center justify-between border-t px-4 py-3' data-testid='pagination-controls'>
            {/* Page size selector */}
            <div className='flex items-center gap-2'>
                <span className='text-sm text-muted-foreground'>Items per page:</span>
                <Select value={pageSize} onValueChange={(value) => onPageSizeChange(value as unknown as PageSize)} disabled={isLoading}>
                    <SelectTrigger className='w-20' data-testid='page-size-selector'>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {PAGE_SIZE_OPTIONS.map((size) => (
                            <SelectItem key={size} value={size}>
                                {size}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {/* Current position display */}
            <div className='text-sm text-muted-foreground' data-testid='pagination-info'>
                {currentPageItemCount > 0 ? (
                    <>
                        Showing <span className='font-medium'>{startItem}</span>-<span className='font-medium'>{endItem}</span>
                        {totalItems !== undefined ? (
                            <span>
                                {' '}
                                of <span className='font-medium'>{totalItems}</span>
                            </span>
                        ) : (
                            canGoNext && <span> (more available)</span>
                        )}
                    </>
                ) : (
                    <span>No items</span>
                )}
            </div>

            {/* Navigation using shadcn Pagination */}
            <Pagination className='mx-0 w-auto'>
                <PaginationContent>
                    {/* Previous Button */}
                    <PaginationItem>
                        <Button
                            variant='ghost'
                            size='sm'
                            onClick={onPreviousPage}
                            disabled={!canGoPrevious || isLoading}
                            data-testid='pagination-prev'
                            aria-label='Go to previous page'
                            className='pl-1.5'
                        >
                            <ChevronLeftIcon className='size-4' />
                            <span className='hidden sm:inline'>Previous</span>
                        </Button>
                    </PaginationItem>

                    {/* Page Numbers (when totalPages is available and onPageChange is provided) */}
                    {pageItems.map((item, index) => (
                        <PaginationItem key={isPageNumber(item) ? item : `ellipsis-${index}`}>
                            {isPageNumber(item) ? (
                                <Button
                                    variant={item === currentPage ? 'outline' : 'ghost'}
                                    size='icon-sm'
                                    onClick={() => onPageChange?.(item)}
                                    disabled={isLoading}
                                    aria-label={`Go to page ${item}`}
                                    aria-current={item === currentPage ? 'page' : undefined}
                                    data-testid={`pagination-page-${item}`}
                                >
                                    {item}
                                </Button>
                            ) : (
                                <PaginationEllipsis />
                            )}
                        </PaginationItem>
                    ))}

                    {/* Page indicator for cursor-based pagination (no page numbers) */}
                    {pageItems.length === 0 && (
                        <PaginationItem>
                            <span className='px-2 text-sm text-muted-foreground' data-testid='page-number'>
                                Page {currentPage}
                                {totalPages !== undefined && ` of ${totalPages}`}
                            </span>
                        </PaginationItem>
                    )}

                    {/* Next Button */}
                    <PaginationItem>
                        <Button
                            variant='ghost'
                            size='sm'
                            onClick={onNextPage}
                            disabled={!canGoNext || isLoading}
                            data-testid='pagination-next'
                            aria-label='Go to next page'
                            className='pr-1.5'
                        >
                            <span className='hidden sm:inline'>Next</span>
                            <ChevronRightIcon className='size-4' />
                        </Button>
                    </PaginationItem>
                </PaginationContent>
            </Pagination>
        </div>
    );
}
