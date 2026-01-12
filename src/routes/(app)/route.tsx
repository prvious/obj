import { createFileRoute, Outlet } from '@tanstack/react-router';

import { AppSidebar } from '@/components/app-sidebar';
import { Separator } from '@/components/ui/separator';
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar';

export const Route = createFileRoute('/(app)')({
    component: AppLayout,
});

function AppLayout() {
    return (
        <SidebarProvider className='[--sidebar-width:16rem]'>
            <AppSidebar />

            <SidebarInset className='p-4'>
                <header>
                    <SidebarTrigger />
                    <Separator orientation='vertical' />
                    <h1>Obj - S3 Storage Manager</h1>
                </header>

                <Outlet />
            </SidebarInset>
        </SidebarProvider>
    );
}
