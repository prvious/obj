import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Search, Loader2, FileIcon, FolderOpen, Clock, X, AlertCircle, Bookmark, Save } from 'lucide-react';

import { useGlobalSearch } from '@/hooks/queries';
import { useSavedSearches, useMarkSavedSearchUsed } from '@/hooks/use-saved-searches';
import type { SearchResult, SearchHistoryEntry, BucketSearchResults, SavedSearch } from '@/types';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SaveSearchDialog } from '@/components/save-search-dialog';

const SEARCH_HISTORY_KEY = 'obj-search-history';
const MAX_HISTORY_ENTRIES = 10;

interface GlobalSearchDialogProps {
    isOpen: boolean;
    onClose: () => void;
    connectionId: string;
}

function formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function formatDate(isoDate: string): string {
    try {
        const date = new Date(isoDate);
        return date.toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    } catch {
        return isoDate;
    }
}

function HighlightedText({ text, matchStart, matchEnd }: { text: string; matchStart: number; matchEnd: number }) {
    if (matchStart >= matchEnd || matchStart < 0 || matchEnd > text.length) {
        return <span>{text}</span>;
    }

    const before = text.slice(0, matchStart);
    const match = text.slice(matchStart, matchEnd);
    const after = text.slice(matchEnd);

    return (
        <span>
            {before}
            <mark className='rounded bg-yellow-200 px-0.5 dark:bg-yellow-800'>{match}</mark>
            {after}
        </span>
    );
}

function SearchResultItem({ result, onClick }: { result: SearchResult; onClick: () => void }) {
    const fileName = result.key.split('/').pop() || result.key;

    return (
        <button onClick={onClick} className='flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-accent'>
            <FileIcon className='size-4 shrink-0 text-muted-foreground' />
            <div className='min-w-0 flex-1'>
                <div className='truncate text-sm font-medium'>
                    <HighlightedText
                        text={fileName}
                        matchStart={Math.max(0, result.matchStart - (result.key.length - fileName.length))}
                        matchEnd={Math.max(0, result.matchEnd - (result.key.length - fileName.length))}
                    />
                </div>
                <div className='truncate text-xs text-muted-foreground'>{result.key}</div>
            </div>
            <div className='shrink-0 text-right'>
                <div className='text-xs text-muted-foreground'>{formatFileSize(result.size)}</div>
                <div className='text-xs text-muted-foreground'>{formatDate(result.lastModified)}</div>
            </div>
        </button>
    );
}

function BucketResultsGroup({
    bucketResults,
    onNavigate,
    defaultOpen = true,
}: {
    bucketResults: BucketSearchResults;
    onNavigate: (bucketName: string, objectKey: string) => void;
    defaultOpen?: boolean;
}) {
    const [isOpen, setIsOpen] = useState(defaultOpen);

    return (
        <Collapsible open={isOpen} onOpenChange={setIsOpen} className='rounded-lg border'>
            <CollapsibleTrigger className='flex w-full items-center justify-between p-3 transition-colors hover:bg-accent/50'>
                <div className='flex items-center gap-2'>
                    <FolderOpen className='size-4 text-muted-foreground' />
                    <span className='text-sm font-medium'>{bucketResults.bucketName}</span>
                    <Badge variant='secondary' className='text-xs'>
                        {bucketResults.resultCount} {bucketResults.resultCount === 1 ? 'result' : 'results'}
                        {bucketResults.hasMore && '+'}
                    </Badge>
                </div>
                {bucketResults.error && (
                    <Badge variant='destructive' className='text-xs'>
                        Error
                    </Badge>
                )}
            </CollapsibleTrigger>
            <CollapsibleContent>
                <div className='border-t'>
                    {bucketResults.error ? (
                        <div className='flex items-center gap-2 p-3 text-xs text-destructive'>
                            <AlertCircle className='size-4' />
                            <span>{bucketResults.error}</span>
                        </div>
                    ) : (
                        <div className='divide-y'>
                            {bucketResults.results.map((result, index) => (
                                <SearchResultItem
                                    key={`${result.bucketName}-${result.key}-${index}`}
                                    result={result}
                                    onClick={() => onNavigate(result.bucketName, result.key)}
                                />
                            ))}
                            {bucketResults.hasMore && (
                                <div className='p-2 text-center text-xs text-muted-foreground'>More results available in this bucket</div>
                            )}
                        </div>
                    )}
                </div>
            </CollapsibleContent>
        </Collapsible>
    );
}

