/**
 * Tauri Test Utilities
 *
 * Helper functions for mocking Tauri IPC commands, events, and windows
 * using @tauri-apps/api/mocks for use with Vitest.
 */

import { mockIPC, mockWindows, clearMocks } from '@tauri-apps/api/mocks';

import type { S3Bucket, CreateBucketInput, CreateBucketResponse } from '../types/bucket';
import type { S3Provider, S3ConnectionSanitized, CreateConnectionInput, ProviderInfo } from '../types/connection';
import type {
    S3ObjectInfo,
    ListObjectsInput,
    ListObjectsResponse,
    DeleteObjectInput,
    DeleteObjectResponse,
    DeleteObjectsInput,
    DeleteObjectsResponse,
    DeleteObjectResult,
    GetBucketSizeInput,
    GetBucketSizeResponse,
    RenameObjectInput,
    RenameObjectResponse,
    CopyObjectInput,
    CopyObjectResponse,
} from '../types/object';
import type { StorageInfo } from '../types/storage';

// ============================================================================
// Mock Data Factories
// ============================================================================

/**
 * Create a mock S3ConnectionSanitized object
 */
export function createMockConnection(overrides: Partial<S3ConnectionSanitized> = {}): S3ConnectionSanitized {
    return {
        id: 'mock-connection-id',
        name: 'Mock Connection',
        endpoint: 'https://s3.amazonaws.com',
        region: 'us-east-1',
        accessKey: 'AKIAIOSFODNN7EXAMPLE',
        provider: 'AWS_S3',
        pathStyle: false,
        profile: 'NONE',
        ...overrides,
    };
}

/**
 * Create a mock S3Bucket object
 */
export function createMockBucket(overrides: Partial<S3Bucket> = {}): S3Bucket {
    return {
        name: 'mock-bucket',
        createdAt: new Date().toISOString(),
        region: 'us-east-1',
        sizeBytes: 1024000,
        objectCount: 42,
        ...overrides,
    };
}

/**
 * Create a mock ProviderInfo object
 */
export function createMockProviderInfo(overrides: Partial<ProviderInfo> = {}): ProviderInfo {
    return {
        value: 'AWS_S3',
        label: 'Amazon S3',
        defaultEndpoint: 'https://s3.amazonaws.com',
        defaultRegion: 'us-east-1',
        requiresPathStyle: false,
        ...overrides,
    };
}

/**
 * Create a mock CreateBucketResponse object
 */
export function createMockBucketResponse(overrides: Partial<CreateBucketResponse> = {}): CreateBucketResponse {
    return {
        bucketName: 'mock-bucket',
        region: 'us-east-1',
        acl: 'private',
        location: '/mock-bucket',
        ...overrides,
    };
}

/**
 * Create a mock StorageInfo object
 */
export function createMockStorageInfo(overrides: Partial<StorageInfo> = {}): StorageInfo {
    return {
        storagePath: '/mock/storage/path',
        connectionCount: 3,
        ...overrides,
    };
}

/**
 * Create a mock S3ObjectInfo object
 */
export function createMockS3Object(overrides: Partial<S3ObjectInfo> = {}): S3ObjectInfo {
    return {
        key: 'mock-object.txt',
        size: 1024,
        lastModified: new Date().toISOString(),
        storageClass: 'STANDARD',
        ...overrides,
    };
}

/**
 * Create a mock DeleteObjectResponse object
 */
export function createMockDeleteObjectResponse(overrides: Partial<DeleteObjectResponse> = {}): DeleteObjectResponse {
    return {
        objectKey: 'mock-object.txt',
        deleteMarker: false,
        versionId: undefined,
        ...overrides,
    };
}

/**
 * Create a mock GetBucketSizeResponse object
 */
export function createMockBucketSizeResponse(overrides: Partial<GetBucketSizeResponse> = {}): GetBucketSizeResponse {
    return {
        bucketName: 'mock-bucket',
        totalSize: 3584, // sum of mock objects (1024 + 2048 + 512)
        objectCount: 3,
        formattedSize: '3.50 KB',
        ...overrides,
    };
}

// ============================================================================
// Default Mock Data
// ============================================================================

const DEFAULT_PROVIDERS: ProviderInfo[] = [
    {
        value: 'AWS_S3',
        label: 'Amazon S3',
        defaultEndpoint: 'https://s3.amazonaws.com',
        defaultRegion: 'us-east-1',
        requiresPathStyle: false,
    },
    {
        value: 'MINIO',
        label: 'MinIO',
        defaultEndpoint: '',
        defaultRegion: 'us-east-1',
        requiresPathStyle: true,
    },
    {
        value: 'WASABI',
        label: 'Wasabi',
        defaultEndpoint: 'https://s3.wasabisys.com',
        defaultRegion: 'us-east-1',
        requiresPathStyle: false,
    },
    {
        value: 'DIGITALOCEAN_SPACES',
        label: 'DigitalOcean Spaces',
        defaultEndpoint: '',
        defaultRegion: 'nyc3',
        requiresPathStyle: false,
    },
    {
        value: 'BACKBLAZE',
        label: 'Backblaze B2',
        defaultEndpoint: '',
        defaultRegion: 'us-west-002',
        requiresPathStyle: false,
    },
    {
        value: 'CUSTOM',
        label: 'Custom S3-Compatible',
        defaultEndpoint: '',
        defaultRegion: '',
        requiresPathStyle: true,
    },
];

