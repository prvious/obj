import { useState, useEffect, useCallback, useMemo } from 'react';
import {
    BarChart3,
    TrendingUp,
    TrendingDown,
    Activity,
    Clock,
    CheckCircle2,
    XCircle,
    ArrowUpFromLine,
    ArrowDownToLine,
    RefreshCw,
    Download,
} from 'lucide-react';

import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress, ProgressTrack, ProgressIndicator } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import type { TransferStatisticsState, AggregateStatistics, StatisticsPeriod, BandwidthDataPoint } from '@/types/transfer-statistics';
import {
    getTransferStatistics,
    onTransferStatisticsUpdate,
    onBandwidthUpdate,
    resetSessionStatistics,
    exportStatistics,
    formatBytes,
    formatSpeed,
    formatDuration,
    formatPercentage,
    getPeriodDisplayName,
    DEFAULT_SESSION_STATISTICS,
    DEFAULT_PERSISTED_STATISTICS,
} from '@/types/transfer-statistics';

interface TransferStatisticsSheetProps {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}

export function TransferStatisticsSheet({ isOpen, onOpenChange }: TransferStatisticsSheetProps) {
    const [statistics, setStatistics] = useState<TransferStatisticsState>({
        session: DEFAULT_SESSION_STATISTICS,
        persisted: DEFAULT_PERSISTED_STATISTICS,
    });
    const [selectedPeriod, setSelectedPeriod] = useState<StatisticsPeriod>('session');
    const [isLoading, setIsLoading] = useState(false);
    const [bandwidthHistory, setBandwidthHistory] = useState<BandwidthDataPoint[]>([]);

    // Load initial statistics
    useEffect(() => {
        if (!isOpen) return;

        const loadStats = async () => {
            setIsLoading(true);
            try {
                const stats = await getTransferStatistics();
                setStatistics(stats);
                setBandwidthHistory(stats.session.bandwidthHistory);
            } catch (error) {
                console.error('Failed to load transfer statistics:', error);
            } finally {
                setIsLoading(false);
            }
        };

        loadStats();
    }, [isOpen]);

    // Subscribe to statistics updates
    useEffect(() => {
        if (!isOpen) return;

        const unlisteners: Array<() => void> = [];

        const setup = async () => {
            // Subscribe to statistics updates
            const unlistenStats = await onTransferStatisticsUpdate((state) => {
                setStatistics(state);
                setBandwidthHistory(state.session.bandwidthHistory);
            });
            unlisteners.push(unlistenStats);

            // Subscribe to bandwidth updates
            const unlistenBandwidth = await onBandwidthUpdate((dataPoint) => {
                setBandwidthHistory((prev) => {
                    const newHistory = [...prev, dataPoint];
                    // Keep only last 60 data points
                    if (newHistory.length > 60) {
                        return newHistory.slice(-60);
                    }
                    return newHistory;
                });
            });
            unlisteners.push(unlistenBandwidth);
        };

        setup();

        return () => {
            unlisteners.forEach((unlisten) => unlisten());
        };
    }, [isOpen]);

    // Get statistics for selected period
    const currentStats = useMemo((): AggregateStatistics => {
        switch (selectedPeriod) {
            case 'session':
                return statistics.session.aggregate;
            case 'today':
                return statistics.persisted.today;
            case 'week':
                return statistics.persisted.week;
            case 'month':
                return statistics.persisted.month;
            case 'all':
                return statistics.persisted.allTime;
            default:
                return statistics.session.aggregate;
        }
    }, [statistics, selectedPeriod]);

    const handleResetSession = useCallback(async () => {
        try {
            await resetSessionStatistics();
        } catch (error) {
            console.error('Failed to reset session statistics:', error);
        }
    }, []);

    const handleExport = useCallback(async () => {
        try {
            const exportData = await exportStatistics(true);
            const blob = new Blob([JSON.stringify(exportData, null, 2)], {
                type: 'application/json',
            });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `transfer-statistics-${new Date().toISOString().split('T')[0]}.json`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Failed to export statistics:', error);
        }
    }, []);

    // Calculate bandwidth graph max value
    const maxBandwidth = useMemo(() => {
        if (bandwidthHistory.length === 0) return 1;
        return Math.max(...bandwidthHistory.map((d) => d.totalSpeed), 1);
    }, [bandwidthHistory]);

    return (
        <Sheet open={isOpen} onOpenChange={onOpenChange}>
            <SheetContent side='right' className='flex w-full flex-col sm:max-w-xl' data-testid='transfer-statistics-sheet'>
                <SheetHeader>
                    <SheetTitle className='flex items-center gap-2'>
                        <BarChart3 className='size-5' />
                        Transfer Statistics
                    </SheetTitle>
                    <SheetDescription>View aggregate transfer statistics and bandwidth usage</SheetDescription>
                </SheetHeader>

                {/* Period selector */}
                <div className='border-b px-6 pb-4'>
                    <Tabs value={selectedPeriod} onValueChange={(v) => setSelectedPeriod(v as StatisticsPeriod)}>
                        <TabsList className='grid w-full grid-cols-5'>
                            <TabsTrigger value='session' data-testid='period-session'>
                                Session
                            </TabsTrigger>
                            <TabsTrigger value='today' data-testid='period-today'>
                                Today
                            </TabsTrigger>
                            <TabsTrigger value='week' data-testid='period-week'>
                                Week
                            </TabsTrigger>
                            <TabsTrigger value='month' data-testid='period-month'>
                                Month
                            </TabsTrigger>
                            <TabsTrigger value='all' data-testid='period-all'>
                                All Time
                            </TabsTrigger>
                        </TabsList>
                    </Tabs>
                </div>

                <ScrollArea className='flex-1 px-6'>
                    {isLoading ? (
                        <div className='flex items-center justify-center py-12'>
                            <div className='text-muted-foreground'>Loading statistics...</div>
                        </div>
                    ) : (
                        <div className='space-y-4 py-4'>
                            {/* Real-time bandwidth graph (session only) */}
                            {selectedPeriod === 'session' && (
                                <Card>
                                    <CardHeader className='pb-2'>
                                        <CardTitle className='flex items-center gap-2 text-sm'>
                                            <Activity className='size-4' />
                                            Real-time Bandwidth
                                        </CardTitle>
                                        <CardDescription>Last 60 seconds</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        {/* Current speeds */}
                                        <div className='mb-3 flex items-center justify-between text-sm'>
                                            <div className='flex items-center gap-2'>
                                                <ArrowUpFromLine className='size-3 text-blue-500' />
                                                <span>{formatSpeed(statistics.session.currentUploadSpeed)}</span>
                                            </div>
                                            <div className='flex items-center gap-2'>
                                                <ArrowDownToLine className='size-3 text-green-500' />
                                                <span>{formatSpeed(statistics.session.currentDownloadSpeed)}</span>
                                            </div>
                                        </div>

                                        {/* Simple bandwidth graph */}
                                        <BandwidthGraph data={bandwidthHistory} maxValue={maxBandwidth} />

                                        {/* Active transfers */}
                                        <div className='mt-3 flex items-center justify-between text-xs text-muted-foreground'>
                                            <span>{statistics.session.activeUploads} active uploads</span>
                                            <span>{statistics.session.activeDownloads} active downloads</span>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}

                            {/* Summary stats */}
                            <Card>
                                <CardHeader className='pb-2'>
                                    <CardTitle className='text-sm'>{getPeriodDisplayName(selectedPeriod)} Summary</CardTitle>
                                </CardHeader>
                                <CardContent className='space-y-4'>
                                    {/* Transfer counts */}
                                    <div className='grid grid-cols-2 gap-4'>
                                        <StatCard
                                            icon={<ArrowUpFromLine className='size-4 text-blue-500' />}
                                            label='Uploads'
                                            value={currentStats.totalUploads.toString()}
                                            subValue={formatBytes(currentStats.totalBytesUploaded)}
                                        />
                                        <StatCard
                                            icon={<ArrowDownToLine className='size-4 text-green-500' />}
                                            label='Downloads'
                                            value={currentStats.totalDownloads.toString()}
                                            subValue={formatBytes(currentStats.totalBytesDownloaded)}
                                        />
                                    </div>

                                    <Separator />

                                    {/* Success rate */}
                                    <div className='space-y-2'>
                                        <div className='flex items-center justify-between text-sm'>
                                            <span className='flex items-center gap-2'>
                                                <CheckCircle2 className='size-4 text-green-500' />
                                                Success Rate
                                            </span>
                                            <span className='font-medium'>{formatPercentage(currentStats.successRate)}</span>
                                        </div>
                                        <Progress value={currentStats.successRate}>
                                            <ProgressTrack>
                                                <ProgressIndicator />
                                            </ProgressTrack>
                                        </Progress>
                                        <div className='flex justify-between text-xs text-muted-foreground'>
                                            <span className='flex items-center gap-1'>
                                                <CheckCircle2 className='size-3' />
                                                {currentStats.successfulTransfers} successful
                                            </span>
                                            <span className='flex items-center gap-1'>
                                                <XCircle className='size-3' />
                                                {currentStats.failedTransfers} failed
                                            </span>
                                        </div>
                                    </div>

                                    <Separator />

                                    {/* Speed stats */}
                                    <div className='grid grid-cols-2 gap-4'>
                                        <div className='space-y-2'>
                                            <div className='flex items-center gap-2 text-xs text-muted-foreground'>
                                                <TrendingUp className='size-3' />
                                                Average Upload
                                            </div>
                                            <div className='text-lg font-semibold'>{formatSpeed(currentStats.averageUploadSpeed)}</div>
                                            <div className='text-xs text-muted-foreground'>Peak: {formatSpeed(currentStats.peakUploadSpeed)}</div>
                                        </div>
                                        <div className='space-y-2'>
                                            <div className='flex items-center gap-2 text-xs text-muted-foreground'>
                                                <TrendingDown className='size-3' />
                                                Average Download
                                            </div>
                                            <div className='text-lg font-semibold'>{formatSpeed(currentStats.averageDownloadSpeed)}</div>
                                            <div className='text-xs text-muted-foreground'>Peak: {formatSpeed(currentStats.peakDownloadSpeed)}</div>
                                        </div>
                                    </div>

                                    <Separator />

                                    {/* Time stats */}
                                    <div className='space-y-2'>
                                        <div className='flex items-center gap-2 text-xs text-muted-foreground'>
                                            <Clock className='size-3' />
                                            Transfer Time
                                        </div>
                                        <div className='grid grid-cols-2 gap-4'>
                                            <div>
                                                <div className='text-sm font-medium'>{formatDuration(currentStats.totalTransferTimeMs)}</div>
                                                <div className='text-xs text-muted-foreground'>Total</div>
                                            </div>
                                            <div>
                                                <div className='text-sm font-medium'>{formatDuration(currentStats.averageTransferTimeMs)}</div>
                                                <div className='text-xs text-muted-foreground'>Average</div>
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Total data transferred */}
                            <Card>
                                <CardHeader className='pb-2'>
                                    <CardTitle className='text-sm'>Total Data Transferred</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className='text-3xl font-bold'>{formatBytes(currentStats.totalBytesUploaded + currentStats.totalBytesDownloaded)}</div>
                                    <div className='mt-2 flex gap-4 text-sm text-muted-foreground'>
                                        <span className='flex items-center gap-1'>
                                            <ArrowUpFromLine className='size-3 text-blue-500' />
                                            {formatBytes(currentStats.totalBytesUploaded)} uploaded
                                        </span>
                                        <span className='flex items-center gap-1'>
                                            <ArrowDownToLine className='size-3 text-green-500' />
                                            {formatBytes(currentStats.totalBytesDownloaded)} downloaded
                                        </span>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Session info */}
                            {selectedPeriod === 'session' && (
                                <Card>
                                    <CardHeader className='pb-2'>
                                        <CardTitle className='text-sm'>Session Info</CardTitle>
                                    </CardHeader>
                                    <CardContent className='text-sm'>
                                        <div className='flex justify-between'>
                                            <span className='text-muted-foreground'>Duration</span>
                                            <span>{formatDuration(statistics.session.sessionDurationMs)}</span>
                                        </div>
                                        <div className='mt-2 flex justify-between'>
                                            <span className='text-muted-foreground'>Started</span>
                                            <span>{new Date(statistics.session.sessionStartedAt).toLocaleTimeString()}</span>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}
                        </div>
                    )}
                </ScrollArea>

                {/* Actions */}
                <div className='flex items-center gap-2 border-t px-6 py-4'>
                    {selectedPeriod === 'session' && (
                        <Button variant='outline' size='sm' onClick={handleResetSession} data-testid='reset-session-btn'>
                            <RefreshCw className='mr-1 size-3' />
                            Reset Session
                        </Button>
                    )}
                    <Button variant='outline' size='sm' onClick={handleExport} data-testid='export-stats-btn'>
                        <Download className='mr-1 size-3' />
                        Export
                    </Button>
                </div>
            </SheetContent>
        </Sheet>
    );
}