function SearchHistory({ history, onSelect, onClear }: { history: SearchHistoryEntry[]; onSelect: (query: string) => void; onClear: () => void }) {
    if (history.length === 0) return null;

    return (
        <div className='space-y-2'>
            <div className='flex items-center justify-between px-1'>
                <div className='flex items-center gap-2 text-xs text-muted-foreground'>
                    <Clock className='size-3' />
                    Recent searches
                </div>
                <Button variant='ghost' size='sm' className='h-6 text-xs' onClick={onClear}>
                    Clear
                </Button>
            </div>
            <div className='space-y-1'>
                {history.slice(0, 5).map((entry, index) => (
                    <button
                        key={`${entry.query}-${index}`}
                        onClick={() => onSelect(entry.query)}
                        className='flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent'
                    >
                        <Search className='size-3 text-muted-foreground' />
                        <span className='flex-1 truncate'>{entry.query}</span>
                        <span className='text-xs text-muted-foreground'>{entry.resultCount} results</span>
                    </button>
                ))}
            </div>
        </div>
    );
}

function SavedSearchesList({ savedSearches, onSelect }: { savedSearches: SavedSearch[]; onSelect: (search: SavedSearch) => void }) {
    if (savedSearches.length === 0) return null;

    return (
        <div className='space-y-2'>
            <div className='flex items-center gap-2 px-1 text-xs text-muted-foreground'>
                <Bookmark className='size-3' />
                Saved searches
            </div>
            <div className='space-y-1'>
                {savedSearches.slice(0, 5).map((search) => (
                    <button
                        key={search.id}
                        onClick={() => onSelect(search)}
                        className='flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent'
                    >
                        <Bookmark className='size-3 text-primary' />
                        <div className='min-w-0 flex-1'>
                            <div className='truncate'>{search.name}</div>
                            <div className='truncate text-xs text-muted-foreground'>{search.query}</div>
                        </div>
                        {search.usageCount > 0 && (
                            <Badge variant='secondary' className='text-xs'>
                                {search.usageCount}
                            </Badge>
                        )}
                    </button>
                ))}
            </div>
        </div>
    );
}