// ============================================================================
// Mock State Management
// ============================================================================

interface MockState {
    connections: S3ConnectionSanitized[];
    buckets: Map<string, S3Bucket[]>; // connectionId -> buckets
    storageInfo: StorageInfo;
}

let mockState: MockState = {
    connections: [],
    buckets: new Map(),
    storageInfo: createMockStorageInfo(),
};

/**
 * Reset mock state to initial values
 */
export function resetMockState(): void {
    mockState = {
        connections: [],
        buckets: new Map(),
        storageInfo: createMockStorageInfo(),
    };
}

/**
 * Get current mock state (useful for test assertions)
 */
export function getMockState(): MockState {
    return mockState;
}

/**
 * Seed mock state with initial data
 */
export function seedMockState(data: Partial<MockState>): void {
    if (data.connections) {
        mockState.connections = data.connections;
    }
    if (data.buckets) {
        mockState.buckets = data.buckets;
    }
    if (data.storageInfo) {
        mockState.storageInfo = data.storageInfo;
    }
}

// ============================================================================
// IPC Command Handler Types
// ============================================================================

type IPCCommandHandler = (args: Record<string, unknown>) => unknown;

interface IPCHandlers {
    [command: string]: IPCCommandHandler;
}

/**
 * Format byte size into human-readable string (for mock responses)
 */
function formatMockSize(bytes: number): string {
    const KB = 1024;
    const MB = KB * 1024;
    const GB = MB * 1024;
    const TB = GB * 1024;

    if (bytes < KB) {
        return `${bytes} B`;
    } else if (bytes < MB) {
        return `${(bytes / KB).toFixed(2)} KB`;
    } else if (bytes < GB) {
        return `${(bytes / MB).toFixed(2)} MB`;
    } else if (bytes < TB) {
        return `${(bytes / GB).toFixed(2)} GB`;
    } else {
        return `${(bytes / TB).toFixed(2)} TB`;
    }
}

// ============================================================================
// Default IPC Command Handlers
// ============================================================================

