/**
 * Tauri Driver Utilities for E2E Testing
 *
 * This module provides utilities for running WebdriverIO-based E2E tests
 * with tauri-driver. It includes helpers for managing the tauri-driver process,
 * waiting for the application to be ready, and common testing operations.
 *
 * @see https://v2.tauri.app/develop/tests/webdriver/
 * @see https://webdriver.io/docs/api
 */

/// <reference types="@wdio/types" />

import type { Browser, Element } from 'webdriverio';
import { ChildProcess, spawn, exec } from 'child_process';
import { promisify } from 'util';
import * as net from 'net';

const execAsync = promisify(exec);

// ============================================================================
// Configuration
// ============================================================================

export interface TauriDriverConfig {
    /** Host where tauri-driver is running (default: '127.0.0.1') */
    host: string;
    /** Port for tauri-driver WebDriver server (default: 4444) */
    port: number;
    /** Timeout in ms for waiting operations (default: 30000) */
    timeout: number;
    /** Interval in ms between retry attempts (default: 500) */
    retryInterval: number;
}

export const DEFAULT_CONFIG: TauriDriverConfig = {
    host: process.env.TAURI_DRIVER_HOST || '127.0.0.1',
    port: parseInt(process.env.TAURI_DRIVER_PORT || '4444', 10),
    timeout: parseInt(process.env.TAURI_DRIVER_TIMEOUT || '30000', 10),
    retryInterval: parseInt(process.env.TAURI_DRIVER_RETRY_INTERVAL || '500', 10),
};

// ============================================================================
// Process Management
// ============================================================================

let tauriDriverProcess: ChildProcess | null = null;

/**
 * Check if tauri-driver is available in the system PATH
 */
export async function isTauriDriverInstalled(): Promise<boolean> {
    try {
        await execAsync('which tauri-driver');
        return true;
    } catch {
        return false;
    }
}

/**
 * Check if a port is available (nothing listening on it)
 */
export function isPortAvailable(port: number, host: string = '127.0.0.1'): Promise<boolean> {
    return new Promise((resolve) => {
        const socket = new net.Socket();
        socket.setTimeout(1000);

        socket.on('connect', () => {
            socket.destroy();
            resolve(false); // Port is in use
        });

        socket.on('timeout', () => {
            socket.destroy();
            resolve(true); // Port is available
        });

        socket.on('error', () => {
            socket.destroy();
            resolve(true); // Port is available
        });

        socket.connect(port, host);
    });
}

/**
 * Wait for tauri-driver to be ready and accepting connections
 */
export async function waitForTauriDriver(config: Partial<TauriDriverConfig> = {}): Promise<void> {
    const { host, port, timeout, retryInterval } = { ...DEFAULT_CONFIG, ...config };
    const startTime = Date.now();

    console.log(`Waiting for tauri-driver at ${host}:${port}...`);

    while (Date.now() - startTime < timeout) {
        const available = await isPortAvailable(port, host);
        if (!available) {
            // Port is in use, meaning tauri-driver is likely ready
            console.log(`tauri-driver is ready at ${host}:${port}`);
            return;
        }
        await sleep(retryInterval);
    }

    throw new Error(`Timeout waiting for tauri-driver at ${host}:${port} after ${timeout}ms`);
}

/**
 * Start tauri-driver process locally
 *
 * NOTE: This is typically only used for local development on Linux.
 * In Docker, tauri-driver is started by the container entrypoint.
 */
export async function startTauriDriver(config: Partial<TauriDriverConfig> = {}): Promise<ChildProcess> {
    const { port } = { ...DEFAULT_CONFIG, ...config };

    // Check if tauri-driver is installed
    const installed = await isTauriDriverInstalled();
    if (!installed) {
        throw new Error('tauri-driver not found. Install it with: cargo install tauri-driver');
    }

    // Check if port is available
    const portAvailable = await isPortAvailable(port);
    if (!portAvailable) {
        throw new Error(`Port ${port} is already in use. Stop existing tauri-driver or use different port.`);
    }

    console.log(`Starting tauri-driver on port ${port}...`);

    tauriDriverProcess = spawn('tauri-driver', ['--port', String(port)], {
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: false,
    });

    tauriDriverProcess.stdout?.on('data', (data) => {
        console.log(`[tauri-driver] ${data.toString().trim()}`);
    });

    tauriDriverProcess.stderr?.on('data', (data) => {
        console.error(`[tauri-driver stderr] ${data.toString().trim()}`);
    });

    tauriDriverProcess.on('error', (err) => {
        console.error('Failed to start tauri-driver:', err);
    });

    tauriDriverProcess.on('exit', (code, signal) => {
        console.log(`tauri-driver exited with code ${code}, signal ${signal}`);
        tauriDriverProcess = null;
    });

    // Wait for it to be ready
    await waitForTauriDriver(config);

    return tauriDriverProcess;
}

/**
 * Stop the tauri-driver process if it was started by us
 */
export function stopTauriDriver(): void {
    if (tauriDriverProcess && !tauriDriverProcess.killed) {
        console.log('Stopping tauri-driver...');
        tauriDriverProcess.kill('SIGTERM');
        tauriDriverProcess = null;
    }
}

/**
 * Get the current tauri-driver process (if any)
 */
export function getTauriDriverProcess(): ChildProcess | null {
    return tauriDriverProcess;
}

// ============================================================================
// Application Helpers
// ============================================================================

