/**
 * File Type Detection Utilities
 *
 * Centralized file type detection that uses both file extensions and MIME types
 * to determine the appropriate preview handler.
 */

/** Supported preview types */
export type PreviewType = 'image' | 'text' | 'pdf' | 'document' | 'video' | 'audio' | 'unsupported';

/** Supported image extensions */
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico']);

/** Supported image MIME types */
const IMAGE_MIME_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/svg+xml',
    'image/bmp',
    'image/x-icon',
    'image/ico',
]);

/** Supported video extensions */
const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'avi', 'mkv', 'ogv', 'm4v']);

/** Supported video MIME types */
const VIDEO_MIME_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo', 'video/x-matroska', 'video/ogg', 'video/x-m4v']);

/** Supported audio extensions */
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'weba', 'oga']);

/** Supported audio MIME types */
const AUDIO_MIME_TYPES = new Set([
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/wave',
    'audio/x-wav',
    'audio/ogg',
    'audio/mp4',
    'audio/x-m4a',
    'audio/flac',
    'audio/aac',
    'audio/webm',
]);

/** Supported text file extensions */
const TEXT_EXTENSIONS = new Set([
    'txt',
    'json',
    'xml',
    'csv',
    'log',
    'md',
    'markdown',
    'yml',
    'yaml',
    'toml',
    'ini',
    'cfg',
    'conf',
    'sh',
    'bash',
    'zsh',
    'fish',
    'ps1',
    'bat',
    'cmd',
    'js',
    'jsx',
    'ts',
    'tsx',
    'mjs',
    'cjs',
    'py',
    'rb',
    'rs',
    'go',
    'java',
    'kt',
    'scala',
    'c',
    'cpp',
    'h',
    'hpp',
    'cs',
    'php',
    'swift',
    'sql',
    'html',
    'htm',
    'css',
    'scss',
    'sass',
    'less',
    'vue',
    'svelte',
    'env',
    'gitignore',
    'dockerignore',
    'dockerfile',
    'makefile',
    'cmake',
    'gradle',
    'properties',
    'lock',
]);

/** Special filenames that are text files */
const TEXT_FILENAMES = new Set(['makefile', 'dockerfile', 'jenkinsfile', 'vagrantfile', 'gemfile', 'rakefile', 'cmakelists.txt']);

/** Supported text MIME type prefixes */
const TEXT_MIME_PREFIXES = ['text/', 'application/json', 'application/xml', 'application/javascript'];

/** Office document extensions mapped to their types */
const DOCUMENT_EXTENSIONS: Record<string, 'word' | 'excel' | 'powerpoint'> = {
    // Word documents
    doc: 'word',
    docx: 'word',
    docm: 'word',
    dot: 'word',
    dotx: 'word',
    dotm: 'word',
    odt: 'word',
    rtf: 'word',
    // Excel documents
    xls: 'excel',
    xlsx: 'excel',
    xlsm: 'excel',
    xlsb: 'excel',
    xlt: 'excel',
    xltx: 'excel',
    xltm: 'excel',
    ods: 'excel',
    // PowerPoint documents
    ppt: 'powerpoint',
    pptx: 'powerpoint',
    pptm: 'powerpoint',
    pot: 'powerpoint',
    potx: 'powerpoint',
    potm: 'powerpoint',
    pps: 'powerpoint',
    ppsx: 'powerpoint',
    ppsm: 'powerpoint',
    odp: 'powerpoint',
};

/** Document MIME types */
const DOCUMENT_MIME_TYPES = new Set([
    // Word
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
    'application/vnd.ms-word.document.macroEnabled.12',
    'application/vnd.oasis.opendocument.text',
    'application/rtf',
    // Excel
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.template',
    'application/vnd.ms-excel.sheet.macroEnabled.12',
    'application/vnd.oasis.opendocument.spreadsheet',
    // PowerPoint
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.presentationml.template',
    'application/vnd.ms-powerpoint.presentation.macroEnabled.12',
    'application/vnd.oasis.opendocument.presentation',
]);

/**
 * Get the file extension from a filename
 */
function getExtension(filename: string): string | null {
    const ext = filename.toLowerCase().split('.').pop();
    return ext && ext !== filename.toLowerCase() ? ext : null;
}

/**
 * Get the base filename without path
 */
function getBasename(filename: string): string {
    return filename.split(/[/\\]/).pop() || filename;
}

/**
 * Check if a file is an image based on extension
 */
export function hasImageExtension(filename: string): boolean {
    const ext = getExtension(filename);
    return ext ? IMAGE_EXTENSIONS.has(ext) : false;
}

/**
 * Check if a MIME type is a supported image type
 */
export function isImageMimeType(contentType?: string): boolean {
    if (!contentType) return false;
    const normalizedType = contentType.toLowerCase().split(';')[0].trim();
    return IMAGE_MIME_TYPES.has(normalizedType) || normalizedType.startsWith('image/');
}

/**
 * Check if a file is a text file based on extension
 */
export function hasTextExtension(filename: string): boolean {
    const ext = getExtension(filename);
    const basename = getBasename(filename).toLowerCase();

    // Check special filenames
    if (TEXT_FILENAMES.has(basename)) {
        return true;
    }

    // Check extensions starting with .env or .git
    if (basename.startsWith('.env') || basename.startsWith('.git')) {
        return true;
    }

    return ext ? TEXT_EXTENSIONS.has(ext) : false;
}