const defaultIPCHandlers: IPCHandlers = {
    // Provider Commands
    get_providers: () => DEFAULT_PROVIDERS,

    get_provider_defaults: (args) => {
        const provider = args.provider as S3Provider;
        return DEFAULT_PROVIDERS.find((p) => p.value === provider) || null;
    },

    // Connection Commands
    create_connection: (args) => {
        const input = args.input as CreateConnectionInput;
        const connection = createMockConnection({
            id: `conn-${Date.now()}`,
            name: input.name,
            endpoint: input.endpoint,
            region: input.region,
            accessKey: input.accessKey,
            provider: input.provider,
            pathStyle: input.pathStyle ?? false,
        });
        mockState.connections.push(connection);
        return connection;
    },

    test_connection: () => {
        // Simulate successful connection test
        return { success: true, message: 'Connection successful' };
    },

    test_stored_connection: (args) => {
        const id = args.id as string;
        const connection = mockState.connections.find((c) => c.id === id);
        if (!connection) {
            throw new Error(`Connection not found: ${id}`);
        }
        return { success: true, message: 'Connection successful' };
    },

    store_connection: (args) => {
        const config = args.config as S3ConnectionSanitized;
        const existing = mockState.connections.findIndex((c) => c.id === config.id);
        if (existing >= 0) {
            mockState.connections[existing] = config;
        } else {
            mockState.connections.push(config);
        }
        return undefined;
    },

    create_and_save_connection: (args) => {
        const input = args.input as CreateConnectionInput;
        const connection = createMockConnection({
            id: `conn-${Date.now()}`,
            name: input.name,
            endpoint: input.endpoint,
            region: input.region,
            accessKey: input.accessKey,
            provider: input.provider,
            pathStyle: input.pathStyle ?? false,
        });
        mockState.connections.push(connection);
        mockState.storageInfo.connectionCount = mockState.connections.length;
        return connection;
    },

    // Bucket Commands
    create_bucket: (args) => {
        const input = args.input as CreateBucketInput;
        const bucket = createMockBucket({
            name: input.bucketName,
            region: input.region,
        });

        const connectionBuckets = mockState.buckets.get(input.connectionId) || [];
        connectionBuckets.push(bucket);
        mockState.buckets.set(input.connectionId, connectionBuckets);

        return createMockBucketResponse({
            bucketName: input.bucketName,
            region: input.region,
            acl: input.acl || 'private',
        });
    },

    list_buckets: (args) => {
        const connectionId = args.connectionId as string;
        return mockState.buckets.get(connectionId) || [];
    },

    delete_bucket: (args) => {
        const connectionId = args.connectionId as string;
        const bucketName = args.bucketName as string;
        const buckets = mockState.buckets.get(connectionId) || [];
        mockState.buckets.set(
            connectionId,
            buckets.filter((b) => b.name !== bucketName),
        );
        return undefined;
    },

    // Object Commands
    list_objects: (args) => {
        const input = args.input as ListObjectsInput;
        // Return mock objects based on pagination parameters
        const maxKeys = input.maxKeys ?? 1000;
        const mockObjects: S3ObjectInfo[] = [
            createMockS3Object({ key: 'file1.txt', size: 1024 }),
            createMockS3Object({ key: 'file2.txt', size: 2048 }),
            createMockS3Object({ key: 'folder/file3.txt', size: 512 }),
        ];

        // Filter by prefix if provided
        let filteredObjects = mockObjects;
        if (input.prefix) {
            filteredObjects = mockObjects.filter((obj) => obj.key.startsWith(input.prefix!));
        }

        // Simple pagination simulation
        const objects = filteredObjects.slice(0, maxKeys);
        const isTruncated = filteredObjects.length > maxKeys;

        return {
            objects,
            nextContinuationToken: isTruncated ? 'mock-token' : undefined,
            isTruncated,
        } as ListObjectsResponse;
    },

    delete_object: (args) => {
        const input = args.input as DeleteObjectInput;
        // S3 delete_object is idempotent - always succeeds even if object doesn't exist
        return {
            objectKey: input.objectKey,
            deleteMarker: false,
            versionId: undefined,
        } as DeleteObjectResponse;
    },

    delete_objects: (args) => {
        const input = args.input as DeleteObjectsInput;
        // S3 delete_objects batch operation - simulates successful deletion
        const results: DeleteObjectResult[] = input.objectKeys.map((key) => ({
            objectKey: key,
            success: true,
            deleteMarker: false,
            versionId: undefined,
            error: undefined,
            errorCode: undefined,
        }));
        return {
            results,
            deletedCount: results.length,
            failedCount: 0,
        } as DeleteObjectsResponse;
    },

    get_bucket_size: (args) => {
        const input = args.input as GetBucketSizeInput;
        // Simulate calculating bucket size by summing mock objects
        // Mock objects: file1.txt (1024), file2.txt (2048), folder/file3.txt (512)
        let totalSize = 1024 + 2048 + 512; // 3584 bytes
        let objectCount = 3;

        // If prefix is provided, filter to only folder objects
        if (input.prefix) {
            if (input.prefix === 'folder/') {
                totalSize = 512;
                objectCount = 1;
            }
        }

        return {
            bucketName: input.bucketName,
            totalSize,
            objectCount,
            formattedSize: formatMockSize(totalSize),
        } as GetBucketSizeResponse;
    },

    rename_object: (args) => {
        const input = args.input as RenameObjectInput;
        // Validate old and new keys are different
        if (input.oldKey === input.newKey) {
            throw new Error('New key must be different from the old key');
        }
        // Simulate successful rename (copy + delete)
        return {
            bucketName: input.bucketName,
            oldKey: input.oldKey,
            newKey: input.newKey,
            etag: '"d41d8cd98f00b204e9800998ecf8427e"',
            lastModified: new Date().toISOString(),
        } as RenameObjectResponse;
    },

    copy_object: (args) => {
        const input = args.input as CopyObjectInput;
        // Simulate successful copy operation (used for storage class change)
        return {
            sourceBucket: input.sourceBucket,
            sourceKey: input.sourceKey,
            destinationBucket: input.destinationBucket,
            destinationKey: input.destinationKey,
            etag: '"d41d8cd98f00b204e9800998ecf8427e"',
            lastModified: new Date().toISOString(),
            sourceVersionId: undefined,
            versionId: undefined,
        } as CopyObjectResponse;
    },

    // Storage Commands
    save_connection_to_storage: (args) => {
        const config = args.config as S3ConnectionSanitized;
        const existing = mockState.connections.findIndex((c) => c.id === config.id);
        if (existing >= 0) {
            mockState.connections[existing] = config;
        } else {
            mockState.connections.push(config);
            mockState.storageInfo.connectionCount = mockState.connections.length;
        }
        return undefined;
    },

    load_connection_from_storage: (args) => {
        const id = args.id as string;
        const connection = mockState.connections.find((c) => c.id === id);
        if (!connection) {
            throw new Error(`Connection not found: ${id}`);
        }
        return connection;
    },

    delete_connection_from_storage: (args) => {
        const id = args.id as string;
        mockState.connections = mockState.connections.filter((c) => c.id !== id);
        mockState.storageInfo.connectionCount = mockState.connections.length;
        return undefined;
    },

    list_connections_from_storage: () => {
        return mockState.connections;
    },

    update_connection_in_storage: (args) => {
        const config = args.config as S3ConnectionSanitized;
        const existing = mockState.connections.findIndex((c) => c.id === config.id);
        if (existing >= 0) {
            mockState.connections[existing] = config;
        } else {
            throw new Error(`Connection not found: ${config.id}`);
        }
        return undefined;
    },

    get_storage_info: () => {
        return mockState.storageInfo;
    },

    load_all_connections_to_memory: () => {
        return mockState.connections;
    },
};

