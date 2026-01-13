/**
 * S3 Connection Form Component
 * Simplified form that receives state from parent route
 */

import { Eye, EyeOff, Server } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PROVIDER_CONFIG, getProviderLogo } from '@/config/providers';
import { cn } from '@/lib/utils';
import type { ConnectionProfile, S3Provider } from '@/types/connection';
import { PROFILE_CONFIGS, getAvailableProfiles } from '@/types/connection';

interface S3ConnectionFormProps {
    // Form state
    name: string;
    provider: S3Provider;
    endpoint: string;
    region: string;
    accessKey: string;
    secretKey: string;
    pathStyle: boolean;
    profile: ConnectionProfile;

    // Form handlers
    onNameChange: (value: string) => void;
    onProviderChange: (provider: S3Provider) => void;
    onEndpointChange: (value: string) => void;
    onRegionChange: (value: string) => void;
    onAccessKeyChange: (value: string) => void;
    onSecretKeyChange: (value: string) => void;
    onPathStyleChange: (value: boolean) => void;
    onProfileChange: (profile: ConnectionProfile) => void;

    // Actions
    onSubmit: (e: React.FormEvent) => void;
    onCancel: () => void;

    // State
    isSubmitting: boolean;
    isEditing?: boolean;
}

export function S3ConnectionForm({
    name,
    provider,
    endpoint,
    region,
    accessKey,
    secretKey,
    pathStyle,
    profile,
    onNameChange,
    onProviderChange,
    onEndpointChange,
    onRegionChange,
    onAccessKeyChange,
    onSecretKeyChange,
    onPathStyleChange,
    onProfileChange,
    onSubmit,
    onCancel,
    isSubmitting,
    isEditing = false,
}: S3ConnectionFormProps) {
    const [showSecretKey, setShowSecretKey] = useState(false);

    const providers = Object.entries(PROVIDER_CONFIG) as [S3Provider, (typeof PROVIDER_CONFIG)[S3Provider]][];

    return (
        <div className='flex min-h-screen items-center justify-center p-8'>
            <div className='flex w-full max-w-5xl gap-6'>
                {/* Provider Selection Cards */}
                <div className='w-64 shrink-0'>
                    <div className='mb-3'>
                        <h2 className='text-sm font-semibold text-muted-foreground'>Provider</h2>
                    </div>
                    <ScrollArea className='h-[600px] rounded-lg border bg-card'>
                        <div className='space-y-2 p-3'>
                            {providers.map(([providerKey, config]) => {
                                const isSelected = provider === providerKey;
                                const logo = getProviderLogo(providerKey);

                                return (
                                    <button
                                        key={providerKey}
                                        type='button'
                                        onClick={() => onProviderChange(providerKey)}
                                        className={cn(
                                            'w-full rounded-lg border p-3 text-left transition-all hover:bg-accent',
                                            isSelected && 'border-primary bg-accent ring-2 ring-primary ring-offset-2',
                                        )}
                                    >
                                        <div className='flex items-center gap-3'>
                                            {logo ? (
                                                <img src={logo} alt={config.label} className='size-8 object-contain' />
                                            ) : (
                                                <Server className='size-8 text-muted-foreground' />
                                            )}
                                            <div className='flex-1'>
                                                <div className='text-sm font-medium'>{config.label}</div>
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </ScrollArea>
                </div>

                {/* Form Fields */}
                <div className='flex-1'>
                    <div className='mb-3'>
                        <h2 className='text-sm font-semibold text-muted-foreground'>Connection Details</h2>
                    </div>
                    <form onSubmit={onSubmit} className='h-[600px] overflow-y-auto rounded-lg border bg-card p-6'>
                        <div className='space-y-6'>
                            {/* Connection Name */}
                            <div className='space-y-2'>
                                <Label htmlFor='name'>
                                    Connection Name <span className='text-destructive'>*</span>
                                </Label>
                                <Input id='name' value={name} onChange={(e) => onNameChange(e.target.value)} placeholder='My Production S3' required />
                            </div>

                            {/* Profile */}
                            <div className='space-y-2'>
                                <Label htmlFor='profile'>Profile</Label>
                                <Select value={profile} onValueChange={(value) => onProfileChange(value as ConnectionProfile)}>
                                    <SelectTrigger id='profile'>
                                        <SelectValue>
                                            {(value: ConnectionProfile | null) => {
                                                if (!value || value === 'NONE') return <span className='text-muted-foreground'>No Profile</span>;
                                                const profileInfo = PROFILE_CONFIGS[value];
                                                return (
                                                    <div className='flex items-center gap-2'>
                                                        <span
                                                            className={cn(
                                                                'inline-block size-2 rounded-full',
                                                                profileInfo.bgColor,
                                                                'border',
                                                                profileInfo.borderColor,
                                                            )}
                                                        />
                                                        {profileInfo.label}
                                                    </div>
                                                );
                                            }}
                                        </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {getAvailableProfiles()
                                            .filter((p) => p.value !== 'NONE')
                                            .map((profileInfo) => (
                                                <SelectItem key={profileInfo.value} value={profileInfo.value}>
                                                    <div className='flex items-center gap-2'>
                                                        <span
                                                            className={cn(
                                                                'inline-block size-2 rounded-full',
                                                                PROFILE_CONFIGS[profileInfo.value].bgColor,
                                                                'border',
                                                                PROFILE_CONFIGS[profileInfo.value].borderColor,
                                                            )}
                                                        />
                                                        {profileInfo.label}
                                                    </div>
                                                </SelectItem>
                                            ))}
                                        <SelectItem value='NONE'>
                                            <span className='text-muted-foreground'>No Profile</span>
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                                <p className='text-sm text-muted-foreground'>Organize connections by environment (Production, Staging, etc.)</p>
                            </div>

                            {/* Endpoint URL */}
                            <div className='space-y-2'>
                                <Label htmlFor='endpoint'>
                                    Endpoint URL <span className='text-destructive'>*</span>
                                </Label>
                                <Input
                                    id='endpoint'
                                    value={endpoint}
                                    onChange={(e) => onEndpointChange(e.target.value)}
                                    placeholder='https://s3.amazonaws.com'
                                    type='url'
                                    required
                                />
                                <p className='text-sm text-muted-foreground'>The S3-compatible service endpoint URL</p>
                            </div>

                            {/* Region */}
                            <div className='space-y-2'>
                                <Label htmlFor='region'>
                                    Region <span className='text-destructive'>*</span>
                                </Label>
                                <Input id='region' value={region} onChange={(e) => onRegionChange(e.target.value)} placeholder='us-east-1' required />
                                <p className='text-sm text-muted-foreground'>The AWS region or equivalent for your storage provider</p>
                            </div>

                            {/* Access Key */}
                            <div className='space-y-2'>
                                <Label htmlFor='accessKey'>
                                    Access Key ID <span className='text-destructive'>*</span>
                                </Label>
                                <Input
                                    id='accessKey'
                                    value={accessKey}
                                    onChange={(e) => onAccessKeyChange(e.target.value)}
                                    placeholder='AKIAIOSFODNN7EXAMPLE'
                                    autoComplete='username'
                                    required
                                />
                            </div>

                            {/* Secret Key */}
                            <div className='space-y-2'>
                                <Label htmlFor='secretKey'>
                                    Secret Access Key <span className='text-destructive'>*</span>
                                </Label>
                                <div className='relative'>
                                    <Input
                                        id='secretKey'
                                        type={showSecretKey ? 'text' : 'password'}
                                        value={secretKey}
                                        onChange={(e) => onSecretKeyChange(e.target.value)}
                                        placeholder={
                                            isEditing ? 'Enter new secret key (leave blank to keep current)' : 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'
                                        }
                                        autoComplete='current-password'
                                        className='pr-10'
                                        required={!isEditing}
                                    />
                                    <Button
                                        type='button'
                                        variant='ghost'
                                        size='icon'
                                        onClick={() => setShowSecretKey(!showSecretKey)}
                                        className='absolute top-0 right-0 size-10'
                                    >
                                        {showSecretKey ? <EyeOff className='size-4' /> : <Eye className='size-4' />}
                                    </Button>
                                </div>
                                <p className='text-sm text-muted-foreground'>Your secret access key will be stored securely</p>
                            </div>

                            {/* Path Style */}
                            <div className='flex items-start gap-3 rounded-lg border p-4'>
                                <Checkbox id='pathStyle' checked={pathStyle} onCheckedChange={(checked) => onPathStyleChange(checked === true)} />
                                <div className='flex flex-col gap-1.5'>
                                    <Label htmlFor='pathStyle' className='cursor-pointer leading-none font-medium'>
                                        Use path-style URLs
                                    </Label>
                                    <p className='text-sm text-muted-foreground'>Required for MinIO and some custom S3-compatible providers</p>
                                </div>
                            </div>

                            {/* Form Actions */}
                            <div className='flex gap-3 border-t pt-6'>
                                <Button type='button' variant='outline' onClick={onCancel} className='flex-1'>
                                    Cancel
                                </Button>
                                <Button type='submit' disabled={isSubmitting} className='flex-1'>
                                    {isSubmitting ? (isEditing ? 'Updating...' : 'Creating...') : isEditing ? 'Update Connection' : 'Create Connection'}
                                </Button>
                            </div>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
