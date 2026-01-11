import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';

import { S3ConnectionForm } from '@/components/connection-form';
import { useConnections, useUpdateConnection } from '@/hooks/queries';
import { getDefaultFormValues, safeValidateConnectionForm } from '@/lib/validation/connection-schema';
import type { S3Provider } from '@/types/connection';

export const Route = createFileRoute('/(credential-manager)/connections/$connectionId/edit')({
    component: EditConnectionPage,
});

function EditConnectionPage() {
    const { connectionId } = Route.useParams();
    const navigate = useNavigate();
    const { data: connections } = useConnections();
    const updateMutation = useUpdateConnection();

    const connection = connections?.find((c) => c.id === connectionId);

    // Initialize form state with connection data
    const [name, setName] = useState(connection?.name || '');
    const [provider, setProvider] = useState<S3Provider>(connection?.provider || 'AWS_S3');
    const [endpoint, setEndpoint] = useState(connection?.endpoint || '');
    const [region, setRegion] = useState(connection?.region || '');
    const [accessKey, setAccessKey] = useState(connection?.accessKey || '');
    const [secretKey, setSecretKey] = useState(''); // Don't populate for security
    const [pathStyle, setPathStyle] = useState(connection?.pathStyle || false);

    // Handle provider change - update defaults
    const handleProviderChange = (newProvider: S3Provider) => {
        const newDefaults = getDefaultFormValues(newProvider);
        setProvider(newProvider);
        if (newDefaults.endpoint) setEndpoint(newDefaults.endpoint);
        if (newDefaults.region) setRegion(newDefaults.region);
        if (newDefaults.pathStyle !== undefined) setPathStyle(newDefaults.pathStyle);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        e.stopPropagation();

        if (!connection) return;

        // Validate with Zod
        const validation = safeValidateConnectionForm({
            name,
            provider,
            endpoint,
            region,
            accessKey,
            secretKey,
            pathStyle,
        });

        if (!validation.success) {
            toast.error('Validation failed', {
                description: validation.error.errors[0]?.message || 'Please check your inputs',
            });
            return;
        }

        try {
            await updateMutation.mutateAsync({
                id: connection.id,
                name,
                endpoint,
                region,
                credentials: {
                    accessKey,
                    secretKey,
                },
                provider,
                pathStyle,
            });

            toast.success(`Connection "${name}" updated successfully`);
            navigate({ to: '/' });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            toast.error('Failed to update connection', {
                description: errorMessage,
            });
        }
    };

    const handleCancel = () => {
        navigate({ to: '/' });
    };

    if (!connection) {
        return (
            <div className='flex h-full items-center justify-center'>
                <div className='text-center'>
                    <h2 className='text-lg font-semibold'>Connection not found</h2>
                    <p className='text-sm text-muted-foreground'>The connection you're trying to edit doesn't exist.</p>
                </div>
            </div>
        );
    }

    return (
        <S3ConnectionForm
            name={name}
            provider={provider}
            endpoint={endpoint}
            region={region}
            accessKey={accessKey}
            secretKey={secretKey}
            pathStyle={pathStyle}
            onNameChange={setName}
            onProviderChange={handleProviderChange}
            onEndpointChange={setEndpoint}
            onRegionChange={setRegion}
            onAccessKeyChange={setAccessKey}
            onSecretKeyChange={setSecretKey}
            onPathStyleChange={setPathStyle}
            onSubmit={handleSubmit}
            onCancel={handleCancel}
            isSubmitting={updateMutation.isPending}
            isEditing
        />
    );
}
