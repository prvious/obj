import { useState } from 'react';

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';

import type { S3ConnectionSanitized } from '../types/connection';

import { ConnectionList, ConnectionAction } from './connection-list';
import { S3ConnectionForm } from './S3ConnectionForm';

type ManagerView = 'list' | 'form';

interface ConnectionManagerProps {
    connections: S3ConnectionSanitized[];
    onConnectionsChange?: (connections: S3ConnectionSanitized[]) => void;
    onConnect?: (connection: S3ConnectionSanitized) => void;
}

export function ConnectionManager({ connections, onConnectionsChange, onConnect }: ConnectionManagerProps) {
    const [view, setView] = useState<ManagerView>('list');
    const [editingConnection, setEditingConnection] = useState<S3ConnectionSanitized | null>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<S3ConnectionSanitized | null>(null);

    const handleAddNew = () => {
        setEditingConnection(null);
        setView('form');
    };

    const handleConnectionCreated = (connection: S3ConnectionSanitized) => {
        const newConnections = [...connections, connection];
        onConnectionsChange?.(newConnections);
        setView('list');
    };

    const handleConnectionUpdated = (updatedConnection: S3ConnectionSanitized) => {
        const newConnections = connections.map((conn) => (conn.id === updatedConnection.id ? updatedConnection : conn));
        onConnectionsChange?.(newConnections);
        setEditingConnection(null);
        setView('list');
    };

    const handleCancel = () => {
        setEditingConnection(null);
        setView('list');
    };

    const handleConnectionAction = (connection: S3ConnectionSanitized, action: ConnectionAction) => {
        switch (action) {
            case 'connect':
                onConnect?.(connection);
                break;
            case 'edit':
                setEditingConnection(connection);
                setView('form');
                break;
            case 'delete':
                setDeleteConfirm(connection);
                break;
        }
    };

    const handleConfirmDelete = () => {
        if (deleteConfirm) {
            const newConnections = connections.filter((conn) => conn.id !== deleteConfirm.id);
            onConnectionsChange?.(newConnections);
            setDeleteConfirm(null);
        }
    };

    const handleCancelDelete = () => {
        setDeleteConfirm(null);
    };

    return (
        <div className='h-full' data-testid='connection-manager'>
            {view === 'list' && <ConnectionList connections={connections} onConnectionAction={handleConnectionAction} onAddNew={handleAddNew} />}

            {view === 'form' && (
                <S3ConnectionForm
                    editConnection={editingConnection || undefined}
                    onConnectionCreated={handleConnectionCreated}
                    onConnectionUpdated={handleConnectionUpdated}
                    onCancel={handleCancel}
                />
            )}

            <AlertDialog open={!!deleteConfirm} onOpenChange={(open) => !open && handleCancelDelete()}>
                <AlertDialogContent data-testid='delete-modal'>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Connection</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete the connection <strong>"{deleteConfirm?.name}"</strong>?
                            <br />
                            <span className='text-destructive'>This action cannot be undone.</span>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={handleCancelDelete} data-testid='cancel-delete-btn'>
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction onClick={handleConfirmDelete} data-testid='confirm-delete-btn' className=''>
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
