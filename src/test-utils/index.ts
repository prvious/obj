/**
 * Test Utilities Module
 *
 * Helper functions for testing the Tauri application with Vitest.
 * Re-exports all utilities for convenient importing.
 */

export {
    // Setup functions
    setupTauriMocks,
    setupTauriWindows,
    resetTauriMocks,
    setupWebCrypto,
    // Mock data factories
    createMockConnection,
    createMockBucket,
    createMockProviderInfo,
    createMockBucketResponse,
    createMockStorageInfo,
    createMockS3Object,
    createMockDeleteObjectResponse,
    // State management
    getMockState,
    seedMockState,
    resetMockState,
    // Re-exports from @tauri-apps/api/mocks
    mockIPC,
    mockWindows,
    clearMocks,
    // Types
    type SetupTauriMocksOptions,
} from './tauri-mocks';