interface StatCardProps {
    icon: React.ReactNode;
    label: string;
    value: string;
    subValue?: string;
}

function StatCard({ icon, label, value, subValue }: StatCardProps) {
    return (
        <div className='rounded-lg border bg-card p-3'>
            <div className='flex items-center gap-2 text-xs text-muted-foreground'>
                {icon}
                {label}
            </div>
            <div className='mt-1 text-2xl font-bold'>{value}</div>
            {subValue && <div className='text-xs text-muted-foreground'>{subValue}</div>}
        </div>
    );
}

interface BandwidthGraphProps {
    data: BandwidthDataPoint[];
    maxValue: number;
}

function BandwidthGraph({ data, maxValue }: BandwidthGraphProps) {
    // Create 60 bars for 60 seconds of data
    const bars = useMemo(() => {
        const result = [];
        for (let i = 0; i < 60; i++) {
            const dataPoint = data[i];
            if (dataPoint) {
                const uploadHeight = (dataPoint.uploadSpeed / maxValue) * 100;
                const downloadHeight = (dataPoint.downloadSpeed / maxValue) * 100;
                result.push({ uploadHeight, downloadHeight });
            } else {
                result.push({ uploadHeight: 0, downloadHeight: 0 });
            }
        }
        return result;
    }, [data, maxValue]);

    return (
        <div className='h-24 rounded-md border bg-muted/30 p-2'>
            <div className='flex h-full items-end gap-px'>
                {bars.map((bar, index) => (
                    <div key={index} className='flex flex-1 flex-col items-stretch gap-px'>
                        <div className='w-full rounded-t-sm bg-blue-500/70' style={{ height: `${bar.uploadHeight}%` }} />
                        <div className='w-full rounded-b-sm bg-green-500/70' style={{ height: `${bar.downloadHeight}%` }} />
                    </div>
                ))}
            </div>
        </div>
    );
}