/**
 * Check if a MIME type is a text type
 */
export function isTextMimeType(contentType?: string): boolean {
    if (!contentType) return false;
    const normalizedType = contentType.toLowerCase().split(';')[0].trim();
    return TEXT_MIME_PREFIXES.some((prefix) => normalizedType.startsWith(prefix));
}

/**
 * Check if a file is a PDF based on extension
 */
export function hasPdfExtension(filename: string): boolean {
    const ext = getExtension(filename);
    return ext === 'pdf';
}

/**
 * Check if a MIME type is PDF
 */
export function isPdfMimeType(contentType?: string): boolean {
    if (!contentType) return false;
    const normalizedType = contentType.toLowerCase().split(';')[0].trim();
    return normalizedType === 'application/pdf';
}

/**
 * Check if a file is an Office document based on extension
 */
export function hasDocumentExtension(filename: string): boolean {
    const ext = getExtension(filename);
    return ext ? ext in DOCUMENT_EXTENSIONS : false;
}

/**
 * Check if a file is a video based on extension
 */
export function hasVideoExtension(filename: string): boolean {
    const ext = getExtension(filename);
    return ext ? VIDEO_EXTENSIONS.has(ext) : false;
}

/**
 * Check if a MIME type is a supported video type
 */
export function isVideoMimeType(contentType?: string): boolean {
    if (!contentType) return false;
    const normalizedType = contentType.toLowerCase().split(';')[0].trim();
    return VIDEO_MIME_TYPES.has(normalizedType) || normalizedType.startsWith('video/');
}

/**
 * Check if a file is an audio file based on extension
 */
export function hasAudioExtension(filename: string): boolean {
    const ext = getExtension(filename);
    return ext ? AUDIO_EXTENSIONS.has(ext) : false;
}

/**
 * Check if a MIME type is a supported audio type
 */
export function isAudioMimeType(contentType?: string): boolean {
    if (!contentType) return false;
    const normalizedType = contentType.toLowerCase().split(';')[0].trim();
    return AUDIO_MIME_TYPES.has(normalizedType) || normalizedType.startsWith('audio/');
}

/**
 * Check if a MIME type is an Office document type
 */
export function isDocumentMimeType(contentType?: string): boolean {
    if (!contentType) return false;
    const normalizedType = contentType.toLowerCase().split(';')[0].trim();
    return DOCUMENT_MIME_TYPES.has(normalizedType);
}

/**
 * Get the document type (word, excel, powerpoint) from a filename
 */
export function getDocumentType(filename: string): 'word' | 'excel' | 'powerpoint' | null {
    const ext = getExtension(filename);
    return ext ? (DOCUMENT_EXTENSIONS[ext] ?? null) : null;
}

/**
 * Detect the preview type for a file based on filename and optional MIME type
 *
 * Priority:
 * 1. Extension-based detection (most reliable for user intent)
 * 2. MIME type-based detection (fallback for ambiguous extensions)
 *
 * @param filename - The filename or full path
 * @param contentType - Optional MIME type from S3 metadata
 * @returns The preview type to use
 */
export function detectPreviewType(filename: string, contentType?: string): PreviewType {
    // Check by extension first (most reliable)
    if (hasImageExtension(filename)) {
        return 'image';
    }

    if (hasPdfExtension(filename)) {
        return 'pdf';
    }

    if (hasDocumentExtension(filename)) {
        return 'document';
    }

    if (hasVideoExtension(filename)) {
        return 'video';
    }

    if (hasAudioExtension(filename)) {
        return 'audio';
    }

    if (hasTextExtension(filename)) {
        return 'text';
    }

    // Fall back to MIME type detection
    if (contentType) {
        if (isImageMimeType(contentType)) {
            return 'image';
        }

        if (isPdfMimeType(contentType)) {
            return 'pdf';
        }

        if (isDocumentMimeType(contentType)) {
            return 'document';
        }

        if (isVideoMimeType(contentType)) {
            return 'video';
        }

        if (isAudioMimeType(contentType)) {
            return 'audio';
        }

        if (isTextMimeType(contentType)) {
            return 'text';
        }
    }

    return 'unsupported';
}

/**
 * Check if a file can be previewed (any type except unsupported)
 */
export function canPreview(filename: string, contentType?: string): boolean {
    return detectPreviewType(filename, contentType) !== 'unsupported';
}

/**
 * Get a human-readable label for the preview type
 */
export function getPreviewTypeLabel(type: PreviewType): string {
    switch (type) {
        case 'image':
            return 'Image';
        case 'text':
            return 'Text';
        case 'pdf':
            return 'PDF';
        case 'document':
            return 'Document';
        case 'video':
            return 'Video';
        case 'audio':
            return 'Audio';
        case 'unsupported':
            return 'File';
    }
}

/**
 * Format bytes to human-readable string
 */
export function formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Format date to locale string
 */
export function formatDate(isoDate: string | undefined): string {
    if (!isoDate) return 'Unknown';
    try {
        const date = new Date(isoDate);
        return date.toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return isoDate;
    }
}
