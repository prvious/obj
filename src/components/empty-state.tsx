import { type LucideIcon, Database, Search, FolderOpen, Link, Plus } from 'lucide-react';
import { type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type EmptyStateVariant = 'default' | 'no-connections' | 'no-buckets' | 'empty-folder' | 'no-results';

interface EmptyStateAction {
    label: string;
    onClick: () => void;
    icon?: LucideIcon;
    variant?: 'default' | 'outline' | 'secondary' | 'ghost';
}

interface EmptyStateProps {
    variant?: EmptyStateVariant;
    title?: string;
    description?: string;
    icon?: LucideIcon;
    action?: EmptyStateAction;
    secondaryAction?: EmptyStateAction;
    tips?: string[];
    className?: string;
    children?: ReactNode;
    'data-testid'?: string;
}

const defaultConfig: Record<EmptyStateVariant, { icon: LucideIcon; title: string; description: string; tips?: string[] }> = {
    default: {
        icon: Database,
        title: 'No items found',
        description: 'There are no items to display here.',
    },
    'no-connections': {
        icon: Link,
        title: 'No connections yet',
        description: 'Connect to your S3-compatible storage to start managing your files and buckets.',
        tips: [
            'Supports AWS S3, MinIO, Wasabi, DigitalOcean Spaces, and more',
            'Your credentials are stored securely on your device',
            'You can add multiple connections to different providers',
        ],
    },
    'no-buckets': {
        icon: Database,
        title: 'No buckets found',
        description: 'This connection has no buckets yet. Create your first bucket to start organizing your data.',
        tips: [
            'Buckets are containers for your objects (files)',
            'Choose a unique name for your bucket',
            'Select a region close to your users for better performance',
        ],
    },
    'empty-folder': {
        icon: FolderOpen,
        title: 'This folder is empty',
        description: 'Upload files or create a new folder to add content here.',
        tips: ['Drag and drop files to upload them quickly', 'You can upload multiple files at once', 'Use folders to organize your files'],
    },
    'no-results': {
        icon: Search,
        title: 'No matches found',
        description: 'Your search or filter didn\u0027t match any items. Try adjusting your criteria.',
        tips: ['Check for typos in your search term', 'Try using fewer or different keywords', 'Clear filters to see all items'],
    },
};

// SVG illustrations for each variant
function NoConnectionsIllustration({ className }: { className?: string }) {
    return (
        <svg className={cn('size-32', className)} viewBox='0 0 128 128' fill='none' xmlns='http://www.w3.org/2000/svg'>
            {/* Cloud shape */}
            <ellipse cx='64' cy='70' rx='40' ry='24' className='fill-muted/50' />
            <ellipse cx='45' cy='60' rx='20' ry='14' className='fill-muted/50' />
            <ellipse cx='85' cy='58' rx='18' ry='12' className='fill-muted/50' />
            <ellipse cx='64' cy='52' rx='24' ry='16' className='fill-muted/50' />

            {/* Connection icon in center */}
            <circle cx='64' cy='64' r='16' className='fill-primary/10 stroke-primary/40' strokeWidth='2' />
            <path d='M56 64h16M64 56v16' className='stroke-primary' strokeWidth='2' strokeLinecap='round' />

            {/* Decorative dots */}
            <circle cx='32' cy='80' r='3' className='fill-muted-foreground/20' />
            <circle cx='96' cy='78' r='2' className='fill-muted-foreground/20' />
            <circle cx='48' cy='44' r='2' className='fill-muted-foreground/20' />
            <circle cx='84' cy='42' r='2.5' className='fill-muted-foreground/20' />
        </svg>
    );
}

function NoBucketsIllustration({ className }: { className?: string }) {
    return (
        <svg className={cn('size-32', className)} viewBox='0 0 128 128' fill='none' xmlns='http://www.w3.org/2000/svg'>
            {/* Stack of bucket shapes */}
            <rect x='28' y='72' width='72' height='32' rx='4' className='fill-muted/30 stroke-muted-foreground/20' strokeWidth='1.5' strokeDasharray='4 2' />
            <rect x='32' y='52' width='64' height='28' rx='4' className='fill-muted/40 stroke-muted-foreground/30' strokeWidth='1.5' strokeDasharray='4 2' />
            <rect x='36' y='32' width='56' height='28' rx='4' className='fill-muted/50 stroke-muted-foreground/40' strokeWidth='1.5' strokeDasharray='4 2' />

            {/* Plus icon */}
            <circle cx='64' cy='46' r='10' className='fill-primary/10' />
            <path d='M64 42v8M60 46h8' className='stroke-primary' strokeWidth='2' strokeLinecap='round' />

            {/* Decorative elements */}
            <circle cx='24' cy='90' r='2' className='fill-muted-foreground/20' />
            <circle cx='104' cy='88' r='3' className='fill-muted-foreground/20' />
            <circle cx='108' cy='56' r='2' className='fill-muted-foreground/15' />
            <circle cx='20' cy='60' r='2' className='fill-muted-foreground/15' />
        </svg>
    );
}

function EmptyFolderIllustration({ className }: { className?: string }) {
    return (
        <svg className={cn('size-32', className)} viewBox='0 0 128 128' fill='none' xmlns='http://www.w3.org/2000/svg'>
            {/* Folder back */}
            <path d='M24 40v56a4 4 0 004 4h72a4 4 0 004-4V48a4 4 0 00-4-4H62l-6-8H28a4 4 0 00-4 4z' className='fill-muted/40' />

            {/* Folder tab */}
            <path d='M28 36h28l6 8H28V36z' className='fill-muted/60' />

            {/* Folder front with open appearance */}
            <path d='M24 56v40a4 4 0 004 4h72a4 4 0 004-4V56H24z' className='fill-muted/50 stroke-muted-foreground/30' strokeWidth='1.5' />

            {/* Dashed lines indicating emptiness */}
            <line x1='40' y1='72' x2='88' y2='72' className='stroke-muted-foreground/20' strokeWidth='1.5' strokeDasharray='6 4' />
            <line x1='48' y1='84' x2='80' y2='84' className='stroke-muted-foreground/15' strokeWidth='1.5' strokeDasharray='6 4' />

            {/* Upload arrow hint */}
            <circle cx='64' cy='72' r='8' className='fill-primary/10' />
            <path d='M64 76v-8M60 70l4-4 4 4' className='stroke-primary' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' />

            {/* Decorative sparkles */}
            <circle cx='100' cy='32' r='2' className='fill-muted-foreground/20' />
            <circle cx='28' cy='28' r='1.5' className='fill-muted-foreground/20' />
            <circle cx='112' cy='68' r='2' className='fill-muted-foreground/15' />
        </svg>
    );
}

function NoResultsIllustration({ className }: { className?: string }) {
    return (
        <svg className={cn('size-32', className)} viewBox='0 0 128 128' fill='none' xmlns='http://www.w3.org/2000/svg'>
            {/* Magnifying glass */}
            <circle cx='56' cy='56' r='28' className='fill-muted/30 stroke-muted-foreground/30' strokeWidth='2' />
            <circle cx='56' cy='56' r='20' className='fill-background stroke-muted-foreground/20' strokeWidth='1.5' />
            <line x1='76' y1='76' x2='100' y2='100' className='stroke-muted-foreground/40' strokeWidth='6' strokeLinecap='round' />

            {/* X mark in magnifying glass */}
            <path d='M48 48l16 16M64 48L48 64' className='stroke-muted-foreground/30' strokeWidth='2' strokeLinecap='round' />

            {/* Question marks around */}
            <text x='96' y='40' className='fill-muted-foreground/25' fontSize='16' fontWeight='bold'>
                ?
            </text>
            <text x='20' y='36' className='fill-muted-foreground/20' fontSize='12' fontWeight='bold'>
                ?
            </text>
            <text x='108' y='72' className='fill-muted-foreground/15' fontSize='10' fontWeight='bold'>
                ?
            </text>

            {/* Decorative dots */}
            <circle cx='32' cy='92' r='2' className='fill-muted-foreground/20' />
            <circle cx='100' cy='88' r='1.5' className='fill-muted-foreground/15' />
        </svg>
    );
}

function DefaultIllustration({ className }: { className?: string }) {
    return (
        <svg className={cn('size-32', className)} viewBox='0 0 128 128' fill='none' xmlns='http://www.w3.org/2000/svg'>
            {/* Abstract data representation */}
            <rect x='32' y='40' width='64' height='48' rx='4' className='fill-muted/30 stroke-muted-foreground/20' strokeWidth='1.5' />
            <line x1='44' y1='56' x2='84' y2='56' className='stroke-muted-foreground/20' strokeWidth='2' strokeLinecap='round' />
            <line x1='44' y1='68' x2='76' y2='68' className='stroke-muted-foreground/15' strokeWidth='2' strokeLinecap='round' />
            <line x1='44' y1='80' x2='68' y2='80' className='stroke-muted-foreground/10' strokeWidth='2' strokeLinecap='round' />

            {/* Decorative dots */}
            <circle cx='24' cy='64' r='2' className='fill-muted-foreground/20' />
            <circle cx='104' cy='52' r='2' className='fill-muted-foreground/20' />
            <circle cx='100' cy='80' r='1.5' className='fill-muted-foreground/15' />
        </svg>
    );
}

const illustrations: Record<EmptyStateVariant, React.FC<{ className?: string }>> = {
    default: DefaultIllustration,
    'no-connections': NoConnectionsIllustration,
    'no-buckets': NoBucketsIllustration,
    'empty-folder': EmptyFolderIllustration,
    'no-results': NoResultsIllustration,
};

export function EmptyState({
    variant = 'default',
    title,
    description,
    icon: CustomIcon,
    action,
    secondaryAction,
    tips,
    className,
    children,
    'data-testid': testId,
}: EmptyStateProps) {
    const config = defaultConfig[variant];
    const Illustration = illustrations[variant];
    const displayTitle = title || config.title;
    const displayDescription = description || config.description;
    const displayTips = tips || config.tips;
    const ActionIcon = action?.icon || Plus;

    return (
        <div
            className={cn('flex h-full flex-col items-center justify-center gap-6 p-8 text-center', className)}
            data-testid={testId || `empty-state-${variant}`}
        >
            {/* Illustration */}
            <div className='relative'>
                <Illustration className='size-32 opacity-90' />
                {CustomIcon && (
                    <div className='absolute inset-0 flex items-center justify-center'>
                        <div className='rounded-full bg-primary/10 p-3'>
                            <CustomIcon className='size-6 text-primary' />
                        </div>
                    </div>
                )}
            </div>

            {/* Content */}
            <div className='max-w-md space-y-2'>
                <h3 className='text-lg font-semibold text-foreground'>{displayTitle}</h3>
                <p className='text-sm text-muted-foreground'>{displayDescription}</p>
            </div>

            {/* Actions */}
            {(action || secondaryAction) && (
                <div className='flex flex-wrap items-center justify-center gap-3'>
                    {action && (
                        <Button onClick={action.onClick} variant={action.variant} size='lg' data-testid='empty-state-primary-action'>
                            <ActionIcon className='size-4' />
                            {action.label}
                        </Button>
                    )}
                    {secondaryAction && (
                        <Button
                            onClick={secondaryAction.onClick}
                            variant={secondaryAction.variant || 'outline'}
                            size='lg'
                            data-testid='empty-state-secondary-action'
                        >
                            {secondaryAction.icon && <secondaryAction.icon className='size-4' />}
                            {secondaryAction.label}
                        </Button>
                    )}
                </div>
            )}

            {/* Tips */}
            {displayTips && displayTips.length > 0 && (
                <div className='mt-4 max-w-sm rounded-lg border border-dashed bg-muted/30 px-4 py-3'>
                    <p className='mb-2 text-xs font-medium text-muted-foreground'>Quick tips</p>
                    <ul className='space-y-1 text-left text-xs text-muted-foreground/80'>
                        {displayTips.map((tip, index) => (
                            <li key={index} className='flex items-start gap-2'>
                                <span className='mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] text-primary'>
                                    {index + 1}
                                </span>
                                <span>{tip}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {/* Custom children */}
            {children}
        </div>
    );
}

// Compact variant for inline empty states (like table rows)
interface CompactEmptyStateProps {
    variant?: 'search' | 'empty';
    message?: string;
    className?: string;
    'data-testid'?: string;
}

export function CompactEmptyState({ variant = 'empty', message, className, 'data-testid': testId }: CompactEmptyStateProps) {
    const Icon = variant === 'search' ? Search : FolderOpen;
    const defaultMessage = variant === 'search' ? 'No items match your search' : 'This folder is empty';

    return (
        <div className={cn('flex flex-col items-center justify-center gap-3 py-12 text-center', className)} data-testid={testId}>
            <div className='rounded-full bg-muted/50 p-3'>
                <Icon className='size-6 text-muted-foreground/60' />
            </div>
            <p className='text-sm text-muted-foreground'>{message || defaultMessage}</p>
        </div>
    );
}
