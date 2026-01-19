import { useState, useEffect } from 'react';
import { createFileRoute, Outlet, useParams } from '@tanstack/react-router';
import { Slash, ArrowUpDown, Clock, BarChart3 } from 'lucide-react';

import { AppSidebar } from '@/components/app-sidebar';
import { TransferManagerSheet } from '@/components/transfer-manager-sheet';
import { TransferStatisticsSheet } from '@/components/transfer-statistics-sheet';
import { ActivityLogSheet } from '@/components/activity-log-sheet';
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { getConnections } from '@/lib/route-guards';
import { initActivityLog } from '@/hooks/use-activity-log';
import { ScrollArea } from '@/components/ui/scroll-area';

export const Route = createFileRoute('/(app)')({
    component: AppLayout,
});

function AppBreadcrumb() {
    const params = useParams({ strict: false });
    const connectionId = (params as { connectionId?: string }).connectionId;

    const connections = getConnections();
    const connection = connectionId ? connections.find((c) => c.id === connectionId) : null;

    return (
        <Breadcrumb>
            <BreadcrumbList>
                <BreadcrumbItem className='hidden md:block'>
                    <BreadcrumbLink href='/'>Connections</BreadcrumbLink>
                </BreadcrumbItem>
                {connection && (
                    <>
                        <BreadcrumbSeparator className='hidden md:block'>
                            <Slash />
                        </BreadcrumbSeparator>
                        <BreadcrumbItem>
                            <BreadcrumbPage>{connection.name}</BreadcrumbPage>
                        </BreadcrumbItem>
                    </>
                )}
            </BreadcrumbList>
        </Breadcrumb>
    );
}

// Debounce delay for scroll position saves (ms)
const SCROLL_SAVE_DEBOUNCE = 150;

function AppLayout() {
    const [isTransferManagerOpen, setIsTransferManagerOpen] = useState(false);
    const [isTransferStatisticsOpen, setIsTransferStatisticsOpen] = useState(false);
    const [isActivityLogOpen, setIsActivityLogOpen] = useState(false);

    // Initialize activity log manager on mount
    useEffect(() => {
        initActivityLog().catch((err) => {
            console.error('Failed to initialize activity log:', err);
        });
    }, []);

    return (
        <SidebarProvider className='[--sidebar-width:16rem]'>
            <AppSidebar className='h-svh' />

            <SidebarInset className='h-svh bg-transparent p-2 md:peer-data-[variant=inset]:m-0'>
                <div className='flex size-full flex-col rounded-xl bg-background'>
                    <header className='flex h-16 shrink-0 items-center justify-between gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12'>
                        <div className='flex items-center gap-2 px-4'>
                            <SidebarTrigger />
                            <Separator orientation='vertical' className='mr-2 h-4 data-[orientation=vertical]:self-center' />
                            <AppBreadcrumb />
                        </div>
                        <div className='flex items-center gap-2 px-4'>
                            <Button variant='ghost' size='icon' onClick={() => setIsActivityLogOpen(true)} title='Activity Log' data-testid='activity-log-btn'>
                                <Clock className='size-4' />
                            </Button>
                            <Button
                                variant='ghost'
                                size='icon'
                                onClick={() => setIsTransferStatisticsOpen(true)}
                                title='Transfer Statistics'
                                data-testid='transfer-statistics-btn'
                            >
                                <BarChart3 className='size-4' />
                            </Button>
                            <Button
                                variant='ghost'
                                size='icon'
                                onClick={() => setIsTransferManagerOpen(true)}
                                title='Transfer Manager'
                                data-testid='transfer-manager-btn'
                            >
                                <ArrowUpDown className='size-4' />
                            </Button>
                        </div>
                    </header>

                    <div className='flex flex-1 basis-full flex-col overflow-auto p-4'>
                        <ScrollArea className='h-full'>
                            <Outlet />
                        </ScrollArea>
                    </div>
                </div>
            </SidebarInset>

            <TransferManagerSheet isOpen={isTransferManagerOpen} onOpenChange={setIsTransferManagerOpen} />
            <TransferStatisticsSheet isOpen={isTransferStatisticsOpen} onOpenChange={setIsTransferStatisticsOpen} />
            <ActivityLogSheet isOpen={isActivityLogOpen} onOpenChange={setIsActivityLogOpen} />
        </SidebarProvider>
    );
}
