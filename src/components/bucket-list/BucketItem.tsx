import type { S3Bucket, BucketViewMode, BucketAction } from '../../types';

import './BucketItem.css';

interface BucketItemProps {
    bucket: S3Bucket;
    viewMode: BucketViewMode;
    onAction?: (action: BucketAction) => void;
}

function formatBytes(bytes: number | undefined): string {
    if (bytes === undefined) return '—';
    if (bytes === 0) return '0 B';

    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const k = 1024;
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    const value = bytes / Math.pow(k, i);

    return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function formatDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}

export function BucketItem({ bucket, viewMode, onAction }: BucketItemProps) {
    const handleAction = (action: BucketAction) => {
        if (action === 'copy-name') {
            navigator.clipboard.writeText(bucket.name);
        }
        onAction?.(action);
    };

    return (
        <div className={` bucket-item--${viewMode}`}>
            <div className='bucket-item-icon'>
                <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'>
                    <path d='M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z' />
                    <polyline points='22,6 12,13 2,6' />
                </svg>
            </div>

            <div className='bucket-item-content'>
                <div className='bucket-item-name' title={bucket.name}>
                    {bucket.name}
                </div>

                <div className='bucket-item-metadata'>
                    <span className='bucket-meta-item' title='Created date'>
                        <span className='meta-label'>Created:</span>
                        <span className='meta-value'>{formatDate(bucket.createdAt)}</span>
                    </span>

                    {bucket.region && (
                        <span className='bucket-meta-item' title='Region'>
                            <span className='meta-label'>Region:</span>
                            <span className='meta-value'>{bucket.region}</span>
                        </span>
                    )}

                    {bucket.sizeBytes !== undefined && (
                        <span className='bucket-meta-item' title='Size'>
                            <span className='meta-label'>Size:</span>
                            <span className='meta-value'>{formatBytes(bucket.sizeBytes)}</span>
                        </span>
                    )}

                    {bucket.objectCount !== undefined && (
                        <span className='bucket-meta-item' title='Objects'>
                            <span className='meta-label'>Objects:</span>
                            <span className='meta-value'>{bucket.objectCount.toLocaleString()}</span>
                        </span>
                    )}
                </div>
            </div>

            <div className='bucket-item-actions'>
                <button className='' onClick={() => handleAction('open')} title='Open bucket' aria-label={`Open ${bucket.name}`}>
                    Open
                </button>
                <button className='' onClick={() => handleAction('properties')} title='View properties' aria-label={`View properties of ${bucket.name}`}>
                    Properties
                </button>
                <button className='' onClick={() => handleAction('copy-name')} title='Copy bucket name' aria-label={`Copy name of ${bucket.name}`}>
                    Copy
                </button>
                <button className='' onClick={() => handleAction('delete')} title='Delete bucket' aria-label={`Delete ${bucket.name}`}>
                    Delete
                </button>
            </div>
        </div>
    );
}
