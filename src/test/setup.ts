import { clearMocks } from '@tauri-apps/api/mocks';
import { randomFillSync } from 'crypto';
import { afterEach, beforeAll } from 'vitest';
import '@testing-library/jest-dom';

// jsdom doesn't come with a WebCrypto implementation
beforeAll(() => {
    Object.defineProperty(window, 'crypto', {
        value: {
            getRandomValues: (buffer: Uint8Array) => {
                return randomFillSync(buffer);
            },
        },
    });
});

// Clear mocks after each test to undo mock state changes between runs
afterEach(() => {
    clearMocks();
});
