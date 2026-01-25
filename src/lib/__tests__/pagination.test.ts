/**
 * Pagination Utilities Tests
 *
 * Unit tests for the page number generation logic with ellipsis handling.
 */

import { describe, it, expect } from 'vitest';
import { generatePageNumbers, isPageNumber, isEllipsis } from '../pagination';

describe('generatePageNumbers', () => {
    describe('edge cases', () => {
        it('should return empty array for 0 total pages', () => {
            expect(generatePageNumbers({ currentPage: 1, totalPages: 0 })).toEqual([]);
        });

        it('should return empty array for negative total pages', () => {
            expect(generatePageNumbers({ currentPage: 1, totalPages: -5 })).toEqual([]);
        });

        it('should return [1] for single page', () => {
            expect(generatePageNumbers({ currentPage: 1, totalPages: 1 })).toEqual([1]);
        });

        it('should handle currentPage out of bounds (too high)', () => {
            const result = generatePageNumbers({ currentPage: 100, totalPages: 5 });
            // Should treat as if currentPage is 5 (clamped to max)
            expect(result).toContain(5);
            expect(result[result.length - 1]).toBe(5);
        });

        it('should handle currentPage out of bounds (too low)', () => {
            const result = generatePageNumbers({ currentPage: 0, totalPages: 5 });
            // Should treat as if currentPage is 1 (clamped to min)
            expect(result[0]).toBe(1);
        });
    });

    describe('small page ranges (no ellipsis needed)', () => {
        it('should show all pages for 2 total pages', () => {
            expect(generatePageNumbers({ currentPage: 1, totalPages: 2 })).toEqual([1, 2]);
            expect(generatePageNumbers({ currentPage: 2, totalPages: 2 })).toEqual([1, 2]);
        });

        it('should show all pages for 3 total pages', () => {
            expect(generatePageNumbers({ currentPage: 1, totalPages: 3 })).toEqual([1, 2, 3]);
            expect(generatePageNumbers({ currentPage: 2, totalPages: 3 })).toEqual([1, 2, 3]);
            expect(generatePageNumbers({ currentPage: 3, totalPages: 3 })).toEqual([1, 2, 3]);
        });

        it('should show all pages for 5 total pages with default siblingCount', () => {
            expect(generatePageNumbers({ currentPage: 3, totalPages: 5 })).toEqual([1, 2, 3, 4, 5]);
        });
    });

    describe('large page ranges with ellipsis', () => {
        it('should show right ellipsis when at the beginning', () => {
            const result = generatePageNumbers({ currentPage: 1, totalPages: 10 });
            expect(result).toEqual([1, 2, 'ellipsis', 10]);
        });

        it('should show left ellipsis when at the end', () => {
            const result = generatePageNumbers({ currentPage: 10, totalPages: 10 });
            expect(result).toEqual([1, 'ellipsis', 9, 10]);
        });

        it('should show both ellipses when in the middle', () => {
            const result = generatePageNumbers({ currentPage: 5, totalPages: 10 });
            expect(result).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
        });

        it('should not show left ellipsis when close to start', () => {
            const result = generatePageNumbers({ currentPage: 3, totalPages: 10 });
            expect(result).toEqual([1, 2, 3, 4, 'ellipsis', 10]);
        });

        it('should not show right ellipsis when close to end', () => {
            const result = generatePageNumbers({ currentPage: 8, totalPages: 10 });
            expect(result).toEqual([1, 'ellipsis', 7, 8, 9, 10]);
        });
    });

    describe('custom siblingCount', () => {
        it('should show more siblings with siblingCount=2', () => {
            const result = generatePageNumbers({ currentPage: 10, totalPages: 20, siblingCount: 2 });
            expect(result).toEqual([1, 'ellipsis', 8, 9, 10, 11, 12, 'ellipsis', 20]);
        });

        it('should show fewer siblings with siblingCount=0', () => {
            const result = generatePageNumbers({ currentPage: 5, totalPages: 10, siblingCount: 0 });
            expect(result).toEqual([1, 'ellipsis', 5, 'ellipsis', 10]);
        });

        it('should handle large siblingCount gracefully', () => {
            // With siblingCount=10, all pages should be visible for totalPages=10
            const result = generatePageNumbers({ currentPage: 5, totalPages: 10, siblingCount: 10 });
            expect(result).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        });
    });

    describe('consistency checks', () => {
        it('should always include first page', () => {
            for (let i = 1; i <= 20; i++) {
                const result = generatePageNumbers({ currentPage: i, totalPages: 20 });
                expect(result[0]).toBe(1);
            }
        });

        it('should always include last page', () => {
            for (let i = 1; i <= 20; i++) {
                const result = generatePageNumbers({ currentPage: i, totalPages: 20 });
                expect(result[result.length - 1]).toBe(20);
            }
        });

        it('should never have consecutive ellipses', () => {
            for (let totalPages = 1; totalPages <= 30; totalPages++) {
                for (let currentPage = 1; currentPage <= totalPages; currentPage++) {
                    const result = generatePageNumbers({ currentPage, totalPages });
                    for (let i = 0; i < result.length - 1; i++) {
                        if (result[i] === 'ellipsis') {
                            expect(result[i + 1]).not.toBe('ellipsis');
                        }
                    }
                }
            }
        });

        it('should have page numbers in ascending order (excluding ellipsis)', () => {
            for (let totalPages = 1; totalPages <= 20; totalPages++) {
                for (let currentPage = 1; currentPage <= totalPages; currentPage++) {
                    const result = generatePageNumbers({ currentPage, totalPages });
                    const numbers = result.filter(isPageNumber);
                    for (let i = 0; i < numbers.length - 1; i++) {
                        expect(numbers[i]).toBeLessThan(numbers[i + 1]);
                    }
                }
            }
        });
    });
});

describe('isPageNumber', () => {
    it('should return true for numbers', () => {
        expect(isPageNumber(1)).toBe(true);
        expect(isPageNumber(5)).toBe(true);
        expect(isPageNumber(100)).toBe(true);
    });

    it('should return false for ellipsis', () => {
        expect(isPageNumber('ellipsis')).toBe(false);
    });
});

describe('isEllipsis', () => {
    it('should return true for ellipsis', () => {
        expect(isEllipsis('ellipsis')).toBe(true);
    });

    it('should return false for numbers', () => {
        expect(isEllipsis(1)).toBe(false);
        expect(isEllipsis(5)).toBe(false);
    });
});
