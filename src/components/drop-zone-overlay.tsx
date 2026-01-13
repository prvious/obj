import { Upload } from 'lucide-react';

interface DropZoneOverlayProps {
    /** Whether the overlay is visible (when dragging over the drop zone) */
    isVisible: boolean;
}

/**
 * A full-screen overlay that appears when dragging files over the bucket view.
 * Provides visual feedback to indicate files can be dropped to upload.
 */
export function DropZoneOverlay({ isVisible }: DropZoneOverlayProps) {
    if (!isVisible) return null;

    return (
        <div
            className='pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm'
            data-testid='drop-zone-overlay'
        >
            <div className='flex flex-col items-center gap-4 rounded-lg border-2 border-dashed border-primary bg-primary/5 p-12'>
                <div className='flex size-16 items-center justify-center rounded-full bg-primary/10'>
                    <Upload className='size-8 text-primary' />
                </div>
                <div className='text-center'>
                    <p className='text-lg font-semibold text-foreground'>Drop files to upload</p>
                    <p className='text-sm text-muted-foreground'>Files will be uploaded to the current folder</p>
                </div>
            </div>
        </div>
    );
}
