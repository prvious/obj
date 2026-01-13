import { ChildProcess, spawn } from 'child_process';
import * as path from 'path';
import { fileURLToPath } from 'url';

/**
 * WebdriverIO configuration for Tauri E2E testing with tauri-driver.
 *
 * This configuration is designed to work with tauri-driver, which acts as a
 * WebDriver server for Tauri applications. It supports both:
 * - Docker-based execution (Linux with WebKitWebDriver)
 * - Local execution on Linux systems with tauri-driver installed
 *
 * @see https://v2.tauri.app/develop/tests/webdriver/example/webdriverio/
 * @see https://webdriver.io/docs/configurationfile/
 */

// Get __dirname equivalent in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Environment configuration
const TAURI_DRIVER_HOST = process.env.TAURI_DRIVER_HOST || '127.0.0.1';
const TAURI_DRIVER_PORT = parseInt(process.env.TAURI_DRIVER_PORT || '4444', 10);

// Build type: 'release' for production builds, 'debug' for development
const BUILD_TYPE = process.env.TAURI_BUILD_TYPE || 'release';

// Path to the built Tauri application binary
// On Windows, the executable has a .exe extension
const BINARY_NAME = process.platform === 'win32' ? 'obj.exe' : 'obj';
const TAURI_APP_PATH = process.env.TAURI_APP_PATH || path.resolve(__dirname, `src-tauri/target/${BUILD_TYPE}/${BINARY_NAME}`);

// Whether to spawn tauri-driver automatically (set to false in Docker where it's managed separately)
const SPAWN_TAURI_DRIVER = process.env.SPAWN_TAURI_DRIVER !== 'false';

// CI environment detection
const IS_CI = process.env.CI === 'true';

// Test execution configuration
const MAX_INSTANCES = parseInt(process.env.WDIO_MAX_INSTANCES || '1', 10);
const LOG_LEVEL = (process.env.WDIO_LOG_LEVEL || 'info') as WebdriverIO.Config['logLevel'];
const BAIL = parseInt(process.env.WDIO_BAIL || '0', 10);
const BASE_URL = process.env.WDIO_BASE_URL || '';
const WAIT_FOR_TIMEOUT = parseInt(process.env.WDIO_WAIT_TIMEOUT || '10000', 10);
const CONNECTION_RETRY_TIMEOUT = parseInt(process.env.WDIO_CONNECTION_RETRY_TIMEOUT || '120000', 10);
const CONNECTION_RETRY_COUNT = parseInt(process.env.WDIO_CONNECTION_RETRY_COUNT || '3', 10);

// Keep track of the tauri-driver process
let tauriDriver: ChildProcess | null = null;

