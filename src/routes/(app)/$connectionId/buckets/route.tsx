import { createFileRoute, Outlet } from '@tanstack/react-router';

export const Route = createFileRoute('/(app)/$connectionId/buckets')({
    component: BucketsLayout,
});

function BucketsLayout() {
    return <Outlet />;
}