/**
 * Wait for the Tauri application window to be fully loaded
 *
 * This waits for the document to be in a 'complete' ready state,
 * indicating that the frontend has finished initial loading.
 */
export async function waitForAppReady(browser: Browser): Promise<void> {
    console.log('Waiting for application to be ready...');

    await browser.waitUntil(
        async () => {
            const readyState = await browser.execute(() => document.readyState);
            return readyState === 'complete';
        },
        {
            timeout: DEFAULT_CONFIG.timeout,
            timeoutMsg: 'Application did not become ready in time',
            interval: DEFAULT_CONFIG.retryInterval,
        },
    );

    console.log('Application is ready');
}

/**
 * Wait for a specific element to be present and visible
 */
export async function waitForElement(browser: Browser, selector: string, timeout: number = DEFAULT_CONFIG.timeout): Promise<Element> {
    const element = await browser.$(selector);
    await element.waitForDisplayed({ timeout });
    return element;
}

/**
 * Wait for an element to contain specific text
 */
export async function waitForText(browser: Browser, selector: string, text: string, timeout: number = DEFAULT_CONFIG.timeout): Promise<void> {
    await browser.waitUntil(
        async () => {
            const element = await browser.$(selector);
            if (!(await element.isExisting())) {
                return false;
            }
            const elementText = await element.getText();
            return elementText.includes(text);
        },
        {
            timeout,
            timeoutMsg: `Element "${selector}" did not contain text "${text}" within ${timeout}ms`,
            interval: DEFAULT_CONFIG.retryInterval,
        },
    );
}

/**
 * Get the current page title
 */
export async function getPageTitle(browser: Browser): Promise<string> {
    return browser.getTitle();
}

/**
 * Get the current URL/path
 */
export async function getCurrentUrl(browser: Browser): Promise<string> {
    return browser.getUrl();
}

// ============================================================================
// Tauri-Specific Helpers
// ============================================================================

/**
 * Execute JavaScript in the Tauri webview context
 *
 * This is useful for interacting with the frontend application state
 * or invoking Tauri commands directly.
 */
export async function executeInWebview<T>(browser: Browser, script: string | ((...args: unknown[]) => T), ...args: unknown[]): Promise<T> {
    return browser.execute(script, ...args);
}

/**
 * Check if the Tauri API is available in the window context
 */
export async function isTauriApiAvailable(browser: Browser): Promise<boolean> {
    return browser.execute(() => {
        return typeof (window as unknown as { __TAURI__?: unknown }).__TAURI__ !== 'undefined';
    });
}

/**
 * Get the Tauri application version from window.__TAURI__
 */
export async function getTauriAppVersion(browser: Browser): Promise<string | null> {
    return browser.execute(() => {
        const tauri = (window as unknown as { __TAURI__?: { version?: string } }).__TAURI__;
        return tauri?.version ?? null;
    });
}

// ============================================================================
// Test Data Helpers
// ============================================================================

/**
 * Test connection data for e2e tests
 */
export interface TestConnection {
    name: string;
    endpoint: string;
    region: string;
    accessKey: string;
    secretKey: string;
    provider: string;
}

/**
 * Create test connection data
 * Uses MinIO as the default provider since it's easy to run in Docker
 */
export function createTestConnection(overrides: Partial<TestConnection> = {}): TestConnection {
    return {
        name: 'E2E Test Connection',
        endpoint: process.env.TEST_S3_ENDPOINT || 'http://localhost:9000',
        region: process.env.TEST_S3_REGION || 'us-east-1',
        accessKey: process.env.TEST_S3_ACCESS_KEY || 'minioadmin',
        secretKey: process.env.TEST_S3_SECRET_KEY || 'minioadmin',
        provider: process.env.TEST_S3_PROVIDER || 'MINIO',
        ...overrides,
    };
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Sleep for a specified duration
 */
export function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry a function until it succeeds or times out
 */
export async function retry<T>(fn: () => Promise<T>, options: { timeout?: number; interval?: number; description?: string } = {}): Promise<T> {
    const { timeout = DEFAULT_CONFIG.timeout, interval = DEFAULT_CONFIG.retryInterval, description = 'operation' } = options;
    const startTime = Date.now();
    let lastError: Error | null = null;

    while (Date.now() - startTime < timeout) {
        try {
            return await fn();
        } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error));
            await sleep(interval);
        }
    }

    throw new Error(`Timeout: ${description} did not succeed within ${timeout}ms. Last error: ${lastError?.message}`);
}

/**
 * Take a screenshot and save it with a timestamp
 *
 * @param browser - WebdriverIO browser instance
 * @param name - Name for the screenshot file
 * @returns Path to the saved screenshot
 */
export async function takeScreenshot(browser: Browser, name: string): Promise<string> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `screenshot-${name}-${timestamp}.png`;
    const filepath = `./tests/e2e/screenshots/${filename}`;

    await browser.saveScreenshot(filepath);
    console.log(`Screenshot saved: ${filepath}`);

    return filepath;
}

// ============================================================================
// Cleanup Handlers
// ============================================================================

// Ensure tauri-driver is stopped on process exit
process.on('exit', () => {
    stopTauriDriver();
});

process.on('SIGINT', () => {
    stopTauriDriver();
    process.exit(0);
});

process.on('SIGTERM', () => {
    stopTauriDriver();
    process.exit(0);
});

process.on('uncaughtException', (error) => {
    console.error('Uncaught exception:', error);
    stopTauriDriver();
    process.exit(1);
});
