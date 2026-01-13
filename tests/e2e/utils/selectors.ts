/**
 * E2E Test Selectors
 *
 * Centralized selectors for E2E tests. Using data-testid attributes
 * is recommended for stable selectors that won't break with CSS changes.
 *
 * Convention: Use [data-testid="..."] selectors where possible.
 * Fallback to semantic selectors when test IDs are not available.
 */

// ============================================================================
// Application Shell
// ============================================================================

export const APP = {
    /** Main application container */
    ROOT: '#root',
    /** Main content area */
    MAIN_CONTENT: 'main',
    /** Application title in header */
    TITLE: '[data-testid="app-title"]',
    /** Loading indicator */
    LOADING: '[data-testid="loading"]',
    /** Error boundary fallback */
    ERROR_BOUNDARY: '[data-testid="error-boundary"]',
};

// ============================================================================
// Navigation
// ============================================================================

export const NAV = {
    /** Main navigation container */
    CONTAINER: 'nav',
    /** Navigation links */
    LINK: 'nav a',
    /** Home/Dashboard link */
    HOME: '[data-testid="nav-home"]',
    /** Connections link */
    CONNECTIONS: '[data-testid="nav-connections"]',
    /** Settings link */
    SETTINGS: '[data-testid="nav-settings"]',
};

// ============================================================================
// Connections Page
// ============================================================================

export const CONNECTIONS = {
    /** Connections page container */
    PAGE: '[data-testid="connections-page"]',
    /** List of connections */
    LIST: '[data-testid="connections-list"]',
    /** Individual connection item */
    ITEM: '[data-testid="connection-item"]',
    /** Connection name in list */
    ITEM_NAME: '[data-testid="connection-name"]',
    /** Connection endpoint in list */
    ITEM_ENDPOINT: '[data-testid="connection-endpoint"]',
    /** Add connection button */
    ADD_BUTTON: '[data-testid="add-connection-button"]',
    /** Empty state when no connections */
    EMPTY_STATE: '[data-testid="connections-empty"]',
};

// ============================================================================
// Connection Form
// ============================================================================

export const CONNECTION_FORM = {
    /** Form container */
    FORM: '[data-testid="connection-form"]',
    /** Connection name input */
    NAME_INPUT: '[data-testid="connection-name-input"]',
    /** Provider select dropdown */
    PROVIDER_SELECT: '[data-testid="connection-provider-select"]',
    /** Endpoint URL input */
    ENDPOINT_INPUT: '[data-testid="connection-endpoint-input"]',
    /** Region input */
    REGION_INPUT: '[data-testid="connection-region-input"]',
    /** Access key input */
    ACCESS_KEY_INPUT: '[data-testid="connection-access-key-input"]',
    /** Secret key input */
    SECRET_KEY_INPUT: '[data-testid="connection-secret-key-input"]',
    /** Path style checkbox */
    PATH_STYLE_CHECKBOX: '[data-testid="connection-path-style-checkbox"]',
    /** Test connection button */
    TEST_BUTTON: '[data-testid="connection-test-button"]',
    /** Save connection button */
    SAVE_BUTTON: '[data-testid="connection-save-button"]',
    /** Cancel button */
    CANCEL_BUTTON: '[data-testid="connection-cancel-button"]',
    /** Form error message */
    ERROR: '[data-testid="connection-form-error"]',
    /** Form success message */
    SUCCESS: '[data-testid="connection-form-success"]',
};

// ============================================================================
// Buckets Page
// ============================================================================

export const BUCKETS = {
    /** Buckets page container */
    PAGE: '[data-testid="buckets-page"]',
    /** List of buckets */
    LIST: '[data-testid="buckets-list"]',
    /** Individual bucket item */
    ITEM: '[data-testid="bucket-item"]',
    /** Bucket name */
    ITEM_NAME: '[data-testid="bucket-name"]',
    /** Create bucket button */
    CREATE_BUTTON: '[data-testid="create-bucket-button"]',
    /** Empty state when no buckets */
    EMPTY_STATE: '[data-testid="buckets-empty"]',
    /** Refresh buckets button */
    REFRESH_BUTTON: '[data-testid="refresh-buckets-button"]',
};

// ============================================================================
// Objects Page
// ============================================================================

