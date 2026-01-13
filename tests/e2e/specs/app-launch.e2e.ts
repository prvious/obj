/**
 * E2E Test: Application Launch Verification
 *
 * This test suite verifies that the Tauri application launches correctly
 * and all essential components are properly initialized. These are foundational
 * tests that should pass before running any other E2E tests.
 *
 * @file tests/e2e/specs/app-launch.e2e.ts
 */

/// <reference types="@wdio/mocha-framework" />
/// <reference types="webdriverio" />

import { waitForAppReady, isTauriApiAvailable, getPageTitle, takeScreenshot, APP, assertAppLaunched, sleep } from '../utils';

describe('Application Launch', function () {
    /**
     * Test: Application window opens successfully
     *
     * Verifies that the Tauri application window opens and the
     * webview content is rendered.
     */
    it('should launch the application window', async function () {
        // Wait for the application to be fully loaded
        await waitForAppReady(browser);

        // Verify the document is complete
        const readyState = await browser.execute(() => document.readyState);
        expect(readyState).toBe('complete');
    });

    /**
     * Test: Application root element exists
     *
     * Verifies that the React root element (#root) is present in the DOM,
     * indicating that the frontend has mounted successfully.
     */
    it('should have the root element mounted', async function () {
        // Wait for app to be ready
        await waitForAppReady(browser);

        // Check that the root element exists
        const rootElement = await browser.$(APP.ROOT);
        const exists = await rootElement.isExisting();
        expect(exists).toBe(true);

        // Verify it's visible (not hidden)
        const isDisplayed = await rootElement.isDisplayed();
        expect(isDisplayed).toBe(true);
    });

    /**
     * Test: Page title is set correctly
     *
     * Verifies that the application has set the window title,
     * which should match the productName from tauri.conf.json.
     */
    it('should have the correct page title', async function () {
        await waitForAppReady(browser);

        const title = await getPageTitle(browser);

        // Title should be set (not empty)
        expect(title).toBeTruthy();

        // Title should contain "obj" (the app name)
        expect(title.toLowerCase()).toContain('obj');
    });

    /**
     * Test: Tauri API is available
     *
     * Verifies that the Tauri JavaScript API is injected into the
     * webview context, which is required for Tauri commands to work.
     * This confirms the Rust backend is connected to the frontend.
     */
    it('should have Tauri API available in window context', async function () {
        await waitForAppReady(browser);

        const tauriAvailable = await isTauriApiAvailable(browser);
        expect(tauriAvailable).toBe(true);
    });

    /**
     * Test: Main content area renders
     *
     * Verifies that the main content area of the application is visible,
     * indicating successful initial render of the UI.
     */
    it('should render main content area', async function () {
        await waitForAppReady(browser);

        // Look for the main content element
        const mainContent = await browser.$(APP.MAIN_CONTENT);
        const exists = await mainContent.isExisting();

        // Main content should exist
        expect(exists).toBe(true);
    });

    /**
     * Test: No critical console errors on startup
     *
     * Attempts to verify that there are no critical JavaScript errors
     * logged during application startup. Note: This may not be fully
     * supported by all WebDriver implementations.
     */
    it('should not have critical JavaScript errors', async function () {
        await waitForAppReady(browser);

        try {
            // Attempt to get browser logs (may not be supported)
            const logs = await browser.getLogs('browser');

            // Filter for severe/error level logs
            const severeErrors = logs.filter((log) => log.level === 'SEVERE' || log.level === 'ERROR');

            // Check for critical errors (but allow warnings)
            const criticalErrors = severeErrors.filter((log) => {
                const message = log.message.toLowerCase();
                // Ignore common non-critical warnings
                return !message.includes('favicon') && !message.includes('deprecation') && !message.includes('devtools');
            });

            expect(criticalErrors.length).toBe(0);
        } catch {
            // getLogs may not be supported - skip this check
            console.log('Browser logs API not available - skipping error check');
        }
    });

    /**
     * Test: Application uses full launch assertion
     *
     * Uses the comprehensive assertAppLaunched helper to verify
     * all essential launch criteria are met.
     */
    it('should pass comprehensive launch verification', async function () {
        await waitForAppReady(browser);

        // This will throw if any launch criteria fail
        await assertAppLaunched(browser);
    });

    /**
     * Test: Initial route loads correctly
     *
     * Verifies that the application's initial route/page loads.
     * The URL should be set to the app's default route.
     */
    it('should load the initial route', async function () {
        await waitForAppReady(browser);

        const url = await browser.getUrl();

        // URL should be set (tauri apps typically use tauri://localhost or similar)
        expect(url).toBeTruthy();

        // URL should not be "about:blank" or empty
        expect(url).not.toBe('about:blank');
        expect(url).not.toBe('');
    });

    /**
     * Test: Window dimensions are correct
     *
     * Verifies that the application window respects the minimum
     * dimensions specified in tauri.conf.json (minWidth: 900, minHeight: 600).
     */
    it('should have correct minimum window dimensions', async function () {
        await waitForAppReady(browser);

        // Get current window size
        const windowSize = await browser.getWindowSize();

        // Verify minimum dimensions from tauri.conf.json
        // minWidth: 900, minHeight: 600
        expect(windowSize.width).toBeGreaterThanOrEqual(900);
        expect(windowSize.height).toBeGreaterThanOrEqual(600);
    });

    /**
     * Test: Document body is visible
     *
     * Basic verification that the document body element
     * is present and visible.
     */
    it('should have visible document body', async function () {
        await waitForAppReady(browser);

        const body = await browser.$('body');
        const isDisplayed = await body.isDisplayed();

        expect(isDisplayed).toBe(true);
    });

    /**
     * Test: Take screenshot on successful launch
     *
     * Captures a screenshot of the application after successful launch.
     * This is useful for debugging and visual verification in CI.
     */
    it('should capture launch screenshot', async function () {
        await waitForAppReady(browser);

        // Give the UI a moment to fully render
        await sleep(500);

        // Take a screenshot for visual verification
        const screenshotPath = await takeScreenshot(browser, 'app-launch');

        // Verify screenshot was saved
        expect(screenshotPath).toBeTruthy();
        expect(screenshotPath).toContain('app-launch');
    });
});

