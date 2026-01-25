/**
 * Playwright Test Fixtures for Pagination Tests
 *
 * This file provides reusable test fixtures for pagination testing.
 * In a full test environment, these would include mock data and
 * API interception for consistent test results.
 */

import { test as base, expect, type Page, type Locator } from '@playwright/test';

/**
 * Helper class for pagination controls interaction
 */
export class PaginationControls {
    private page: Page;
    private container: Locator;

    constructor(page: Page) {
        this.page = page;
        this.container = page.locator('[data-testid="pagination-controls"]');
    }

    /** Wait for pagination controls to be visible */
    async waitForVisible() {
        await expect(this.container).toBeVisible();
    }

    /** Check if pagination controls exist */
    async exists(): Promise<boolean> {
        return (await this.container.count()) > 0;
    }

    /** Get the pagination info text */
    async getInfoText(): Promise<string> {
        const info = this.container.locator('[data-testid="pagination-info"]');
        return (await info.textContent()) ?? '';
    }

    /** Get the previous button */
    get prevButton(): Locator {
        return this.container.locator('[data-testid="pagination-prev"]');
    }

    /** Get the next button */
    get nextButton(): Locator {
        return this.container.locator('[data-testid="pagination-next"]');
    }

    /** Get the page size selector */
    get pageSizeSelector(): Locator {
        return this.container.locator('[data-testid="page-size-selector"]');
    }

    /** Get a specific page number button */
    getPageButton(pageNumber: number): Locator {
        return this.container.locator(`[data-testid="pagination-page-${pageNumber}"]`);
    }

    /** Get the page number indicator (for cursor-based pagination) */
    get pageNumberIndicator(): Locator {
        return this.container.locator('[data-testid="page-number"]');
    }

    /** Get all ellipsis elements */
    get ellipses(): Locator {
        return this.container.locator('[data-slot="pagination-ellipsis"]');
    }

    /** Click next page */
    async goToNextPage() {
        await this.nextButton.click();
    }

    /** Click previous page */
    async goToPreviousPage() {
        await this.prevButton.click();
    }

    /** Click a specific page number */
    async goToPage(pageNumber: number) {
        await this.getPageButton(pageNumber).click();
    }

    /** Change page size */
    async setPageSize(size: 50 | 100 | 200 | 500) {
        await this.pageSizeSelector.click();
        await this.page.locator(`[data-value="${size}"]`).click();
    }

    /** Check if a page button exists */
    async hasPageButton(pageNumber: number): Promise<boolean> {
        return await this.getPageButton(pageNumber).isVisible();
    }

    /** Check if ellipsis is displayed */
    async hasEllipsis(): Promise<boolean> {
        const count = await this.ellipses.count();
        return count > 0;
    }

    /** Get the current page button (the one with aria-current="page") */
    async getCurrentPage(): Promise<number | null> {
        const activeButton = this.container.locator('button[aria-current="page"]');
        if ((await activeButton.count()) === 0) {
            return null;
        }
        const text = await activeButton.textContent();
        return text ? parseInt(text, 10) : null;
    }

    /** Parse pagination info to get item range and total */
    async parseInfo(): Promise<{ start: number; end: number; total?: number } | null> {
        const text = await this.getInfoText();

        // Match "Showing X-Y of Z"
        const fullMatch = text.match(/Showing (\d+)-(\d+) of (\d+)/);
        if (fullMatch) {
            return {
                start: parseInt(fullMatch[1], 10),
                end: parseInt(fullMatch[2], 10),
                total: parseInt(fullMatch[3], 10),
            };
        }

        // Match "Showing X-Y (more available)"
        const cursorMatch = text.match(/Showing (\d+)-(\d+)/);
        if (cursorMatch) {
            return {
                start: parseInt(cursorMatch[1], 10),
                end: parseInt(cursorMatch[2], 10),
            };
        }

        return null;
    }

    /** Calculate total pages based on current info */
    async getTotalPages(pageSize: number = 100): Promise<number | null> {
        const info = await this.parseInfo();
        if (info?.total) {
            return Math.ceil(info.total / pageSize);
        }
        return null;
    }
}

/**
 * Extended test with pagination fixture
 */
export const test = base.extend<{ pagination: PaginationControls }>({
    pagination: async ({ page }, use) => {
        const pagination = new PaginationControls(page);
        await use(pagination);
    },
});

export { expect };
