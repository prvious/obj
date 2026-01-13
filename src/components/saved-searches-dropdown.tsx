import { useState } from 'react';
import { Bookmark, MoreHorizontal, Trash2, Edit, Clock, TrendingUp, Search, Download, Upload } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    DropdownMenuSub,
    DropdownMenuSubTrigger,
    DropdownMenuSubContent,
} from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

import {
    useSavedSearches,
    useDeleteSavedSearch,
    useMarkSavedSearchUsed,
    useExportSavedSearches,
    downloadSavedSearchesExport,
} from '@/hooks/use-saved-searches';
import type { SavedSearch } from '@/types/saved-search';
import { ImportSavedSearchesDialog } from './import-saved-searches-dialog';

interface SavedSearchesDropdownProps {
    connectionId?: string;
    onSelect: (search: SavedSearch) => void;
    onEdit?: (search: SavedSearch) => void;
}

export function SavedSearchesDropdown({ connectionId, onSelect, onEdit }: SavedSearchesDropdownProps) {
    const [isImportOpen, setIsImportOpen] = useState(false);
    const { data, isLoading } = useSavedSearches({
        connectionId,
        sortBy: 'lastUsedAt',
        sortDirection: 'desc',
        limit: 20,
    });
    const deleteMutation = useDeleteSavedSearch();
    const markUsedMutation = useMarkSavedSearchUsed();
    const exportMutation = useExportSavedSearches();

    const handleSelect = async (search: SavedSearch) => {
        onSelect(search);
        // Mark as used in background
        markUsedMutation.mutate(search.id);
    };

    const handleDelete = async (e: React.MouseEvent, search: SavedSearch) => {
        e.stopPropagation();
        if (confirm(`Delete saved search "${search.name}"?`)) {
            deleteMutation.mutate(search.id);
        }
    };

    const handleEdit = (e: React.MouseEvent, search: SavedSearch) => {
        e.stopPropagation();
        onEdit?.(search);
    };

    const handleExportAll = async () => {
        try {
            const exportData = await exportMutation.mutateAsync(undefined);
            downloadSavedSearchesExport(exportData);
        } catch (error) {
            console.error('Failed to export saved searches:', error);
        }
    };

    const searches = data?.searches ?? [];
    const hasSearches = searches.length > 0;

    // Split into recent (by lastUsedAt) and popular (by usageCount)
    const recentSearches = [...searches]
        .filter((s) => s.lastUsedAt)
        .sort((a, b) => (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? ''))
        .slice(0, 5);

    const popularSearches = [...searches].sort((a, b) => b.usageCount - a.usageCount).slice(0, 5);

    return (
        <>
            <DropdownMenu>
                <Tooltip>
                    <TooltipTrigger
                        render={
                            <DropdownMenuTrigger
                                render={
                                    <Button variant='ghost' size='sm' className='h-8 px-2'>
                                        <Bookmark className='size-4' />
                                        {hasSearches && (
                                            <Badge variant='secondary' className='ml-1 h-4 px-1 text-xs'>
                                                {data?.totalCount}
                                            </Badge>
                                        )}
                                    </Button>
                                }
                            />
                        }
                    />
                    <TooltipContent>Saved Searches</TooltipContent>
                </Tooltip>

                <DropdownMenuContent className='w-72' align='end'>
                    <DropdownMenuLabel>Saved Searches</DropdownMenuLabel>
                    <DropdownMenuSeparator />

                    {isLoading && <div className='px-2 py-4 text-center text-xs text-muted-foreground'>Loading...</div>}

                    {!isLoading && !hasSearches && <div className='px-2 py-4 text-center text-xs text-muted-foreground'>No saved searches yet</div>}

                    {!isLoading && hasSearches && (
                        <ScrollArea className='max-h-80'>
                            {recentSearches.length > 0 && (
                                <>
                                    <DropdownMenuLabel className='flex items-center gap-1 text-xs text-muted-foreground'>
                                        <Clock className='size-3' />
                                        Recent
                                    </DropdownMenuLabel>
                                    {recentSearches.map((search) => (
                                        <SavedSearchItem
                                            key={search.id}
                                            search={search}
                                            onSelect={handleSelect}
                                            onDelete={handleDelete}
                                            onEdit={onEdit ? handleEdit : undefined}
                                        />
                                    ))}
                                    <DropdownMenuSeparator />
                                </>
                            )}

                            {popularSearches.length > 0 && (
                                <>
                                    <DropdownMenuLabel className='flex items-center gap-1 text-xs text-muted-foreground'>
                                        <TrendingUp className='size-3' />
                                        Popular
                                    </DropdownMenuLabel>
                                    {popularSearches.map((search) => (
                                        <SavedSearchItem
                                            key={`popular-${search.id}`}
                                            search={search}
                                            onSelect={handleSelect}
                                            onDelete={handleDelete}
                                            onEdit={onEdit ? handleEdit : undefined}
                                        />
                                    ))}
                                </>
                            )}
                        </ScrollArea>
                    )}

                    <DropdownMenuSeparator />

                    <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                            <MoreHorizontal className='mr-2 size-4' />
                            More options
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent>
                            <DropdownMenuItem onClick={handleExportAll} disabled={!hasSearches || exportMutation.isPending}>
                                <Download className='mr-2 size-4' />
                                Export all
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setIsImportOpen(true)}>
                                <Upload className='mr-2 size-4' />
                                Import
                            </DropdownMenuItem>
                        </DropdownMenuSubContent>
                    </DropdownMenuSub>
                </DropdownMenuContent>
            </DropdownMenu>

            <ImportSavedSearchesDialog isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} connectionId={connectionId} />
        </>
    );
}

interface SavedSearchItemProps {
    search: SavedSearch;
    onSelect: (search: SavedSearch) => void;
    onDelete: (e: React.MouseEvent, search: SavedSearch) => void;
    onEdit?: (e: React.MouseEvent, search: SavedSearch) => void;
}

function SavedSearchItem({ search, onSelect, onDelete, onEdit }: SavedSearchItemProps) {
    return (
        <DropdownMenuItem onClick={() => onSelect(search)} className='group flex items-center gap-2'>
            <Search className='size-4 shrink-0 text-muted-foreground' />
            <div className='min-w-0 flex-1'>
                <div className='truncate text-sm'>{search.name}</div>
                <div className='truncate text-xs text-muted-foreground'>{search.query}</div>
            </div>
            <div className='flex items-center gap-1 opacity-0 group-hover:opacity-100'>
                {onEdit && (
                    <Button variant='ghost' size='sm' className='h-6 w-6 p-0' onClick={(e) => onEdit(e, search)}>
                        <Edit className='size-3' />
                    </Button>
                )}
                <Button variant='ghost' size='sm' className='h-6 w-6 p-0 text-destructive hover:text-destructive' onClick={(e) => onDelete(e, search)}>
                    <Trash2 className='size-3' />
                </Button>
            </div>
        </DropdownMenuItem>
    );
}
