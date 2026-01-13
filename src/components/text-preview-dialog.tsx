import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { FileText, Loader2, AlertTriangle, Download, WrapText, Search, X, ChevronDown, ChevronUp, Copy, Check } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Toggle } from '@/components/ui/toggle';

import type { GetObjectContentInput, GetObjectContentResponse } from '@/types/object';

interface TextPreviewDialogProps {
    isOpen: boolean;
    onClose: () => void;
    /** Bucket name containing the object */
    bucketName: string;
    /** Connection ID to use */
    connectionId: string;
    /** Object key to preview */
    objectKey: string;
    /** Display name for the object */
    displayName: string;
    /** Callback to download the file */
    onDownload?: (key: string) => void;
}

type DialogStatus = 'loading' | 'idle' | 'error';

/** Supported text file extensions */
const TEXT_FILE_EXTENSIONS = [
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
];

/** Check if a file extension suggests a text file */
export function hasTextExtension(filename: string): boolean {
    const ext = filename.toLowerCase().split('.').pop();
    // Also check for files without extensions that are commonly text (like Makefile, Dockerfile)
    const nameWithoutPath = filename.split(/[/\\]/).pop() || filename;
    const lowerName = nameWithoutPath.toLowerCase();

    if (
        lowerName === 'makefile' ||
        lowerName === 'dockerfile' ||
        lowerName === 'jenkinsfile' ||
        lowerName === 'vagrantfile' ||
        lowerName === 'gemfile' ||
        lowerName === 'rakefile' ||
        lowerName === 'cmakelists.txt' ||
        lowerName.startsWith('.env') ||
        lowerName.startsWith('.git')
    ) {
        return true;
    }

    return ext ? TEXT_FILE_EXTENSIONS.includes(ext) : false;
}

/** Get language identifier from file extension for syntax highlighting hints */
function getLanguageFromExtension(filename: string): string {
    const ext = filename.toLowerCase().split('.').pop();
    const languageMap: Record<string, string> = {
        js: 'javascript',
        jsx: 'javascript',
        ts: 'typescript',
        tsx: 'typescript',
        mjs: 'javascript',
        cjs: 'javascript',
        py: 'python',
        rb: 'ruby',
        rs: 'rust',
        go: 'go',
        java: 'java',
        kt: 'kotlin',
        scala: 'scala',
        c: 'c',
        cpp: 'cpp',
        h: 'c',
        hpp: 'cpp',
        cs: 'csharp',
        php: 'php',
        swift: 'swift',
        sql: 'sql',
        html: 'html',
        htm: 'html',
        css: 'css',
        scss: 'scss',
        sass: 'sass',
        less: 'less',
        json: 'json',
        xml: 'xml',
        yml: 'yaml',
        yaml: 'yaml',
        toml: 'toml',
        md: 'markdown',
        markdown: 'markdown',
        sh: 'bash',
        bash: 'bash',
        zsh: 'bash',
        fish: 'bash',
        ps1: 'powershell',
        bat: 'batch',
        cmd: 'batch',
        vue: 'vue',
        svelte: 'svelte',
    };

    return ext ? (languageMap[ext] ?? ext) : 'text';
}

/** Format bytes to human-readable string */
function formatSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** Maximum file size for preview (1MB) */
const MAX_PREVIEW_SIZE = 1_048_576;

