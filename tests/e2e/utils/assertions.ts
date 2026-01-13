/**
 * E2E Test Assertions
 *
 * Custom assertion helpers for E2E testing with WebdriverIO.
 * These provide more descriptive error messages and common assertion patterns.
 */

/// <reference types="@wdio/types" />

import type { Browser } from 'webdriverio';
import { APP, TOAST } from './selectors';
import { DEFAULT_CONFIG, waitForElement } from './tauri-driver';

// ============================================================================
// Application Assertions
// ============================================================================

/**
 * Assert that the Tauri application has launched successfully
 *
 * This checks that:
 * 1. The document is fully loaded
 * 2. The root element exists
 * 3. The page title is set
 */
export async function assertAppLaunched(browser: Browser): Promise<void> {
    // Check document ready state
    const readyState = await browser.execute(() => document.readyState);
    if (readyState !== 'complete') {
        throw new Error(`Application not fully loaded. Ready state: ${readyState}`);
    }

    // Check root element exists
    const rootElement = await browser.$(APP.ROOT);
    const rootExists = await rootElement.isExisting();
    if (!rootExists) {
        throw new Error('Application root element not found');
    }

    // Check title is set (not empty)
    const title = await browser.getTitle();
    if (!title) {
        throw new Error('Application title is not set');
    }

    console.log(`Application launched successfully. Title: "${title}"`);
}

// ============================================================================
// Element Assertions
// ============================================================================

/**
 * Assert that an element is visible on the page
 */
export async function assertElementVisible(browser: Browser, selector: string, message?: string): Promise<void> {
    const element = await browser.$(selector);
    const isDisplayed = await element.isDisplayed().catch(() => false);

    if (!isDisplayed) {
        throw new Error(message || `Element "${selector}" is not visible`);
    }
}

/**
 * Assert that an element is NOT visible on the page
 */
export async function assertElementNotVisible(browser: Browser, selector: string, message?: string): Promise<void> {
    const element = await browser.$(selector);
    const exists = await element.isExisting();

    if (exists) {
        const isDisplayed = await element.isDisplayed();
        if (isDisplayed) {
            throw new Error(message || `Element "${selector}" should not be visible`);
        }
    }
}

/**
 * Assert that an element contains specific text
 */
export async function assertElementText(
    browser: Browser,
    selector: string,
    expectedText: string,
    options: { exact?: boolean; timeout?: number } = {},
): Promise<void> {
    const { exact = false, timeout = DEFAULT_CONFIG.timeout } = options;

    await browser.waitUntil(
        async () => {
            const element = await browser.$(selector);
            if (!(await element.isExisting())) {
                return false;
            }
            const actualText = await element.getText();
            return exact ? actualText === expectedText : actualText.includes(expectedText);
        },
        {
            timeout,
            timeoutMsg: `Element "${selector}" does not contain text "${expectedText}"`,
        },
    );
}

/**
 * Assert that an input element has a specific value
 */
export async function assertElementValue(browser: Browser, selector: string, expectedValue: string, options: { timeout?: number } = {}): Promise<void> {
    const { timeout = DEFAULT_CONFIG.timeout } = options;

    await browser.waitUntil(
        async () => {
            const element = await browser.$(selector);
            if (!(await element.isExisting())) {
                return false;
            }
            const actualValue = await element.getValue();
            return actualValue === expectedValue;
        },
        {
            timeout,
            timeoutMsg: `Element "${selector}" does not have value "${expectedValue}"`,
        },
    );
}

/**
 * Assert that a specific number of elements match a selector
 */
export async function assertElementCount(browser: Browser, selector: string, expectedCount: number, options: { timeout?: number } = {}): Promise<void> {
    const { timeout = DEFAULT_CONFIG.timeout } = options;

    await browser.waitUntil(
        async () => {
            const elements = await browser.$$(selector);
            return elements.length === expectedCount;
        },
        {
            timeout,
            timeoutMsg: `Expected ${expectedCount} elements matching "${selector}"`,
        },
    );
}

// ============================================================================
// URL & Navigation Assertions
// ============================================================================

/**
 * Assert that the current URL contains a specific string
 */
export async function assertUrlContains(browser: Browser, expectedUrl: string, options: { timeout?: number } = {}): Promise<void> {
    const { timeout = DEFAULT_CONFIG.timeout } = options;

    await browser.waitUntil(
        async () => {
            const url = await browser.getUrl();
            return url.includes(expectedUrl);
        },
        {
            timeout,
            timeoutMsg: `URL does not contain "${expectedUrl}"`,
        },
    );
}