// ============================================================================
// Setup Functions
// ============================================================================

export interface SetupTauriMocksOptions {
    /** Enable event mocking (default: false) */
    shouldMockEvents?: boolean;
    /** Custom IPC handlers to override defaults */
    customHandlers?: IPCHandlers;
    /** Initial mock state data */
    initialState?: Partial<MockState>;
}

/**
 * Setup Tauri IPC mocks with default or custom handlers
 *
 * @example
 * ```ts
 * import { beforeAll, afterEach } from "vitest";
 * import { setupTauriMocks, resetTauriMocks } from "@/test-utils/tauri-mocks";
 *
 * beforeAll(() => {
 *   setupTauriMocks({ shouldMockEvents: true });
 * });
 *
 * afterEach(() => {
 *   resetTauriMocks();
 * });
 * ```
 */
export function setupTauriMocks(options: SetupTauriMocksOptions = {}): void {
    const { shouldMockEvents = false, customHandlers = {}, initialState } = options;

    // Reset state
    resetMockState();

    // Seed initial state if provided
    if (initialState) {
        seedMockState(initialState);
    }

    // Merge handlers
    const handlers: IPCHandlers = {
        ...defaultIPCHandlers,
        ...customHandlers,
    };

    // Setup mockIPC
    mockIPC(
        (cmd, args) => {
            const handler = handlers[cmd];
            if (handler) {
                return handler(args as Record<string, unknown>);
            }
            console.warn(`Unhandled Tauri IPC command: ${cmd}`);
            return undefined;
        },
        { shouldMockEvents },
    );
}

/**
 * Setup mock Tauri windows
 *
 * @param mainWindow - Label for the main window (default: "main")
 * @param additionalWindows - Labels for additional windows
 *
 * @example
 * ```ts
 * import { beforeAll } from "vitest";
 * import { setupTauriWindows } from "@/test-utils/tauri-mocks";
 *
 * beforeAll(() => {
 *   setupTauriWindows("main", "settings", "about");
 * });
 * ```
 */
export function setupTauriWindows(mainWindow: string = 'main', ...additionalWindows: string[]): void {
    mockWindows(mainWindow, ...additionalWindows);
}

/**
 * Reset all Tauri mocks and mock state
 *
 * Should be called in afterEach() to ensure clean state between tests
 *
 * @example
 * ```ts
 * import { afterEach } from "vitest";
 * import { resetTauriMocks } from "@/test-utils/tauri-mocks";
 *
 * afterEach(() => {
 *   resetTauriMocks();
 * });
 * ```
 */
export function resetTauriMocks(): void {
    clearMocks();
    resetMockState();
}

// ============================================================================
// WebCrypto Polyfill for jsdom
// ============================================================================

/**
 * Setup WebCrypto polyfill for jsdom environment
 *
 * jsdom doesn't include a WebCrypto implementation, which Tauri mocks require.
 * Call this in beforeAll() when using jsdom.
 *
 * @example
 * ```ts
 * import { beforeAll } from "vitest";
 * import { setupWebCrypto } from "@/test-utils/tauri-mocks";
 *
 * beforeAll(() => {
 *   setupWebCrypto();
 * });
 * ```
 */
export function setupWebCrypto(): void {
    // Only polyfill if not already available
    if (typeof window !== 'undefined' && !window.crypto?.getRandomValues) {
        // Dynamic import to avoid bundling in browser
        import('crypto').then(({ randomFillSync }) => {
            Object.defineProperty(window, 'crypto', {
                value: {
                    getRandomValues: <T extends ArrayBufferView | null>(array: T): T => {
                        if (array) {
                            randomFillSync(array as unknown as NodeJS.ArrayBufferView);
                        }
                        return array;
                    },
                },
            });
        });
    }
}

// ============================================================================
// Re-exports for convenience
// ============================================================================

export { mockIPC, mockWindows, clearMocks } from '@tauri-apps/api/mocks';