export function TextPreviewDialog({ isOpen, onClose, bucketName, connectionId, objectKey, displayName, onDownload }: TextPreviewDialogProps) {
    const [status, setStatus] = useState<DialogStatus>('loading');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [content, setContent] = useState<string | null>(null);
    const [contentInfo, setContentInfo] = useState<{
        contentType?: string;
        contentLength: number;
        truncated: boolean;
    } | null>(null);

    // Display options
    const [wordWrap, setWordWrap] = useState(true);

    // Search state
    const [searchVisible, setSearchVisible] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchMatches, setSearchMatches] = useState<number[]>([]);
    const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const contentRef = useRef<HTMLPreElement>(null);

    // Copy state
    const [copied, setCopied] = useState(false);

    // Fetch object content
    const fetchContent = useCallback(async () => {
        setStatus('loading');
        setErrorMessage(null);

        try {
            const response = await invoke<GetObjectContentResponse>('get_object_content', {
                input: {
                    bucketName,
                    connectionId,
                    objectKey,
                    maxSize: MAX_PREVIEW_SIZE,
                } as GetObjectContentInput,
            });

            setContent(response.content);
            setContentInfo({
                contentType: response.contentType,
                contentLength: response.contentLength,
                truncated: response.truncated,
            });
            setStatus('idle');
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setErrorMessage(message);
            setStatus('error');
        }
    }, [bucketName, connectionId, objectKey]);

    // Fetch content when dialog opens
    useEffect(() => {
        if (isOpen && objectKey) {
            fetchContent();
        }
    }, [isOpen, objectKey, fetchContent]);

    // Reset state when dialog closes
    useEffect(() => {
        if (!isOpen) {
            setStatus('loading');
            setErrorMessage(null);
            setContent(null);
            setContentInfo(null);
            setSearchVisible(false);
            setSearchQuery('');
            setSearchMatches([]);
            setCurrentMatchIndex(0);
            setCopied(false);
        }
    }, [isOpen]);

    // Handle search
    useEffect(() => {
        if (!searchQuery || !content) {
            setSearchMatches([]);
            setCurrentMatchIndex(0);
            return;
        }

        const query = searchQuery.toLowerCase();
        const matches: number[] = [];
        let pos = 0;
        const lowerContent = content.toLowerCase();

        while ((pos = lowerContent.indexOf(query, pos)) !== -1) {
            matches.push(pos);
            pos += 1;
        }

        setSearchMatches(matches);
        setCurrentMatchIndex(matches.length > 0 ? 0 : -1);
    }, [searchQuery, content]);

    // Scroll to current match
    useEffect(() => {
        if (searchMatches.length > 0 && currentMatchIndex >= 0 && contentRef.current) {
            const highlightElements = contentRef.current.querySelectorAll('.search-highlight-current');
            if (highlightElements.length > 0) {
                // scrollIntoView may not be available in test environments
                highlightElements[0]?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
            }
        }
    }, [currentMatchIndex, searchMatches]);

    // Handle close
    const handleClose = useCallback(() => {
        onClose();
    }, [onClose]);

    // Handle download
    const handleDownload = () => {
        if (onDownload) {
            onDownload(objectKey);
            toast.success('Download started');
        }
    };

    // Handle copy to clipboard
    const handleCopy = async () => {
        if (!content) return;

        try {
            await navigator.clipboard.writeText(content);
            setCopied(true);
            toast.success('Content copied to clipboard');
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error('Failed to copy to clipboard');
        }
    };

    // Toggle search visibility
    const toggleSearch = () => {
        setSearchVisible((v) => !v);
        if (!searchVisible) {
            setTimeout(() => searchInputRef.current?.focus(), 0);
        } else {
            setSearchQuery('');
            setSearchMatches([]);
        }
    };

    // Navigate search matches
    const goToNextMatch = () => {
        if (searchMatches.length > 0) {
            setCurrentMatchIndex((prev) => (prev + 1) % searchMatches.length);
        }
    };

    const goToPrevMatch = () => {
        if (searchMatches.length > 0) {
            setCurrentMatchIndex((prev) => (prev - 1 + searchMatches.length) % searchMatches.length);
        }
    };

    // Handle keyboard shortcuts in search input
    const handleSearchKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (e.shiftKey) {
                goToPrevMatch();
            } else {
                goToNextMatch();
            }
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setSearchVisible(false);
            setSearchQuery('');
        }
    };

    // Highlight search matches in content
    const highlightedContent = useMemo(() => {
        if (!content || !searchQuery || searchMatches.length === 0) {
            return content;
        }

        const parts: React.ReactNode[] = [];
        let lastIndex = 0;
        const query = searchQuery.toLowerCase();

        searchMatches.forEach((matchIndex, i) => {
            // Add text before match
            if (matchIndex > lastIndex) {
                parts.push(content.slice(lastIndex, matchIndex));
            }

            // Add highlighted match
            const matchText = content.slice(matchIndex, matchIndex + query.length);
            const isCurrent = i === currentMatchIndex;
            parts.push(
                <mark
                    key={matchIndex}
                    className={`${isCurrent ? 'search-highlight-current bg-yellow-400 dark:bg-yellow-500' : 'bg-yellow-200 dark:bg-yellow-700'} rounded-sm`}
                >
                    {matchText}
                </mark>,
            );

            lastIndex = matchIndex + query.length;
        });

        // Add remaining text
        if (lastIndex < content.length) {
            parts.push(content.slice(lastIndex));
        }

        return parts;
    }, [content, searchQuery, searchMatches, currentMatchIndex]);

    // Get language for display
    const language = getLanguageFromExtension(displayName);
    const lineCount = content?.split('\n').length ?? 0;

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className='flex max-h-[90vh] flex-col sm:max-w-[900px]' data-testid='text-preview-dialog'>
                <DialogHeader>
                    <DialogTitle className='flex items-center gap-2'>
                        <FileText className='size-5 text-primary' />
                        Text Preview
                    </DialogTitle>
                    <DialogDescription className='truncate'>{displayName}</DialogDescription>
                </DialogHeader>

                {/* Loading state */}
                {status === 'loading' && (
                    <div className='flex flex-col items-center justify-center py-16'>
                        <Loader2 className='size-8 animate-spin text-primary' />
                        <p className='mt-3 text-sm text-muted-foreground'>Loading content...</p>
                    </div>
                )}

                {/* Error state */}
                {status === 'error' && (
                    <div className='space-y-4 py-4'>
                        <div className='flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-4'>
                            <AlertTriangle className='size-5 shrink-0 text-destructive' />
                            <div>
                                <p className='text-sm font-medium text-destructive'>Failed to load content</p>
                                <p className='mt-1 text-xs text-destructive/80'>{errorMessage}</p>
                            </div>
                        </div>
                        <div className='flex justify-end'>
                            <Button variant='outline' onClick={fetchContent}>
                                Try again
                            </Button>
                        </div>
                    </div>
                )}

                {/* Content display */}
                {status === 'idle' && content !== null && (
                    <div className='flex min-h-0 flex-1 flex-col space-y-3'>
                        {/* Toolbar */}
                        <div className='flex items-center justify-between rounded-md border bg-muted/30 px-3 py-2'>
                            <div className='flex items-center gap-2'>
                                <Toggle pressed={wordWrap} onPressedChange={setWordWrap} aria-label='Toggle word wrap' size='sm' data-testid='word-wrap-toggle'>
                                    <WrapText className='size-4' />
                                </Toggle>
                                <Button
                                    variant='ghost'
                                    size='sm'
                                    onClick={toggleSearch}
                                    className={searchVisible ? 'bg-accent' : ''}
                                    data-testid='search-toggle'
                                >
                                    <Search className='size-4' />
                                </Button>
                                <Button variant='ghost' size='sm' onClick={handleCopy} data-testid='copy-btn'>
                                    {copied ? <Check className='size-4 text-green-500' /> : <Copy className='size-4' />}
                                </Button>
                            </div>
                            <div className='flex items-center gap-2'>
                                {onDownload && (
                                    <Button variant='ghost' size='sm' onClick={handleDownload} data-testid='download-btn'>
                                        <Download className='mr-1 size-4' />
                                        Download
                                    </Button>
                                )}
                            </div>
                        </div>

                        {/* Search bar */}
                        {searchVisible && (
                            <div className='flex items-center gap-2 rounded-md border bg-background p-2'>
                                <Search className='size-4 text-muted-foreground' />
                                <Input
                                    ref={searchInputRef}
                                    type='text'
                                    placeholder='Search in file...'
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    onKeyDown={handleSearchKeyDown}
                                    className='h-8 flex-1'
                                    data-testid='search-input'
                                />
                                {searchMatches.length > 0 && (
                                    <span className='min-w-[70px] text-center text-xs text-muted-foreground'>
                                        {currentMatchIndex + 1} of {searchMatches.length}
                                    </span>
                                )}
                                <Button variant='ghost' size='sm' onClick={goToPrevMatch} disabled={searchMatches.length === 0} className='h-8 px-2'>
                                    <ChevronUp className='size-4' />
                                </Button>
                                <Button variant='ghost' size='sm' onClick={goToNextMatch} disabled={searchMatches.length === 0} className='h-8 px-2'>
                                    <ChevronDown className='size-4' />
                                </Button>
                                <Button variant='ghost' size='sm' onClick={toggleSearch} className='h-8 px-2'>
                                    <X className='size-4' />
                                </Button>
                            </div>
                        )}

                        {/* Truncation warning */}
                        {contentInfo?.truncated && (
                            <div className='flex items-center gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400'>
                                <AlertTriangle className='size-4 shrink-0' />
                                <span>
                                    File is larger than 1MB. Showing first {formatSize(MAX_PREVIEW_SIZE)} of {formatSize(contentInfo.contentLength)}.
                                </span>
                            </div>
                        )}

                        {/* Content viewer */}
                        <div className='min-h-0 flex-1 overflow-auto rounded-md border bg-muted/20 font-mono text-sm' style={{ maxHeight: '50vh' }}>
                            <pre
                                ref={contentRef}
                                className={`p-4 ${wordWrap ? 'break-all whitespace-pre-wrap' : 'whitespace-pre'}`}
                                data-testid='content-viewer'
                            >
                                {highlightedContent}
                            </pre>
                        </div>

                        {/* File info */}
                        <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
                            <Badge variant='secondary'>{language}</Badge>
                            <Badge variant='secondary'>{lineCount} lines</Badge>
                            {contentInfo && <Badge variant='secondary'>{formatSize(contentInfo.contentLength)}</Badge>}
                            {contentInfo?.contentType && <Badge variant='outline'>{contentInfo.contentType}</Badge>}
                        </div>
                    </div>
                )}

                <DialogFooter>
                    <Button onClick={handleClose} data-testid='close-preview-btn'>
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
