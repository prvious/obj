import { createFileRoute, redirect } from '@tanstack/react-router';
import { FolderOpen, File, Upload, FolderPlus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { validateConnection } from '@/lib/route-guards';

export const Route = createFileRoute('/(app)/$connectionId/buckets/$bucketName')({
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

    // Dummy data for placeholder
    const dummyObjects = [
        { name: 'documents/', type: 'folder', size: '-', modified: '2024-01-15' },
        { name: 'images/', type: 'folder', size: '-', modified: '2024-01-14' },
        {
            name: 'report.pdf',
            type: 'file',
            size: '2.4 MB',
            modified: '2024-01-16',
        },
        { name: 'data.csv', type: 'file', size: '856 KB', modified: '2024-01-15' },
        {
            name: 'presentation.pptx',
            type: 'file',
            size: '5.2 MB',
            modified: '2024-01-13',
        },
    ];

    return (
        <div className='space-y-4' data-testid='bucket-view-page'>
            {/* Header */}
            <div className=''>
                <div>
                    <h2 className=''>{bucketName}</h2>
                    <p className=''>
                        Connection: {connection.name} • {connectionId}
                    </p>
                </div>
                <div className=''>
                    <Button variant='outline' size='sm'>
                        <Upload className='' />
                        Upload
                    </Button>
                    <Button variant='outline' size='sm'>
                        <FolderPlus className='' />
                        Create Folder
                    </Button>
                </div>
            </div>

            {/* Object List (Placeholder) */}
            <div className=''>
                <table className='w-full'>
                    <thead className='bg-muted'>
                        <tr className='border-b'>
                            <th className=''>Name</th>
                            <th className=''>Size</th>
                            <th className=''>Modified</th>
                        </tr>
                    </thead>
                    <tbody>
                        {dummyObjects.map((obj) => (
                            <tr key={obj.name} className=''>
                                <td className='p-3'>
                                    <div className=''>
                                        {obj.type === 'folder' ? <FolderOpen className='' /> : <File className='' />}
                                        <span>{obj.name}</span>
                                    </div>
                                </td>
                                <td className=''>{obj.size}</td>
                                <td className=''>{obj.modified}</td>
                            </tr>
                        ))}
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
