import { RefreshCw, Search, X } from 'lucide-react';
import { useState, useRef, useEffect, useCallback, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export interface ToolbarLeftGroupProps {
    /** Whether the refresh action is in progress */
    isLoading?: boolean;
    /** Callback when refresh button is clicked */
    onRefresh: () => void;
    /** Current search/filter value */
    searchValue?: string;
    /** Callback when search value changes */
    onSearchChange?: (value: string) => void;
    /** Placeholder text for the search input */
    searchPlaceholder?: string;
    /** Whether the search input is disabled */
    searchDisabled?: boolean;
    /** Whether to show the refresh button */
    showRefresh?: boolean;
    /** Whether to show the search input */
    showSearch?: boolean;
    /** Label for the refresh button */
    refreshLabel?: string;
    /** Whether search input should be expanded by default */
    defaultExpanded?: boolean;
    /** Custom class name */
    className?: string;
    /** Filter panel component to render after search */
    filterPanel?: ReactNode;
}

/**
 * ToolbarLeftGroup - A reusable left-side toolbar group with a refresh button,
 * expandable search input, and optional filter panel.
 *
 * Features:
 * - Refresh button with loading state (spinning icon)
 * - Expandable/collapsible search input
 * - Keyboard shortcuts support (Escape to collapse search)
 * - Smooth transition animations
 * - Optional filter panel slot for advanced filtering (e.g., ObjectFilterPanel)
 */
export function ToolbarLeftGroup({
    isLoading = false,
    onRefresh,
    searchValue = '',
    onSearchChange,
    searchPlaceholder = 'Search...',
    searchDisabled = false,
    showRefresh = true,
    showSearch = true,
    refreshLabel = 'Refresh',
    defaultExpanded = false,
    className = '',
    filterPanel,
}: ToolbarLeftGroupProps) {
    const [isSearchExpanded, setIsSearchExpanded] = useState(defaultExpanded);
    const [internalSearchValue, setInternalSearchValue] = useState(searchValue);
    const searchInputRef = useRef<HTMLInputElement>(null);

    // Sync internal search value with prop
    useEffect(() => {
        setInternalSearchValue(searchValue);
    }, [searchValue]);

    // Focus input when expanded
    useEffect(() => {
        if (isSearchExpanded && searchInputRef.current) {
            // Small delay to ensure the input is rendered
            const timeoutId = setTimeout(() => {
                searchInputRef.current?.focus();
            }, 50);
            return () => clearTimeout(timeoutId);
        }
    }, [isSearchExpanded]);

    const handleSearchChange = useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            const value = e.target.value;
            setInternalSearchValue(value);
            onSearchChange?.(value);
        },
        [onSearchChange],
    );

    const handleCollapseSearch = useCallback(() => {
        setIsSearchExpanded(false);
        setInternalSearchValue('');
        onSearchChange?.('');
    }, [onSearchChange]);

    const handleExpandSearch = useCallback(() => {
        setIsSearchExpanded(true);
    }, []);

    const handleSearchKeyDown = useCallback(
        (e: React.KeyboardEvent<HTMLInputElement>) => {
            if (e.key === 'Escape') {
                handleCollapseSearch();
            }
        },
        [handleCollapseSearch],
    );

    return (
        <div className={`flex items-center gap-2 ${className}`} data-testid='toolbar-left-group'>
            {/* Refresh Button with Loading State */}
            {showRefresh && (
                <Tooltip>
                    <TooltipTrigger
                        render={
                            <Button variant='outline' size='sm' onClick={onRefresh} disabled={isLoading} data-testid='toolbar-refresh-btn'>
                                <RefreshCw className={`size-4 ${isLoading ? 'animate-spin' : ''}`} data-testid='refresh-icon' />
                                {refreshLabel}
                            </Button>
                        }
                    />
                    <TooltipContent>{isLoading ? 'Refreshing...' : 'Refresh data'}</TooltipContent>
                </Tooltip>
            )}

            {/* Expandable Search Input */}
            {showSearch && (
                <>
                    {isSearchExpanded ? (
                        <div className='flex animate-in items-center gap-2 duration-200 fade-in-0 slide-in-from-left-2' data-testid='search-expanded'>
                            <InputGroup className='w-48'>
                                <InputGroupAddon align='inline-start'>
                                    <Search className='size-3.5 text-muted-foreground' />
                                </InputGroupAddon>
                                <InputGroupInput
                                    ref={searchInputRef}
                                    placeholder={searchPlaceholder}
                                    value={internalSearchValue}
                                    onChange={handleSearchChange}
                                    onKeyDown={handleSearchKeyDown}
                                    disabled={searchDisabled}
                                    data-testid='toolbar-search-input'
                                />
                                <InputGroupAddon align='inline-end'>
                                    <Button variant='ghost' size='xs' onClick={handleCollapseSearch} className='size-5 p-0' data-testid='collapse-search-btn'>
                                        <X className='size-3' />
                                    </Button>
                                </InputGroupAddon>
                            </InputGroup>
                            {internalSearchValue && <span className='text-xs whitespace-nowrap text-muted-foreground'>Press Escape to clear</span>}
                        </div>
                    ) : (
                        <Tooltip>
                            <TooltipTrigger
                                render={
                                    <Button
                                        variant='outline'
                                        size='icon-sm'
                                        onClick={handleExpandSearch}
                                        disabled={searchDisabled}
                                        data-testid='expand-search-btn'
                                    >
                                        <Search className='size-4' />
                                    </Button>
                                }
                            />
                            <TooltipContent>Search</TooltipContent>
                        </Tooltip>
                    )}
                </>
            )}

            {/* Filter Panel */}
            {filterPanel}
        </div>
    );
}
