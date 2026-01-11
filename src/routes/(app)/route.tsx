import { createFileRoute, Outlet } from '@tanstack/react-router';

import { AppSidebar } from '@/components/app-sidebar';
import { Separator } from '@/components/ui/separator';
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar';

export const Route = createFileRoute('/(app)')({
    component: AppLayout,
});

function AppLayout() {
    return (
        <SidebarProvider
            style={
                {
                    '--sidebar-width': '16rem',
                } as React.CSSProperties
            }
        >
            <AppSidebar />
            <SidebarInset>
                <header className=''>
                    <SidebarTrigger className='' />
                    <Separator orientation='vertical' className='' />
                    <h1 className=''>Obj - S3 Storage Manager</h1>
                </header>

                <Outlet />
            </SidebarInset>
        </SidebarProvider>
    );
}