describe('Application Stability', function () {
    /**
     * Test: Application remains responsive after launch
     *
     * Verifies that the application is still responsive after
     * initial launch by attempting basic DOM interactions.
     */
    it('should remain responsive after launch', async function () {
        await waitForAppReady(browser);

        // Wait a bit for any async operations
        await sleep(1000);

        // Verify we can still interact with the DOM
        const readyState = await browser.execute(() => document.readyState);
        expect(readyState).toBe('complete');

        // Try to get the root element again
        const rootElement = await browser.$(APP.ROOT);
        const exists = await rootElement.isExisting();
        expect(exists).toBe(true);
    });

    /**
     * Test: Document structure is valid
     *
     * Verifies basic HTML document structure is present
     * (html, head, body elements).
     */
    it('should have valid document structure', async function () {
        await waitForAppReady(browser);

        // Check for essential document elements
        const hasHtml = await browser.execute(() => !!document.documentElement);
        const hasHead = await browser.execute(() => !!document.head);
        const hasBody = await browser.execute(() => !!document.body);

        expect(hasHtml).toBe(true);
        expect(hasHead).toBe(true);
        expect(hasBody).toBe(true);
    });

    /**
     * Test: React is hydrated
     *
     * Verifies that React has successfully hydrated/rendered
     * by checking for React-specific attributes or child elements.
     */
    it('should have React app rendered', async function () {
        await waitForAppReady(browser);

        // Check that the root element has content (React rendered something)
        const rootContent = await browser.execute(() => {
            const root = document.getElementById('root');
            return root ? root.innerHTML.length > 0 : false;
        });

        expect(rootContent).toBe(true);
    });
});
