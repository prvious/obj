/**
 * Represents a page number or an ellipsis marker in the pagination display
 */
export type PageItem = number | 'ellipsis';

export interface GeneratePageNumbersOptions {
    /** Current active page (1-indexed) */
    currentPage: number;
    /** Total number of pages */
    totalPages: number;
    /** Number of sibling pages to show on each side of the current page */
    siblingCount?: number;
}

/**
 * Generates an array of page numbers with ellipsis markers for pagination display.
 *
 * The algorithm ensures:
 * - First and last pages are always visible
 * - Current page and its siblings are always visible
 * - Ellipsis is used to represent hidden page ranges
 * - Minimum clutter with smart ellipsis placement
 *
 * @example
 * // With 10 total pages and current page 5:
 * generatePageNumbers({ currentPage: 5, totalPages: 10 })
 * // Returns: [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]
 *
 * @example
 * // With 5 total pages (small range, no ellipsis needed):
 * generatePageNumbers({ currentPage: 3, totalPages: 5 })
 * // Returns: [1, 2, 3, 4, 5]
 */
export function generatePageNumbers({ currentPage, totalPages, siblingCount = 1 }: GeneratePageNumbersOptions): PageItem[] {
    // Handle edge cases
    if (totalPages <= 0) {
        return [];
    }

    if (totalPages === 1) {
        return [1];
    }

    // Ensure currentPage is within valid bounds
    const validCurrentPage = Math.max(1, Math.min(currentPage, totalPages));

    // Calculate the range of sibling pages around the current page
    const leftSiblingIndex = Math.max(validCurrentPage - siblingCount, 1);
    const rightSiblingIndex = Math.min(validCurrentPage + siblingCount, totalPages);

    // Determine if we need ellipsis on either side
    // We show ellipsis if there are more than 1 hidden pages between boundaries
    const shouldShowLeftEllipsis = leftSiblingIndex > 2;
    const shouldShowRightEllipsis = rightSiblingIndex < totalPages - 1;

    // Build the page numbers array
    const items: PageItem[] = [];

    // Always add the first page
    items.push(1);

    // Add left ellipsis or page 2 if applicable
    if (shouldShowLeftEllipsis) {
        items.push('ellipsis');
    } else if (leftSiblingIndex > 1) {
        // No ellipsis needed, but there are pages between 1 and left sibling
        // Add all pages from 2 to leftSiblingIndex - 1
        for (let i = 2; i < leftSiblingIndex; i++) {
            items.push(i);
        }
    }

    // Add the sibling range (including current page)
    for (let i = leftSiblingIndex; i <= rightSiblingIndex; i++) {
        // Skip if we already added page 1
        if (i !== 1 && i !== totalPages) {
            items.push(i);
        }
    }

    // Add right ellipsis or remaining pages if applicable
    if (shouldShowRightEllipsis) {
        items.push('ellipsis');
    } else if (rightSiblingIndex < totalPages - 1) {
        // No ellipsis needed, but there are pages between right sibling and last page
        // Add all pages from rightSiblingIndex + 1 to totalPages - 1
        for (let i = rightSiblingIndex + 1; i < totalPages; i++) {
            items.push(i);
        }
    }

    // Always add the last page (if not already added)
    if (totalPages > 1) {
        items.push(totalPages);
    }

    return items;
}

/**
 * Type guard to check if a PageItem is a page number
 */
export function isPageNumber(item: PageItem): item is number {
    return typeof item === 'number';
}

/**
 * Type guard to check if a PageItem is an ellipsis
 */
export function isEllipsis(item: PageItem): item is 'ellipsis' {
    return item === 'ellipsis';
}
