import { createRootRoute, Outlet } from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';
import { useEffect } from 'react';

import { Toaster } from '@/components/ui/sonner';
import { useLoadConnectionsToMemory } from '@/hooks/queries/use-connections';
import { initializeTransferStore } from '@/hooks/use-transfer-store';

export const Route = createRootRoute({
    component: RootComponent,
});

function RootComponent() {
    // Load all connections from storage into memory on app startup
    // Note: Startup routing is handled by Tauri before the window is created
    useLoadConnectionsToMemory();

    // Initialize the transfer store globally to capture all upload/download events
    // This ensures events are captured even before the Transfer Manager sheet is opened
    useEffect(() => {
        initializeTransferStore().catch((error) => {
            console.error('Failed to initialize transfer store:', error);
        });
    }, []);

    return (
        <>
            <Outlet />
            <Toaster duration={10} />
            <TanStackRouterDevtools position='bottom-right' />
        </>
    );
}
