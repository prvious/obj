/**
 * E2E Test Utilities Index
 *
 * Re-exports all utility functions and types for E2E testing.
 *
 * @example
 * ```ts
 * import {
 *   waitForAppReady,
 *   waitForElement,
 *   CONNECTIONS,
 *   byTestId,
 * } from '../utils';
 * ```
 */

/// <reference types="@wdio/types" />

// Re-export webdriverio types for convenience
export type { Browser, Element } from 'webdriverio';

// Tauri driver utilities
export {
    // Configuration
    DEFAULT_CONFIG,
    type TauriDriverConfig,

    // Process management
    isTauriDriverInstalled,
    isPortAvailable,
    waitForTauriDriver,
    startTauriDriver,
    stopTauriDriver,
    getTauriDriverProcess,

    // Application helpers
    waitForAppReady,
    waitForElement,
    waitForText,
    getPageTitle,
    getCurrentUrl,

    // Tauri-specific helpers
    executeInWebview,
    isTauriApiAvailable,
    getTauriAppVersion,

    // Test data helpers
    type TestConnection,
    createTestConnection,

    // Utilities
    sleep,
    retry,
    takeScreenshot,
} from './tauri-driver';

// Selectors
export {
    // Page sections
    APP,
    NAV,
    CONNECTIONS,
    CONNECTION_FORM,
    BUCKETS,
    OBJECTS,
    DIALOG,
    TOAST,
    UI,

    // Selector helpers
    byTestId,
    byText,
    byPartialText,
    buttonByText,
    linkByText,
    combine,
    nth,
} from './selectors';

// Assertions
export {
    assertAppLaunched,
    assertElementVisible,
    assertElementNotVisible,
    assertElementText,
    assertElementValue,
    assertElementCount,
    assertUrlContains,
    assertTitleContains,
    assertToastVisible,
    assertNoErrors,
} from './assertions';
