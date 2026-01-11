/**
 * Unified Error Handling Types for the Obj Application
 *
 * This module provides TypeScript types that mirror the Rust error handling system,
 * enabling type-safe error handling in the frontend.
 */

/**
 * Error codes for categorizing errors.
 * Format: E{category}{number}
 *
 * Categories:
 * - 1xx: Validation errors
 * - 2xx: Serialization/deserialization errors
 * - 3xx: S3 connection errors
 * - 4xx: S3 operation errors
 * - 5xx: Authentication/authorization errors
 * - 9xx: Internal/unexpected errors
 */
export type ErrorCode =
    // Validation errors (1xx)
    | 'E100' // Generic validation error
    | 'E101' // Connection name is required
    | 'E102' // Endpoint URL is required
    | 'E103' // Region is required
    | 'E104' // Access key is required
    | 'E105' // Secret key is required
    | 'E106' // Invalid endpoint URL format
    | 'E107' // Invalid region format

    // Serialization errors (2xx)
    | 'E200' // Failed to serialize data
    | 'E201' // Failed to deserialize data
    | 'E202' // Invalid JSON format

    // S3 Connection errors (3xx)
    | 'E300' // Generic connection error
    | 'E301' // Connection timeout
    | 'E302' // Cannot resolve endpoint
    | 'E303' // SSL/TLS error
    | 'E304' // Network error

    // S3 Operation errors (4xx)
    | 'E400' // Generic S3 operation error
    | 'E401' // Bucket not found
    | 'E402' // Object not found
    | 'E403' // Bucket already exists
    | 'E404' // Object already exists
    | 'E405' // Invalid bucket name
    | 'E406' // Invalid object key
    | 'E407' // Upload failed
    | 'E408' // Download failed
    | 'E409' // Delete failed
    | 'E410' // List operation failed

    // Authentication/Authorization errors (5xx)
    | 'E500' // Generic authentication error
    | 'E501' // Invalid credentials
    | 'E502' // Access denied
    | 'E503' // Credentials expired
    | 'E504' // Missing permissions

    // Internal errors (9xx)
    | 'E900' // Internal error
    | 'E901'; // Unexpected error

/**
 * Error categories for grouping related errors
 */
export type ErrorCategory = 'validation' | 'serialization' | 'connection' | 's3_operation' | 'authentication' | 'internal';

/**
 * Error response structure from the Tauri backend.
 * This matches the Rust ErrorResponse struct.
 */
export interface ErrorResponse {
    /** Error code for programmatic handling */
    code: ErrorCode;
    /** User-friendly error message */
    message: string;
    /** Actionable suggestions for resolving the error */
    suggestions?: string[];
    /** Technical details (optional, for debugging) */
    details?: string;
}

/**
 * Get the category of an error code
 */
export function getErrorCategory(code: ErrorCode): ErrorCategory {
    const numericCode = parseInt(code.slice(1), 10);

    if (numericCode >= 100 && numericCode < 200) return 'validation';
    if (numericCode >= 200 && numericCode < 300) return 'serialization';
    if (numericCode >= 300 && numericCode < 400) return 'connection';
    if (numericCode >= 400 && numericCode < 500) return 's3_operation';
    if (numericCode >= 500 && numericCode < 600) return 'authentication';
    return 'internal';
}

/**
 * Check if an error is a validation error
 */
export function isValidationError(error: ErrorResponse): boolean {
    return getErrorCategory(error.code) === 'validation';
}

/**
 * Check if an error is a connection error
 */
export function isConnectionError(error: ErrorResponse): boolean {
    return getErrorCategory(error.code) === 'connection';
}

/**
 * Check if an error is an authentication error
 */
export function isAuthenticationError(error: ErrorResponse): boolean {
    return getErrorCategory(error.code) === 'authentication';
}

/**
 * Check if an error is an S3 operation error
 */
export function isS3OperationError(error: ErrorResponse): boolean {
    return getErrorCategory(error.code) === 's3_operation';
}

/**
 * Human-readable labels for error codes
 */
export const ERROR_CODE_LABELS: Record<ErrorCode, string> = {
    // Validation errors
    E100: 'Validation Error',
    E101: 'Name Required',
    E102: 'Endpoint Required',
    E103: 'Region Required',
    E104: 'Access Key Required',
    E105: 'Secret Key Required',
    E106: 'Invalid Endpoint',
    E107: 'Invalid Region',

    // Serialization errors
    E200: 'Serialization Failed',
    E201: 'Deserialization Failed',
    E202: 'Invalid JSON',

    // Connection errors
    E300: 'Connection Failed',
    E301: 'Connection Timeout',
    E302: 'Endpoint Unreachable',
    E303: 'SSL/TLS Error',
    E304: 'Network Error',

    // S3 Operation errors
    E400: 'S3 Operation Failed',
    E401: 'Bucket Not Found',
    E402: 'Object Not Found',
    E403: 'Bucket Already Exists',
    E404: 'Object Already Exists',
    E405: 'Invalid Bucket Name',
    E406: 'Invalid Object Key',
    E407: 'Upload Failed',
    E408: 'Download Failed',
    E409: 'Delete Failed',
    E410: 'List Failed',

    // Authentication errors
    E500: 'Authentication Failed',
    E501: 'Invalid Credentials',
    E502: 'Access Denied',
    E503: 'Credentials Expired',
    E504: 'Insufficient Permissions',

    // Internal errors
    E900: 'Internal Error',
    E901: 'Unexpected Error',
};

/**
 * Get a human-readable label for an error code
 */
export function getErrorLabel(code: ErrorCode): string {
    return ERROR_CODE_LABELS[code] || 'Unknown Error';
}

/**
 * Type guard to check if an unknown value is an ErrorResponse
 */
export function isErrorResponse(value: unknown): value is ErrorResponse {
    if (typeof value !== 'object' || value === null) {
        return false;
    }

    const obj = value as Record<string, unknown>;

    return typeof obj.code === 'string' && obj.code.startsWith('E') && typeof obj.message === 'string';
}

/**
 * Parse an error from a Tauri command invocation.
 * Tauri returns errors as strings, so we need to parse them.
 */
export function parseErrorResponse(error: unknown): ErrorResponse {
    // If it's already an ErrorResponse, return it
    if (isErrorResponse(error)) {
        return error;
    }

    // If it's a string, try to parse it as JSON
    if (typeof error === 'string') {
        try {
            const parsed = JSON.parse(error);
            if (isErrorResponse(parsed)) {
                return parsed;
            }
        } catch {
            // Not valid JSON, create a generic error
        }

        // Return a generic error with the string message
        return {
            code: 'E901',
            message: error,
        };
    }

    // For other types, create a generic unexpected error
    return {
        code: 'E901',
        message: 'An unexpected error occurred',
        details: String(error),
    };
}

/**
 * Create an error message string from an ErrorResponse
 * Includes the error code and message
 */
export function formatErrorMessage(error: ErrorResponse): string {
    return `[${error.code}] ${error.message}`;
}

/**
 * Create a detailed error message including suggestions
 */
export function formatErrorDetails(error: ErrorResponse): string {
    let result = formatErrorMessage(error);

    if (error.suggestions && error.suggestions.length > 0) {
        result += '\n\nSuggestions:';
        error.suggestions.forEach((suggestion, index) => {
            result += `\n${index + 1}. ${suggestion}`;
        });
    }

    if (error.details) {
        result += `\n\nDetails: ${error.details}`;
    }

    return result;
}
