import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export const PAGE_SIZE_OPTIONS = [50, 100, 200, 500] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

interface PaginationControlsProps {
    /** Current page number (1-indexed) */
    currentPage: number;
    /** Number of items per page */
    pageSize: PageSize;
    /** Total count of items displayed on current page */
    currentPageItemCount: number;
    /** Whether there are more items to fetch */
    hasNextPage: boolean;
    /** Whether we're on the first page */
    hasPreviousPage: boolean;
    /** Whether data is being loaded */
    isLoading?: boolean;
    /** Callback when navigating to previous page */
    onPreviousPage: () => void;
    /** Callback when navigating to next page */
    onNextPage: () => void;
    /** Callback when page size changes */
    onPageSizeChange: (size: PageSize) => void;
}

export function PaginationControls({
    currentPage,
    pageSize,
    currentPageItemCount,
    hasNextPage,
    hasPreviousPage,
    isLoading = false,
    onPreviousPage,
    onNextPage,
    onPageSizeChange,
}: PaginationControlsProps) {
    // Calculate display range
    const startItem = (currentPage - 1) * pageSize + 1;
    const endItem = startItem + currentPageItemCount - 1;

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
                        {hasNextPage && <span> (more available)</span>}
                    </>
                ) : (
                    <span>No items</span>
                )}
            </div>

            {/* Navigation buttons */}
            <div className='flex items-center gap-2'>
                <Button variant='outline' size='sm' onClick={onPreviousPage} disabled={!hasPreviousPage || isLoading} data-testid='pagination-prev'>
                    <ChevronLeft className='size-4' />
                    Previous
                </Button>
                <span className='text-sm text-muted-foreground' data-testid='page-number'>
                    Page {currentPage}
                </span>
                <Button variant='outline' size='sm' onClick={onNextPage} disabled={!hasNextPage || isLoading} data-testid='pagination-next'>
                    Next
                    <ChevronRight className='size-4' />
                </Button>
            </div>
        </div>
    );
}