export const config: WebdriverIO.Config = {
    //
    // ====================
    // Runner Configuration
    // ====================
    // WebdriverIO supports running e2e tests with local runner
    runner: 'local',

    //
    // ==================
    // Specify Test Files
    // ==================
    // Define which test specs should run
    specs: ['./tests/e2e/specs/**/*.e2e.ts'],

    // Patterns to exclude
    exclude: [],

    //
    // ============
    // Capabilities
    // ============
    // Define capabilities for tauri-driver with WebKitWebDriver
    //
    // tauri-driver uses WebKitWebDriver under the hood on Linux,
    // which requires specific capability handling
    //
    maxInstances: MAX_INSTANCES,

    capabilities: [
        {
            // Maximum instances for this capability
            maxInstances: 1,

            // Browser name for tauri-driver
            browserName: 'wry',

            // Tauri-specific options
            'tauri:options': {
                // Path to the built Tauri application binary
                application: TAURI_APP_PATH,
            },
        },
    ],

    //
    // ===================
    // Test Configurations
    // ===================
    // Level of logging verbosity: trace | debug | info | warn | error | silent
    logLevel: LOG_LEVEL,

    // If you only want to run your tests until a specific amount of tests have failed use
    // bail (default is 0 - don't bail, run all tests).
    bail: BAIL,

    // Set a base URL in order to shorten url command calls
    baseUrl: BASE_URL,

    // Default timeout for all waitFor* commands
    waitforTimeout: WAIT_FOR_TIMEOUT,

    // Default timeout in milliseconds for request
    connectionRetryTimeout: CONNECTION_RETRY_TIMEOUT,

    // Default request retries count
    connectionRetryCount: CONNECTION_RETRY_COUNT,

    //
    // ===================
    // WebDriver Connection
    // ===================
    // tauri-driver acts as a WebDriver server, typically on port 4444
    hostname: TAURI_DRIVER_HOST,
    port: TAURI_DRIVER_PORT,

    //
    // Test runner services
    // Services take over a specific job you don't want to take care of.
    // For tauri-driver, we don't need additional services as tauri-driver
    // is started separately (either via hooks or docker-compose)
    services: [],

    //
    // Framework you want to run your specs with.
    // Supported: Mocha, Jasmine, and Cucumber
    framework: 'mocha',

    // The number of times to retry the entire spec file when it fails as a whole
    specFileRetries: 1,

    // Delay in seconds between the spec file retry attempts
    specFileRetriesDelay: 0,

    // Whether or not retried spec files should be retried immediately or deferred to the end of the queue
    specFileRetriesDeferred: false,

    //
    // Test reporters
    reporters: ['spec'],

    //
    // Options to be passed to Mocha.
    // See the full list at http://mochajs.org/
    mochaOpts: {
        ui: 'bdd',
        timeout: 60000, // 60 seconds - Tauri apps may need time to start
        retries: 1,
    },

    //
    // =====
    // Hooks
    // =====
    // WebdriverIO provides several hooks you can use to interfere with the test process
    // in order to enhance it and to build services around it.

    /**
     * Gets executed once before all workers get launched.
     */
    onPrepare: function () {
        console.log('\n🚀 Starting Tauri E2E tests with WebdriverIO');
        console.log(`   Environment: ${IS_CI ? 'CI' : 'Local'}`);
        console.log(`   Platform: ${process.platform}`);
        console.log(`   tauri-driver: ${TAURI_DRIVER_HOST}:${TAURI_DRIVER_PORT}`);
        console.log(`   Application: ${TAURI_APP_PATH}`);
        console.log(`   Auto-spawn tauri-driver: ${SPAWN_TAURI_DRIVER}\n`);
    },

    /**
     * Gets executed before initializing the webdriver session and test framework.
     * This is where we spawn tauri-driver if configured to do so.
     */
    beforeSession: function () {
        if (!SPAWN_TAURI_DRIVER) {
            console.log('📡 tauri-driver managed externally (Docker/manual)');
            return;
        }

        console.log('🔄 Starting tauri-driver...');

        // Spawn tauri-driver process
        // tauri-driver is installed via cargo and should be in PATH after `cargo install tauri-driver`
        tauriDriver = spawn('tauri-driver', ['--port', String(TAURI_DRIVER_PORT)], {
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        tauriDriver.stdout?.on('data', (data) => {
            console.log(`[tauri-driver] ${data.toString().trim()}`);
        });

        tauriDriver.stderr?.on('data', (data) => {
            console.error(`[tauri-driver error] ${data.toString().trim()}`);
        });

        tauriDriver.on('error', (err) => {
            console.error('❌ Failed to start tauri-driver:', err.message);
            console.error('   Make sure tauri-driver is installed: cargo install tauri-driver');
        });

        tauriDriver.on('exit', (code, signal) => {
            if (code !== 0 && code !== null) {
                console.error(`❌ tauri-driver exited with code ${code}`);
            }
            if (signal) {
                console.log(`   tauri-driver terminated by signal: ${signal}`);
            }
        });

        // Give tauri-driver time to start and bind to the port
        return new Promise<void>((resolve) => {
            setTimeout(() => {
                console.log('✅ tauri-driver should be ready');
                resolve();
            }, 2000);
        });
    },

    /**
     * Gets executed before test execution begins.
     */
    before: async function (_capabilities, _specs, browser) {
        // Wait for the Tauri app to be fully loaded
        console.log('⏳ Waiting for Tauri application to initialize...');

        // Give the application some time to fully start
        await browser.pause(2000);

        console.log('✅ Tauri application ready for testing');
    },

    /**
     * Function to be executed before a test (in Mocha/Jasmine).
     */
    beforeTest: function (test) {
        console.log(`\n🧪 Running: ${test.title}`);
    },

    /**
     * Function to be executed after a test (in Mocha/Jasmine).
     */
    afterTest: function (test, _context, { error, passed }) {
        if (passed) {
            console.log(`   ✅ Passed: ${test.title}`);
        } else {
            console.log(`   ❌ Failed: ${test.title}`);
            if (error) {
                console.log(`      Error: ${error.message}`);
            }
        }
    },

    /**
     * Gets executed after all tests are done.
     */
    after: async function () {
        console.log('\n🏁 Test execution completed');
    },

    /**
     * Gets executed right after terminating the webdriver session.
     * This is where we clean up tauri-driver if we spawned it.
     */
    afterSession: function () {
        if (tauriDriver && !tauriDriver.killed) {
            console.log('🛑 Stopping tauri-driver...');
            tauriDriver.kill('SIGTERM');
            tauriDriver = null;
        }
    },

    /**
     * Gets executed after all workers got shut down and the process is about to exit.
     */
    onComplete: function () {
        // Ensure tauri-driver is stopped even if afterSession wasn't called
        if (tauriDriver && !tauriDriver.killed) {
            console.log('🛑 Cleaning up tauri-driver...');
            tauriDriver.kill('SIGTERM');
            tauriDriver = null;
        }
        console.log('\n✨ All Tauri E2E tests completed\n');
    },
};

// Handle process termination to ensure tauri-driver is cleaned up
process.on('SIGINT', () => {
    if (tauriDriver && !tauriDriver.killed) {
        tauriDriver.kill('SIGTERM');
    }
    process.exit(0);
});

process.on('SIGTERM', () => {
    if (tauriDriver && !tauriDriver.killed) {
        tauriDriver.kill('SIGTERM');
    }
    process.exit(0);
});