export const OBJECTS = {
    /** Objects page container */
    PAGE: '[data-testid="objects-page"]',
    /** Object list/table */
    LIST: '[data-testid="objects-list"]',
    /** Individual object row */
    ITEM: '[data-testid="object-item"]',
    /** Object key/name */
    ITEM_KEY: '[data-testid="object-key"]',
    /** Object size */
    ITEM_SIZE: '[data-testid="object-size"]',
    /** Breadcrumb navigation */
    BREADCRUMB: '[data-testid="objects-breadcrumb"]',
    /** Upload button */
    UPLOAD_BUTTON: '[data-testid="upload-object-button"]',
    /** Delete selected button */
    DELETE_BUTTON: '[data-testid="delete-objects-button"]',
    /** Select all checkbox */
    SELECT_ALL: '[data-testid="select-all-objects"]',
    /** Object checkbox */
    ITEM_CHECKBOX: '[data-testid="object-checkbox"]',
};

// ============================================================================
// Dialogs & Modals
// ============================================================================

export const DIALOG = {
    /** Dialog overlay/backdrop */
    OVERLAY: '[data-testid="dialog-overlay"]',
    /** Dialog container */
    CONTAINER: '[data-testid="dialog"]',
    /** Dialog title */
    TITLE: '[data-testid="dialog-title"]',
    /** Dialog content */
    CONTENT: '[data-testid="dialog-content"]',
    /** Dialog confirm/primary button */
    CONFIRM_BUTTON: '[data-testid="dialog-confirm"]',
    /** Dialog cancel button */
    CANCEL_BUTTON: '[data-testid="dialog-cancel"]',
    /** Dialog close button (X) */
    CLOSE_BUTTON: '[data-testid="dialog-close"]',
};

// ============================================================================
// Toast Notifications
// ============================================================================

export const TOAST = {
    /** Toast container */
    CONTAINER: '[data-sonner-toaster]',
    /** Individual toast */
    ITEM: '[data-sonner-toast]',
    /** Toast message */
    MESSAGE: '[data-sonner-toast] [data-message]',
    /** Toast close button */
    CLOSE_BUTTON: '[data-sonner-toast] [data-close-button]',
    /** Success toast */
    SUCCESS: '[data-sonner-toast][data-type="success"]',
    /** Error toast */
    ERROR: '[data-sonner-toast][data-type="error"]',
    /** Info toast */
    INFO: '[data-sonner-toast][data-type="info"]',
};

// ============================================================================
// Common UI Components
// ============================================================================

export const UI = {
    /** Primary button */
    BUTTON_PRIMARY: 'button[data-variant="default"]',
    /** Secondary button */
    BUTTON_SECONDARY: 'button[data-variant="secondary"]',
    /** Destructive/danger button */
    BUTTON_DESTRUCTIVE: 'button[data-variant="destructive"]',
    /** Any button */
    BUTTON: 'button',
    /** Text input */
    INPUT: 'input[type="text"]',
    /** Password input */
    PASSWORD_INPUT: 'input[type="password"]',
    /** Select dropdown */
    SELECT: 'select',
    /** Checkbox */
    CHECKBOX: 'input[type="checkbox"]',
    /** Radio button */
    RADIO: 'input[type="radio"]',
    /** Spinner/loading indicator */
    SPINNER: '[data-testid="spinner"]',
};

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Create a selector for an element by test ID
 */
export function byTestId(testId: string): string {
    return `[data-testid="${testId}"]`;
}

/**
 * Create a selector for an element by text content (exact match)
 */
export function byText(text: string): string {
    return `//*[text()="${text}"]`;
}

/**
 * Create a selector for an element containing text
 */
export function byPartialText(text: string): string {
    return `//*[contains(text(), "${text}")]`;
}

/**
 * Create a selector for a button by its text
 */
export function buttonByText(text: string): string {
    return `button*=${text}`;
}

/**
 * Create a selector for a link by its text
 */
export function linkByText(text: string): string {
    return `a*=${text}`;
}

/**
 * Combine multiple selectors (e.g., parent > child)
 */
export function combine(...selectors: string[]): string {
    return selectors.join(' ');
}

/**
 * Create an nth-child selector
 */
export function nth(selector: string, index: number): string {
    return `${selector}:nth-child(${index})`;
}
