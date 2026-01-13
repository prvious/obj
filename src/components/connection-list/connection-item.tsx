import { Trash2, Pencil, Server, ChevronRight } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Item, ItemMedia, ItemContent, ItemTitle, ItemDescription, ItemActions } from '@/components/ui/item';
import { getProviderLabel, getProviderLogo } from '@/config/providers';
import { cn } from '@/lib/utils';

import type { S3ConnectionSanitized } from '../../types/connection';
import { getProfileInfo } from '../../types/connection';

export type ConnectionAction = 'edit' | 'delete' | 'connect';

interface ConnectionItemProps {
    connection: S3ConnectionSanitized;
    onAction?: (action: ConnectionAction) => void;
}

export function ConnectionItem({ connection, onAction }: ConnectionItemProps) {
    const providerLabel = getProviderLabel(connection.provider);
    const providerLogo = getProviderLogo(connection.provider);
    const profileInfo = getProfileInfo(connection.profile);
    const hasProfile = connection.profile && connection.profile !== 'NONE';

    return (
        <Item
            variant='outline'
            size='default'
            data-testid='connection-item'
            role='listitem'
            className='cursor-pointer transition-colors hover:bg-accent/50'
            onClick={() => onAction?.('connect')}
        >
            <ItemMedia variant={providerLogo ? 'image' : 'icon'}>
                {providerLogo ? <img src={providerLogo} alt={providerLabel} className='size-8 object-contain' /> : <Server className='size-4' />}
            </ItemMedia>

            <ItemContent>
                <ItemTitle className='line-clamp-1'>
                    <span className='flex items-center gap-2'>
                        {connection.name}
                        {hasProfile && (
                            <span
                                className={cn(
                                    'inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium',
                                    profileInfo.bgColor,
                                    profileInfo.color,
                                    'border',
                                    profileInfo.borderColor,
                                )}
                                data-testid='connection-profile-badge'
                            >
                                {profileInfo.label}
                            </span>
                        )}
                        <span className='text-muted-foreground'>- {connection.region}</span>
                    </span>
                </ItemTitle>
                <ItemDescription className='line-clamp-1'>{connection.endpoint}</ItemDescription>
            </ItemContent>

            <ItemActions className='gap-1'>
                <Button
                    variant='ghost'
                    size='icon'
                    onClick={(e) => {
                        e.stopPropagation();
                        onAction?.('edit');
                    }}
                    title='Edit'
                    aria-label={`Edit ${connection.name}`}
                    data-testid='connection-edit-btn'
                    className='size-8'
                >
                    <Pencil className='size-4' />
                </Button>
                <Button
                    variant='ghost'
                    size='icon'
                    onClick={(e) => {
                        e.stopPropagation();
                        onAction?.('delete');
                    }}
                    title='Delete'
                    aria-label={`Delete ${connection.name}`}
                    data-testid='connection-delete-btn'
                    className='size-8 text-muted-foreground hover:text-destructive'
                >
                    <Trash2 className='size-4' />
                </Button>
                <ChevronRight className='size-4 text-muted-foreground' />
            </ItemActions>
        </Item>
    );
}