/**
 * Assert that the page title contains a specific string
 */
export async function assertTitleContains(browser: Browser, expectedTitle: string, options: { timeout?: number } = {}): Promise<void> {
    const { timeout = DEFAULT_CONFIG.timeout } = options;

    await browser.waitUntil(
        async () => {
            const title = await browser.getTitle();
            return title.includes(expectedTitle);
        },
        {
            timeout,
            timeoutMsg: `Page title does not contain "${expectedTitle}"`,
        },
    );
}

// ============================================================================
// Toast/Notification Assertions
// ============================================================================

/**
 * Assert that a toast notification is visible with specific type/content
 */
export async function assertToastVisible(
    browser: Browser,
    options: {
        type?: 'success' | 'error' | 'info';
        message?: string;
        timeout?: number;
    } = {},
): Promise<void> {
    const { type, message, timeout = DEFAULT_CONFIG.timeout } = options;

    // Build selector based on type
    let selector = TOAST.ITEM;
    if (type === 'success') selector = TOAST.SUCCESS;
    if (type === 'error') selector = TOAST.ERROR;
    if (type === 'info') selector = TOAST.INFO;

    // Wait for toast to appear
    await waitForElement(browser, selector, timeout);

    // If message is specified, verify it
    if (message) {
        await browser.waitUntil(
            async () => {
                const toast = await browser.$(selector);
                const toastText = await toast.getText();
                return toastText.includes(message);
            },
            {
                timeout,
                timeoutMsg: `Toast does not contain message "${message}"`,
            },
        );
    }
}

// ============================================================================
// Error Assertions
// ============================================================================

/**
 * Assert that no JavaScript errors have occurred
 *
 * NOTE: This requires the browser to support console log retrieval,
 * which may not be fully supported by all WebDriver implementations.
 */
export async function assertNoErrors(browser: Browser): Promise<void> {
    try {
        const logs = await browser.getLogs('browser');
        const errors = logs.filter((log) => log.level === 'SEVERE');

        if (errors.length > 0) {
            const errorMessages = errors.map((e) => e.message).join('\n');
            throw new Error(`JavaScript errors found:\n${errorMessages}`);
        }
    } catch (error) {
        // getLogs may not be supported by tauri-driver/WebKitWebDriver
        // In that case, we just skip this check
        if (error instanceof Error && error.message.includes('not supported')) {
            console.warn('Browser logs not available - skipping error check');
            return;
        }
        throw error;
    }
}

// ============================================================================
// Compound Assertions
// ============================================================================

/**
 * Assert that a form field has validation error
 */
export async function assertFieldHasError(browser: Browser, fieldSelector: string, errorMessage?: string): Promise<void> {
    // Check for aria-invalid attribute
    const field = await browser.$(fieldSelector);
    const ariaInvalid = await field.getAttribute('aria-invalid');

    if (ariaInvalid !== 'true') {
        throw new Error(`Field "${fieldSelector}" should have validation error`);
    }

    // If error message is specified, look for it nearby
    if (errorMessage) {
        // Look for error message in a sibling or associated element
        const errorId = await field.getAttribute('aria-describedby');
        if (errorId) {
            const errorElement = await browser.$(`#${errorId}`);
            const errorText = await errorElement.getText();
            if (!errorText.includes(errorMessage)) {
                throw new Error(`Field error message "${errorText}" does not match expected "${errorMessage}"`);
            }
        }
    }
}

/**
 * Assert that a list/table has items (is not empty)
 */
export async function assertListNotEmpty(browser: Browser, listSelector: string, itemSelector: string): Promise<void> {
    const list = await browser.$(listSelector);
    const exists = await list.isExisting();

    if (!exists) {
        throw new Error(`List "${listSelector}" does not exist`);
    }

    const items = await browser.$$(`${listSelector} ${itemSelector}`);

    if (items.length === 0) {
        throw new Error(`List "${listSelector}" is empty`);
    }
}

/**
 * Assert that a list/table is empty
 */
export async function assertListEmpty(browser: Browser, listSelector: string, itemSelector: string): Promise<void> {
    const items = await browser.$$(`${listSelector} ${itemSelector}`);

    if (items.length > 0) {
        throw new Error(`List "${listSelector}" should be empty but has ${items.length} items`);
    }
}