export function GlobalSearchDialog({ isOpen, onClose, connectionId }: GlobalSearchDialogProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedQuery, setDebouncedQuery] = useState('');
    const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>([]);
    const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
    const navigate = useNavigate();

    // Saved searches
    const { data: savedSearchesData } = useSavedSearches({
        connectionId,
        sortBy: 'lastUsedAt',
        sortDirection: 'desc',
        limit: 10,
    });
    const markUsedMutation = useMarkSavedSearchUsed();
    const savedSearches = savedSearchesData?.searches ?? [];

    // Load search history from localStorage
    useEffect(() => {
        try {
            const stored = localStorage.getItem(SEARCH_HISTORY_KEY);
            if (stored) {
                const parsed = JSON.parse(stored) as SearchHistoryEntry[];
                // Filter to only show history for current connection
                setSearchHistory(parsed.filter((entry) => entry.connectionId === connectionId));
            }
        } catch {
            // Ignore parse errors
        }
    }, [connectionId]);

    // Debounce search query
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedQuery(searchQuery);
        }, 300);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    // Use the search query hook
    const {
        data: searchResults,
        isLoading,
        error,
    } = useGlobalSearch(connectionId, debouncedQuery, {
        enabled: debouncedQuery.length >= 2,
    });

    // Save to history when search completes
    useEffect(() => {
        if (searchResults && debouncedQuery.length >= 2) {
            const newEntry: SearchHistoryEntry = {
                query: debouncedQuery,
                timestamp: new Date().toISOString(),
                resultCount: searchResults.totalCount,
                connectionId,
            };

            setSearchHistory((prev) => {
                // Remove duplicate queries
                const filtered = prev.filter((entry) => entry.query !== debouncedQuery);
                const updated = [newEntry, ...filtered].slice(0, MAX_HISTORY_ENTRIES);

                // Save to localStorage
                try {
                    const allHistory = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || '[]') as SearchHistoryEntry[];
                    const otherConnections = allHistory.filter((entry) => entry.connectionId !== connectionId);
                    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify([...updated, ...otherConnections]));
                } catch {
                    // Ignore save errors
                }

                return updated;
            });
        }
    }, [searchResults, debouncedQuery, connectionId]);

    const handleNavigate = useCallback(
        (bucketName: string, objectKey: string) => {
            // Extract the folder path from the object key
            const lastSlashIndex = objectKey.lastIndexOf('/');
            const prefix = lastSlashIndex > 0 ? objectKey.substring(0, lastSlashIndex + 1) : '';

            // Navigate to the bucket view with the prefix
            navigate({
                to: '/$connectionId/buckets/$bucketName',
                params: { connectionId, bucketName },
                search: prefix ? { prefix } : undefined,
            });
            onClose();
        },
        [navigate, connectionId, onClose],
    );

    const handleClearHistory = useCallback(() => {
        setSearchHistory([]);
        try {
            const allHistory = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || '[]') as SearchHistoryEntry[];
            const otherConnections = allHistory.filter((entry) => entry.connectionId !== connectionId);
            localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(otherConnections));
        } catch {
            // Ignore errors
        }
    }, [connectionId]);

    const handleSelectHistoryEntry = useCallback((query: string) => {
        setSearchQuery(query);
    }, []);

    // Handle selecting a saved search
    const handleSelectSavedSearch = useCallback(
        (search: SavedSearch) => {
            setSearchQuery(search.query);
            // Mark as used in background
            markUsedMutation.mutate(search.id);
        },
        [markUsedMutation],
    );

    // Close dialog and reset state
    const handleClose = useCallback(() => {
        setSearchQuery('');
        setDebouncedQuery('');
        onClose();
    }, [onClose]);

    // Filter buckets with results
    const bucketsWithResults = useMemo(() => {
        if (!searchResults) return [];
        return searchResults.buckets.filter((b) => b.results.length > 0 || b.error);
    }, [searchResults]);

    const showHistory = !debouncedQuery && searchHistory.length > 0;
    const showSavedSearches = !debouncedQuery && savedSearches.length > 0;
    const showResults = debouncedQuery.length >= 2 && !isLoading;
    const showNoResults = showResults && searchResults && searchResults.totalCount === 0;
    const canSaveSearch = debouncedQuery.length >= 2;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
            <DialogContent className='flex max-h-[80vh] flex-col sm:max-w-2xl' showCloseButton={true}>
                <DialogHeader>
                    <DialogTitle>Search All Buckets</DialogTitle>
                    <DialogDescription>Search for files and folders across all buckets in this connection.</DialogDescription>
                </DialogHeader>

                <div className='flex items-center gap-2'>
                    <div className='relative flex-1'>
                        <Search className='absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground' />
                        <Input
                            placeholder='Search for files...'
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className='pr-9 pl-9'
                            autoFocus
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className='absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground'
                            >
                                <X className='size-4' />
                            </button>
                        )}
                    </div>
                    {canSaveSearch && (
                        <Tooltip>
                            <TooltipTrigger
                                render={
                                    <Button variant='outline' size='sm' onClick={() => setIsSaveDialogOpen(true)} className='shrink-0'>
                                        <Save className='size-4' />
                                    </Button>
                                }
                            />
                            <TooltipContent>Save this search</TooltipContent>
                        </Tooltip>
                    )}
                </div>

                <ScrollArea className='max-h-[50vh] min-h-[200px] flex-1'>
                    <div className='space-y-4 pr-4'>
                        {/* Loading state */}
                        {isLoading && (
                            <div className='flex items-center justify-center py-8'>
                                <Loader2 className='size-6 animate-spin text-muted-foreground' />
                                <span className='ml-2 text-sm text-muted-foreground'>Searching...</span>
                            </div>
                        )}

                        {/* Error state */}
                        {error && (
                            <div className='flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive'>
                                <AlertCircle className='size-4' />
                                <span>{error instanceof Error ? error.message : 'Search failed'}</span>
                            </div>
                        )}

                        {/* Saved searches */}
                        {showSavedSearches && <SavedSearchesList savedSearches={savedSearches} onSelect={handleSelectSavedSearch} />}

                        {/* Search history */}
                        {showHistory && <SearchHistory history={searchHistory} onSelect={handleSelectHistoryEntry} onClear={handleClearHistory} />}

                        {/* No results */}
                        {showNoResults && (
                            <div className='flex flex-col items-center justify-center py-8 text-center'>
                                <Search className='mb-2 size-8 text-muted-foreground' />
                                <p className='text-sm text-muted-foreground'>No results found for "{debouncedQuery}"</p>
                                <p className='mt-1 text-xs text-muted-foreground'>Try a different search term</p>
                            </div>
                        )}

                        {/* Search results */}
                        {showResults && searchResults && searchResults.totalCount > 0 && (
                            <div className='space-y-4'>
                                {/* Summary */}
                                <div className='flex items-center justify-between px-1 text-xs text-muted-foreground'>
                                    <span>
                                        Found {searchResults.totalCount} {searchResults.totalCount === 1 ? 'result' : 'results'} in{' '}
                                        {searchResults.bucketsSearched} {searchResults.bucketsSearched === 1 ? 'bucket' : 'buckets'}
                                    </span>
                                    <span>{searchResults.durationMs}ms</span>
                                </div>

                                {/* Truncation warning */}
                                {searchResults.truncated && (
                                    <div className='flex items-center gap-2 rounded-md bg-amber-50 p-2 text-xs text-amber-600 dark:bg-amber-900/20 dark:text-amber-400'>
                                        <AlertCircle className='size-3' />
                                        <span>Results are limited. Refine your search for more specific results.</span>
                                    </div>
                                )}

                                {/* Bucket groups */}
                                <div className='space-y-2'>
                                    {bucketsWithResults.map((bucketResults, index) => (
                                        <BucketResultsGroup
                                            key={bucketResults.bucketName}
                                            bucketResults={bucketResults}
                                            onNavigate={handleNavigate}
                                            defaultOpen={index < 3}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Initial state */}
                        {!debouncedQuery && !showHistory && !showSavedSearches && (
                            <div className='flex flex-col items-center justify-center py-8 text-center'>
                                <Search className='mb-2 size-8 text-muted-foreground' />
                                <p className='text-sm text-muted-foreground'>Start typing to search across all buckets</p>
                                <p className='mt-1 text-xs text-muted-foreground'>Minimum 2 characters required</p>
                            </div>
                        )}

                        {/* Short query */}
                        {debouncedQuery.length > 0 && debouncedQuery.length < 2 && (
                            <div className='flex flex-col items-center justify-center py-8 text-center'>
                                <p className='text-sm text-muted-foreground'>Type at least 2 characters to search</p>
                            </div>
                        )}
                    </div>
                </ScrollArea>
            </DialogContent>

            {/* Save search dialog */}
            <SaveSearchDialog isOpen={isSaveDialogOpen} onClose={() => setIsSaveDialogOpen(false)} query={debouncedQuery} connectionId={connectionId} />
        </Dialog>
    );
}
