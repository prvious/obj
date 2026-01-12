import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { FolderOpen, File, Upload, FolderPlus } from 'lucide-react';

import { BucketBreadcrumb } from '@/components/bucket-breadcrumb';
import { Button } from '@/components/ui/button';
import { validateConnection } from '@/lib/route-guards';

interface BucketSearchParams {
    prefix?: string;
}

export const Route = createFileRoute('/(app)/$connectionId/buckets/$bucketName')({
    validateSearch: (search: Record<string, unknown>): BucketSearchParams => {
        return {
            prefix: typeof search.prefix === 'string' ? search.prefix : undefined,
        };
    },
    beforeLoad: ({ params }) => {
        const connection = validateConnection(params.connectionId);
        if (!connection) {
            // Connection not found - redirect to connections page
            throw redirect({
                to: '/',
            });
        }
        return { connection };
    },
    component: BucketViewPage,
});

function BucketViewPage() {
    const { connectionId, bucketName } = Route.useParams();
    const { connection } = Route.useRouteContext();
    const { prefix = '' } = Route.useSearch();
    const navigate = useNavigate();

    // Handle navigation to a folder or parent directory
    const handleNavigate = (newPrefix: string) => {
        navigate({
            to: '/$connectionId/buckets/$bucketName',
            params: { connectionId, bucketName },
            search: newPrefix ? { prefix: newPrefix } : {},
        });
    };

    // Handle clicking on a folder in the object list
    const handleFolderClick = (folderName: string) => {
        // folderName is the full key including current prefix
        // e.g., clicking "documents/" when at root navigates to "documents/"
        // e.g., clicking "subfolder/" when at "documents/" navigates to "documents/subfolder/"
        const newPrefix = prefix + folderName;
        handleNavigate(newPrefix);
    };

    // Filter dummy data based on current prefix
    // In a real implementation, this would be fetched from S3 with the prefix
    const allDummyObjects = [
        { name: 'documents/', type: 'folder', size: '-', modified: '2024-01-15' },
        { name: 'images/', type: 'folder', size: '-', modified: '2024-01-14' },
        { name: 'report.pdf', type: 'file', size: '2.4 MB', modified: '2024-01-16' },
        { name: 'data.csv', type: 'file', size: '856 KB', modified: '2024-01-15' },
        { name: 'presentation.pptx', type: 'file', size: '5.2 MB', modified: '2024-01-13' },
        // Nested items for demonstration
        { name: 'documents/reports/', type: 'folder', size: '-', modified: '2024-01-15' },
        { name: 'documents/archive/', type: 'folder', size: '-', modified: '2024-01-14' },
        { name: 'documents/readme.txt', type: 'file', size: '1.2 KB', modified: '2024-01-15' },
        { name: 'documents/reports/q1-2024.pdf', type: 'file', size: '3.1 MB', modified: '2024-01-15' },
        { name: 'documents/reports/q2-2024.pdf', type: 'file', size: '2.8 MB', modified: '2024-01-16' },
        { name: 'images/logo.png', type: 'file', size: '45 KB', modified: '2024-01-14' },
        { name: 'images/banner.jpg', type: 'file', size: '256 KB', modified: '2024-01-14' },
    ];

    // Filter objects to show only items at the current prefix level
    const dummyObjects = allDummyObjects
        .filter((obj) => {
            // Item must start with current prefix
            if (!obj.name.startsWith(prefix)) return false;

            // Get the relative path after the prefix
            const relativePath = obj.name.slice(prefix.length);

            // Show only immediate children (no nested paths)
            // For folders: exactly one segment ending with /
            // For files: exactly one segment without /
            if (obj.type === 'folder') {
                // Folder should be exactly "foldername/" with no additional slashes
                return /^[^/]+\/$/.test(relativePath);
            } else {
                // File should be exactly "filename" with no slashes
                return !relativePath.includes('/');
            }
        })
        .map((obj) => ({
            ...obj,
            // Display only the relative name (without the prefix)
            displayName: obj.name.slice(prefix.length),
        }));

    return (
        <div className='space-y-4' data-testid='bucket-view-page'>
            {/* Breadcrumb Navigation */}
            <BucketBreadcrumb bucketName={bucketName} connectionId={connectionId} prefix={prefix} onNavigate={handleNavigate} />

            {/* Header */}
            <div className='flex items-center justify-between'>
                <div>
                    <p className='text-sm text-muted-foreground'>
                        Connection: {connection.name} • {connectionId}
                    </p>
                </div>
                <div className='flex gap-2'>
                    <Button variant='outline' size='sm'>
                        <Upload className='size-4' />
                        Upload
                    </Button>
                    <Button variant='outline' size='sm'>
                        <FolderPlus className='size-4' />
                        Create Folder
                    </Button>
                </div>
            </div>

            {/* Object List (Placeholder) */}
            <div className='rounded-md border'>
                <table className='w-full'>
                    <thead className='bg-muted'>
                        <tr className='border-b'>
                            <th className='p-3 text-left text-sm font-medium'>Name</th>
                            <th className='p-3 text-left text-sm font-medium'>Size</th>
                            <th className='p-3 text-left text-sm font-medium'>Modified</th>
                        </tr>
                    </thead>
                    <tbody>
                        {dummyObjects.length === 0 ? (
                            <tr>
                                <td colSpan={3} className='p-8 text-center text-sm text-muted-foreground'>
                                    This folder is empty
                                </td>
                            </tr>
                        ) : (
                            dummyObjects.map((obj) => (
                                <tr
                                    key={obj.name}
                                    className={obj.type === 'folder' ? 'cursor-pointer hover:bg-muted/50' : ''}
                                    onClick={obj.type === 'folder' ? () => handleFolderClick(obj.displayName) : undefined}
                                    data-testid={obj.type === 'folder' ? `folder-${obj.displayName.replace('/', '')}` : `file-${obj.displayName}`}
                                >
                                    <td className='p-3'>
                                        <div className='flex items-center gap-2'>
                                            {obj.type === 'folder' ? (
                                                <FolderOpen className='size-4 text-amber-500' />
                                            ) : (
                                                <File className='size-4 text-muted-foreground' />
                                            )}
                                            <span className={obj.type === 'folder' ? 'font-medium' : ''}>{obj.displayName}</span>
                                        </div>
                                    </td>
                                    <td className='p-3 text-sm text-muted-foreground'>{obj.size}</td>
                                    <td className='p-3 text-sm text-muted-foreground'>{obj.modified}</td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Placeholder Notice */}
            <div className=''>
                <p className=''>
                    <strong>Note:</strong> This is placeholder data with dummy objects.
                    <br />
                    Object listing functionality will be implemented in a future update.
                </p>
            </div>
        </div>
    );
}
