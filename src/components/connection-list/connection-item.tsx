import { Trash2, Pencil, Server, ChevronRight } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Item, ItemMedia, ItemContent, ItemTitle, ItemDescription, ItemActions } from '@/components/ui/item';
import { getProviderLabel, getProviderLogo } from '@/config/providers';

import type { S3ConnectionSanitized } from '../../types/connection';

export type ConnectionAction = 'edit' | 'delete' | 'connect';

interface ConnectionItemProps {
    connection: S3ConnectionSanitized;
    onAction?: (action: ConnectionAction) => void;
}

export function ConnectionItem({ connection, onAction }: ConnectionItemProps) {
    const providerLabel = getProviderLabel(connection.provider);
    const providerLogo = getProviderLogo(connection.provider);

    return (
        <Item
            variant='default'
            size='default'
            data-testid='connection-item'
            asChild
            role='listitem'
            className='cursor-pointer transition-colors hover:bg-accent/50'
        >
            <div onClick={() => onAction?.('connect')}>
                <ItemMedia variant={providerLogo ? 'image' : 'icon'}>
                    {providerLogo ? <img src={providerLogo} alt={providerLabel} className='size-8 object-contain' /> : <Server className='size-4' />}
                </ItemMedia>

                <ItemContent>
                    <ItemTitle className='line-clamp-1'>{connection.name}</ItemTitle>
                    <ItemDescription className='line-clamp-1'>
                        {providerLabel} · {connection.region} · {connection.endpoint}
                    </ItemDescription>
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
            </div>
        </Item>
    );
}
