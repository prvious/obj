import { createRootRoute, Outlet } from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';

import { Toaster } from '@/components/ui/sonner';
import { useLoadConnectionsToMemory } from '@/hooks/queries/use-connections';

export const Route = createRootRoute({
    component: RootComponent,
});

function RootComponent() {
    // Load all connections from storage into memory on app startup
    // Note: Startup routing is handled by Tauri before the window is created
    useLoadConnectionsToMemory();

    return (
        <>
            <Outlet />
            <Toaster duration={10} />
            <TanStackRouterDevtools position='bottom-right' />
        </>
    );
}
