import { createFileRoute, Outlet, useParams } from '@tanstack/react-router';
import { Slash } from 'lucide-react';

import { AppSidebar } from '@/components/app-sidebar';
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Separator } from '@/components/ui/separator';
import { getConnections } from '@/lib/route-guards';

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

function AppLayout() {
    return (
        <SidebarProvider className='[--sidebar-width:16rem]'>
            <AppSidebar />

            <SidebarInset>
                <header className='flex h-16 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12'>
                    <div className='flex items-center gap-2 px-4'>
                        <SidebarTrigger />
                        <Separator orientation='vertical' className='mr-2 h-4 data-[orientation=vertical]:self-center' />
                        <AppBreadcrumb />
                    </div>
                </header>

                <div className='flex flex-1 flex-col overflow-hidden p-4'>
                    <Outlet />
                </div>
            </SidebarInset>
        </SidebarProvider>
    );
}
