/**
 * S3ConnectionForm Component
 *
 * Form for creating and editing S3 connection configurations.
 * TODO: This is a placeholder - full implementation pending
 */

import type { S3ConnectionSanitized } from '../types/connection';

import './S3ConnectionForm.css';

interface S3ConnectionFormProps {
    /** Existing connection to edit (undefined for creating new) */
    editConnection?: S3ConnectionSanitized;
    /** Callback when a new connection is created */
    onConnectionCreated?: (connection: S3ConnectionSanitized) => void;
    /** Callback when an existing connection is updated */
    onConnectionUpdated?: (connection: S3ConnectionSanitized) => void;
    /** Callback when the form is cancelled */
    onCancel?: () => void;
}

export function S3ConnectionForm({
    editConnection,
    onConnectionCreated: _onConnectionCreated,
    onConnectionUpdated: _onConnectionUpdated,
    onCancel,
}: S3ConnectionFormProps) {
    const isEditing = !!editConnection;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        // TODO: Implement form submission
        console.log('Form submitted - implementation pending');
    };

    return (
        <div className='s3-connection-form' data-testid='s3-connection-form'>
            <h2>{isEditing ? 'Edit Connection' : 'New Connection'}</h2>
            <form onSubmit={handleSubmit}>
                <p className='text-muted-foreground'>Form implementation pending. Please use the connection manager.</p>
                <div className='form-actions'>
                    <button type='button' onClick={onCancel} className='btn-secondary'>
                        Cancel
                    </button>
                </div>
            </form>
        </div>
    );
}

export default S3ConnectionForm;
