import { useState, useCallback, useMemo, useEffect } from 'react';
import { Filter, X, ChevronDown, ChevronUp, Save, FolderOpen, Trash2, RotateCcw, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

import type { ObjectFilterConfig, FilterPreset, SizeUnit, FilterLogic } from '@/types/filter';
import { DEFAULT_FILTER_CONFIG, STORAGE_CLASS_OPTIONS, COMMON_EXTENSIONS, FILTER_PRESETS_KEY, hasActiveFilters, countActiveFilters } from '@/types/filter';
import type { StorageClass } from '@/types/object';

interface ObjectFilterPanelProps {
    /** Current filter configuration */
    filterConfig: ObjectFilterConfig;
    /** Callback when filter changes */
    onFilterChange: (config: ObjectFilterConfig) => void;
    /** Number of items matching the current filter */
    matchingCount?: number;
    /** Total number of items */
    totalCount?: number;
}

const SIZE_UNITS: SizeUnit[] = ['B', 'KB', 'MB', 'GB', 'TB'];

const NAME_MATCH_OPTIONS = [
    { value: 'starts-with', label: 'Starts with' },
    { value: 'contains', label: 'Contains' },
    { value: 'ends-with', label: 'Ends with' },
    { value: 'exact', label: 'Exact match' },
] as const;

export function ObjectFilterPanel({ filterConfig, onFilterChange, matchingCount, totalCount }: ObjectFilterPanelProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['name', 'size']));

    // Preset management state
    const [presets, setPresets] = useState<FilterPreset[]>([]);
    const [savePresetDialogOpen, setSavePresetDialogOpen] = useState(false);
    const [loadPresetDialogOpen, setLoadPresetDialogOpen] = useState(false);
    const [newPresetName, setNewPresetName] = useState('');
    const [newPresetDescription, setNewPresetDescription] = useState('');

    // Load presets from localStorage on mount
    useEffect(() => {
        try {
            const stored = localStorage.getItem(FILTER_PRESETS_KEY);
            if (stored) {
                setPresets(JSON.parse(stored));
            }
        } catch {
            // Ignore parsing errors
        }
    }, []);

    // Save presets to localStorage when they change
    const savePresetsToStorage = useCallback((updatedPresets: FilterPreset[]) => {
        try {
            localStorage.setItem(FILTER_PRESETS_KEY, JSON.stringify(updatedPresets));
            setPresets(updatedPresets);
        } catch {
            // Ignore storage errors
        }
    }, []);

    const toggleSection = useCallback((section: string) => {
        setExpandedSections((prev) => {
            const newSet = new Set(prev);
            if (newSet.has(section)) {
                newSet.delete(section);
            } else {
                newSet.add(section);
            }
            return newSet;
        });
    }, []);

    const activeFilterCount = useMemo(() => countActiveFilters(filterConfig), [filterConfig]);
    const hasFilters = useMemo(() => hasActiveFilters(filterConfig), [filterConfig]);

    const handleReset = useCallback(() => {
        onFilterChange(DEFAULT_FILTER_CONFIG);
    }, [onFilterChange]);

    const handleNameFilterChange = useCallback(
        (value: string) => {
            onFilterChange({ ...filterConfig, nameFilter: value });
        },
        [filterConfig, onFilterChange],
    );

    const handleNameMatchModeChange = useCallback(
        (value: string | null) => {
            if (!value) return;
            onFilterChange({ ...filterConfig, nameMatchMode: value as ObjectFilterConfig['nameMatchMode'] });
        },
        [filterConfig, onFilterChange],
    );

    const handleSizeMinChange = useCallback(
        (value: string) => {
            const numValue = value ? parseFloat(value) : undefined;
            onFilterChange({
                ...filterConfig,
                sizeRange: {
                    ...filterConfig.sizeRange,
                    minValue: numValue,
                    minUnit: filterConfig.sizeRange?.minUnit ?? 'KB',
                    maxUnit: filterConfig.sizeRange?.maxUnit ?? 'MB',
                },
            });
        },
        [filterConfig, onFilterChange],
    );

    const handleSizeMaxChange = useCallback(
        (value: string) => {
            const numValue = value ? parseFloat(value) : undefined;
            onFilterChange({
                ...filterConfig,
                sizeRange: {
                    ...filterConfig.sizeRange,
                    maxValue: numValue,
                    minUnit: filterConfig.sizeRange?.minUnit ?? 'KB',
                    maxUnit: filterConfig.sizeRange?.maxUnit ?? 'MB',
                },
            });
        },
        [filterConfig, onFilterChange],
    );

    const handleSizeMinUnitChange = useCallback(
        (value: string | null) => {
            if (!value) return;
            onFilterChange({
                ...filterConfig,
                sizeRange: {
                    ...filterConfig.sizeRange,
                    minUnit: value as SizeUnit,
                    maxUnit: filterConfig.sizeRange?.maxUnit ?? 'MB',
                },
            });
        },
        [filterConfig, onFilterChange],
    );

    const handleSizeMaxUnitChange = useCallback(
        (value: string | null) => {
            if (!value) return;
            onFilterChange({
                ...filterConfig,
                sizeRange: {
                    ...filterConfig.sizeRange,
                    maxUnit: value as SizeUnit,
                    minUnit: filterConfig.sizeRange?.minUnit ?? 'KB',
                },
            });
        },
        [filterConfig, onFilterChange],
    );

    const handleStartDateChange = useCallback(
        (value: string) => {
            onFilterChange({
                ...filterConfig,
                dateRange: {
                    ...filterConfig.dateRange,
                    startDate: value || undefined,
                },
            });
        },
        [filterConfig, onFilterChange],
    );

    const handleEndDateChange = useCallback(
        (value: string) => {
            onFilterChange({
                ...filterConfig,
                dateRange: {
                    ...filterConfig.dateRange,
                    endDate: value || undefined,
                },
            });
        },
        [filterConfig, onFilterChange],
    );

    const handleStorageClassToggle = useCallback(
        (storageClass: StorageClass) => {
            const currentClasses = filterConfig.storageClasses ?? [];
            const newClasses = currentClasses.includes(storageClass) ? currentClasses.filter((sc) => sc !== storageClass) : [...currentClasses, storageClass];
            onFilterChange({ ...filterConfig, storageClasses: newClasses });
        },
        [filterConfig, onFilterChange],
    );

    const handleExtensionToggle = useCallback(
        (extension: string) => {
            const currentExtensions = filterConfig.extensions ?? [];
            const newExtensions = currentExtensions.includes(extension)
                ? currentExtensions.filter((ext) => ext !== extension)
                : [...currentExtensions, extension];
            onFilterChange({ ...filterConfig, extensions: newExtensions });
        },
        [filterConfig, onFilterChange],
    );

    const handleLogicChange = useCallback(
        (logic: FilterLogic) => {
            onFilterChange({ ...filterConfig, logic });
        },
        [filterConfig, onFilterChange],
    );

    const handleSavePreset = useCallback(() => {
        if (!newPresetName.trim()) return;

        const newPreset: FilterPreset = {
            id: `preset-${Date.now()}`,
            name: newPresetName.trim(),
            description: newPresetDescription.trim() || undefined,
            config: { ...filterConfig },
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };

        savePresetsToStorage([...presets, newPreset]);
        setNewPresetName('');
        setNewPresetDescription('');
        setSavePresetDialogOpen(false);
    }, [newPresetName, newPresetDescription, filterConfig, presets, savePresetsToStorage]);

    const handleLoadPreset = useCallback(
        (preset: FilterPreset) => {
            onFilterChange(preset.config);
            setLoadPresetDialogOpen(false);
        },
        [onFilterChange],
    );

    const handleDeletePreset = useCallback(
        (presetId: string) => {
            const updatedPresets = presets.filter((p) => p.id !== presetId);
            savePresetsToStorage(updatedPresets);
        },
        [presets, savePresetsToStorage],
    );

    return (
        <>
            <Popover open={isOpen} onOpenChange={setIsOpen}>
                <PopoverTrigger
                    render={
                        <Button variant={hasFilters ? 'default' : 'outline'} size='sm' data-testid='filter-panel-trigger'>
                            <Filter className='size-4' />
                            Filters
                            {activeFilterCount > 0 && (
                                <Badge variant='secondary' className='ml-1.5 h-5 px-1.5 text-xs'>
                                    {activeFilterCount}
                                </Badge>
                            )}
                        </Button>
                    }
                />
                <PopoverContent className='w-96 p-0' align='start' data-testid='filter-panel'>
                    {/* Header */}
                    <div className='flex items-center justify-between border-b p-3'>
                        <div className='flex items-center gap-2'>
                            <Filter className='size-4 text-muted-foreground' />
                            <span className='text-sm font-medium'>Advanced Filters</span>
                            {matchingCount !== undefined && totalCount !== undefined && (
                                <span className='text-xs text-muted-foreground'>
                                    ({matchingCount} of {totalCount})
                                </span>
                            )}
                        </div>
                        <div className='flex items-center gap-1'>
                            <Button
                                variant='ghost'
                                size='sm'
                                onClick={() => setSavePresetDialogOpen(true)}
                                disabled={!hasFilters}
                                title='Save as preset'
                                className='h-7 px-2'
                                data-testid='save-preset-btn'
                            >
                                <Save className='size-3.5' />
                            </Button>
                            <Button
                                variant='ghost'
                                size='sm'
                                onClick={() => setLoadPresetDialogOpen(true)}
                                disabled={presets.length === 0}
                                title='Load preset'
                                className='h-7 px-2'
                                data-testid='load-preset-btn'
                            >
                                <FolderOpen className='size-3.5' />
                            </Button>
                            <Button
                                variant='ghost'
                                size='sm'
                                onClick={handleReset}
                                disabled={!hasFilters}
                                title='Reset all filters'
                                className='h-7 px-2'
                                data-testid='reset-filters-btn'
                            >
                                <RotateCcw className='size-3.5' />
                            </Button>
                        </div>
                    </div>

                    {/* Filter Logic Toggle */}
                    <div className='flex items-center justify-between border-b px-3 py-2'>
                        <span className='text-xs text-muted-foreground'>Combine filters with:</span>
                        <div className='flex items-center gap-1 rounded-md border p-0.5'>
                            <Button
                                variant={filterConfig.logic === 'AND' ? 'secondary' : 'ghost'}
                                size='sm'
                                onClick={() => handleLogicChange('AND')}
                                className='h-6 px-2 text-xs'
                                data-testid='logic-and-btn'
                            >
                                AND
                            </Button>
                            <Button
                                variant={filterConfig.logic === 'OR' ? 'secondary' : 'ghost'}
                                size='sm'
                                onClick={() => handleLogicChange('OR')}
                                className='h-6 px-2 text-xs'
                                data-testid='logic-or-btn'
                            >
                                OR
                            </Button>
                        </div>
                    </div>

                    {/* Filter Sections */}
                    <div className='max-h-96 overflow-y-auto'>
                        {/* Name Filter */}
                        <Collapsible open={expandedSections.has('name')} onOpenChange={() => toggleSection('name')}>
                            <CollapsibleTrigger className='flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-muted/50'>
                                <span className='font-medium'>Name</span>
                                {filterConfig.nameFilter && (
                                    <Badge variant='outline' className='mr-2 h-5 text-xs'>
                                        Active
                                    </Badge>
                                )}
                                {expandedSections.has('name') ? <ChevronUp className='size-4' /> : <ChevronDown className='size-4' />}
                            </CollapsibleTrigger>
                            <CollapsibleContent className='border-t bg-muted/20 px-3 py-2'>
                                <div className='space-y-2'>
                                    <div className='flex gap-2'>
                                        <Select value={filterConfig.nameMatchMode ?? 'starts-with'} onValueChange={handleNameMatchModeChange}>
                                            <SelectTrigger className='w-28' data-testid='name-match-mode-select'>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {NAME_MATCH_OPTIONS.map((opt) => (
                                                    <SelectItem key={opt.value} value={opt.value}>
                                                        {opt.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <Input
                                            placeholder='Filter by name...'
                                            value={filterConfig.nameFilter ?? ''}
                                            onChange={(e) => handleNameFilterChange(e.target.value)}
                                            className='flex-1'
                                            data-testid='name-filter-input'
                                        />
                                    </div>
                                </div>
                            </CollapsibleContent>
                        </Collapsible>

                        {/* Size Filter */}
                        <Collapsible open={expandedSections.has('size')} onOpenChange={() => toggleSection('size')}>
                            <CollapsibleTrigger className='flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-muted/50'>
                                <span className='font-medium'>Size</span>
                                {(filterConfig.sizeRange?.minValue !== undefined || filterConfig.sizeRange?.maxValue !== undefined) && (
                                    <Badge variant='outline' className='mr-2 h-5 text-xs'>
                                        Active
                                    </Badge>
                                )}
                                {expandedSections.has('size') ? <ChevronUp className='size-4' /> : <ChevronDown className='size-4' />}
                            </CollapsibleTrigger>
                            <CollapsibleContent className='border-t bg-muted/20 px-3 py-2'>
                                <div className='space-y-2'>
                                    <div className='flex items-center gap-2'>
                                        <Label className='w-8 text-xs'>Min:</Label>
                                        <Input
                                            type='number'
                                            min={0}
                                            step={0.1}
                                            placeholder='0'
                                            value={filterConfig.sizeRange?.minValue ?? ''}
                                            onChange={(e) => handleSizeMinChange(e.target.value)}
                                            className='w-20'
                                            data-testid='size-min-input'
                                        />
                                        <Select value={filterConfig.sizeRange?.minUnit ?? 'KB'} onValueChange={handleSizeMinUnitChange}>
                                            <SelectTrigger className='w-16' data-testid='size-min-unit-select'>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {SIZE_UNITS.map((unit) => (
                                                    <SelectItem key={unit} value={unit}>
                                                        {unit}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className='flex items-center gap-2'>
                                        <Label className='w-8 text-xs'>Max:</Label>
                                        <Input
                                            type='number'
                                            min={0}
                                            step={0.1}
                                            placeholder='No limit'
                                            value={filterConfig.sizeRange?.maxValue ?? ''}
                                            onChange={(e) => handleSizeMaxChange(e.target.value)}
                                            className='w-20'
                                            data-testid='size-max-input'
                                        />
                                        <Select value={filterConfig.sizeRange?.maxUnit ?? 'MB'} onValueChange={handleSizeMaxUnitChange}>
                                            <SelectTrigger className='w-16' data-testid='size-max-unit-select'>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {SIZE_UNITS.map((unit) => (
                                                    <SelectItem key={unit} value={unit}>
                                                        {unit}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            </CollapsibleContent>
                        </Collapsible>

                        {/* Date Filter */}
                        <Collapsible open={expandedSections.has('date')} onOpenChange={() => toggleSection('date')}>
                            <CollapsibleTrigger className='flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-muted/50'>
                                <span className='font-medium'>Last Modified</span>
                                {(filterConfig.dateRange?.startDate || filterConfig.dateRange?.endDate) && (
                                    <Badge variant='outline' className='mr-2 h-5 text-xs'>
                                        Active
                                    </Badge>
                                )}
                                {expandedSections.has('date') ? <ChevronUp className='size-4' /> : <ChevronDown className='size-4' />}
                            </CollapsibleTrigger>
                            <CollapsibleContent className='border-t bg-muted/20 px-3 py-2'>
                                <div className='space-y-2'>
                                    <div className='flex items-center gap-2'>
                                        <Label className='w-10 text-xs'>From:</Label>
                                        <Input
                                            type='date'
                                            value={filterConfig.dateRange?.startDate ?? ''}
                                            onChange={(e) => handleStartDateChange(e.target.value)}
                                            className='flex-1'
                                            data-testid='date-start-input'
                                        />
                                    </div>
                                    <div className='flex items-center gap-2'>
                                        <Label className='w-10 text-xs'>To:</Label>
                                        <Input
                                            type='date'
                                            value={filterConfig.dateRange?.endDate ?? ''}
                                            onChange={(e) => handleEndDateChange(e.target.value)}
                                            className='flex-1'
                                            data-testid='date-end-input'
                                        />
                                    </div>
                                </div>
                            </CollapsibleContent>
                        </Collapsible>

                        {/* Storage Class Filter */}
                        <Collapsible open={expandedSections.has('storageClass')} onOpenChange={() => toggleSection('storageClass')}>
                            <CollapsibleTrigger className='flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-muted/50'>
                                <span className='font-medium'>Storage Class</span>
                                {(filterConfig.storageClasses?.length ?? 0) > 0 && (
                                    <Badge variant='outline' className='mr-2 h-5 text-xs'>
                                        {filterConfig.storageClasses?.length}
                                    </Badge>
                                )}
                                {expandedSections.has('storageClass') ? <ChevronUp className='size-4' /> : <ChevronDown className='size-4' />}
                            </CollapsibleTrigger>
                            <CollapsibleContent className='border-t bg-muted/20 px-3 py-2'>
                                <div className='grid grid-cols-2 gap-2'>
                                    {STORAGE_CLASS_OPTIONS.map((sc) => (
                                        <label key={sc} className='flex cursor-pointer items-center gap-2 text-xs'>
                                            <Checkbox
                                                checked={filterConfig.storageClasses?.includes(sc) ?? false}
                                                onCheckedChange={() => handleStorageClassToggle(sc)}
                                                data-testid={`storage-class-${sc.toLowerCase()}`}
                                            />
                                            <span className='truncate' title={sc}>
                                                {sc.replace(/_/g, ' ')}
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </CollapsibleContent>
                        </Collapsible>

                        {/* Extension Filter */}
                        <Collapsible open={expandedSections.has('extensions')} onOpenChange={() => toggleSection('extensions')}>
                            <CollapsibleTrigger className='flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-muted/50'>
                                <span className='font-medium'>File Extension</span>
                                {(filterConfig.extensions?.length ?? 0) > 0 && (
                                    <Badge variant='outline' className='mr-2 h-5 text-xs'>
                                        {filterConfig.extensions?.length}
                                    </Badge>
                                )}
                                {expandedSections.has('extensions') ? <ChevronUp className='size-4' /> : <ChevronDown className='size-4' />}
                            </CollapsibleTrigger>
                            <CollapsibleContent className='border-t bg-muted/20 px-3 py-2'>
                                <div className='space-y-3'>
                                    {/* Extension Categories */}
                                    {Object.entries(COMMON_EXTENSIONS).map(([category, extensions]) => (
                                        <div key={category}>
                                            <Label className='mb-1.5 block text-xs text-muted-foreground capitalize'>{category}</Label>
                                            <div className='flex flex-wrap gap-1'>
                                                {extensions.map((ext) => (
                                                    <button
                                                        key={ext}
                                                        onClick={() => handleExtensionToggle(ext)}
                                                        className={`rounded border px-1.5 py-0.5 text-xs transition-colors ${
                                                            filterConfig.extensions?.includes(ext)
                                                                ? 'border-primary bg-primary text-primary-foreground'
                                                                : 'border-border bg-background hover:bg-muted'
                                                        }`}
                                                        data-testid={`extension-${ext}`}
                                                    >
                                                        .{ext}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </CollapsibleContent>
                        </Collapsible>
                    </div>

                    {/* Footer */}
                    {hasFilters && (
                        <div className='border-t p-3'>
                            <Button variant='outline' size='sm' onClick={handleReset} className='w-full' data-testid='clear-all-filters-btn'>
                                <X className='size-4' />
                                Clear All Filters
                            </Button>
                        </div>
                    )}
                </PopoverContent>
            </Popover>

            {/* Save Preset Dialog */}
            <Dialog open={savePresetDialogOpen} onOpenChange={setSavePresetDialogOpen}>
                <DialogContent className='max-w-sm'>
                    <DialogHeader>
                        <DialogTitle>Save Filter Preset</DialogTitle>
                        <DialogDescription>Save the current filter configuration for quick access later.</DialogDescription>
                    </DialogHeader>
                    <div className='space-y-3 py-2'>
                        <div className='space-y-1'>
                            <Label htmlFor='preset-name' className='text-xs'>
                                Preset Name
                            </Label>
                            <Input
                                id='preset-name'
                                placeholder='My Filter Preset'
                                value={newPresetName}
                                onChange={(e) => setNewPresetName(e.target.value)}
                                data-testid='preset-name-input'
                            />
                        </div>
                        <div className='space-y-1'>
                            <Label htmlFor='preset-description' className='text-xs'>
                                Description (optional)
                            </Label>
                            <Input
                                id='preset-description'
                                placeholder='Filter for large images...'
                                value={newPresetDescription}
                                onChange={(e) => setNewPresetDescription(e.target.value)}
                                data-testid='preset-description-input'
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant='outline' onClick={() => setSavePresetDialogOpen(false)}>
                            Cancel
                        </Button>
                        <Button onClick={handleSavePreset} disabled={!newPresetName.trim()} data-testid='save-preset-confirm-btn'>
                            <Save className='size-4' />
                            Save Preset
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Load Preset Dialog */}
            <Dialog open={loadPresetDialogOpen} onOpenChange={setLoadPresetDialogOpen}>
                <DialogContent className='max-w-md'>
                    <DialogHeader>
                        <DialogTitle>Load Filter Preset</DialogTitle>
                        <DialogDescription>Select a saved preset to apply its filter configuration.</DialogDescription>
                    </DialogHeader>
                    <div className='max-h-64 overflow-y-auto py-2'>
                        {presets.length === 0 ? (
                            <div className='py-8 text-center text-sm text-muted-foreground'>
                                No saved presets yet. Save a filter configuration to create your first preset.
                            </div>
                        ) : (
                            <div className='space-y-2'>
                                {presets.map((preset) => (
                                    <div key={preset.id} className='flex items-center justify-between rounded-md border p-2 hover:bg-muted/50'>
                                        <div className='min-w-0 flex-1'>
                                            <div className='truncate text-sm font-medium'>{preset.name}</div>
                                            {preset.description && <div className='truncate text-xs text-muted-foreground'>{preset.description}</div>}
                                            <div className='text-xs text-muted-foreground'>
                                                {countActiveFilters(preset.config)} filter(s) • {preset.config.logic}
                                            </div>
                                        </div>
                                        <div className='ml-2 flex items-center gap-1'>
                                            <Button
                                                variant='ghost'
                                                size='sm'
                                                onClick={() => handleLoadPreset(preset)}
                                                className='h-7 px-2'
                                                data-testid={`load-preset-${preset.id}`}
                                            >
                                                <Plus className='size-3.5' />
                                            </Button>
                                            <Button
                                                variant='ghost'
                                                size='sm'
                                                onClick={() => handleDeletePreset(preset.id)}
                                                className='h-7 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive'
                                                data-testid={`delete-preset-${preset.id}`}
                                            >
                                                <Trash2 className='size-3.5' />
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant='outline' onClick={() => setLoadPresetDialogOpen(false)}>
                            Close
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
