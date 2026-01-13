import { useForm } from '@tanstack/react-form';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Eye, EyeOff, Database, Key, Shield, HardDrive, Link as LinkIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ListThemeToggle } from '@/components/list-theme-toggle';
import { PROVIDER_CONFIG, getProviderLogo } from '@/config/providers';
import { useCreateConnection } from '@/hooks/queries';
import { connectionFormSchema, getDefaultFormValues } from '@/lib/validation/connection-schema';
import { saveActiveConnection } from '@/lib/active-connection';
import type { ConnectionProfile, CreateConnectionInput, S3Provider } from '@/types/connection';
import { PROFILE_CONFIGS, getAvailableProfiles } from '@/types/connection';
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldSeparator, FieldSet } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/(credential-manager)/connections/new')({
    component: NewConnectionPage,
});

const COMMON_REGIONS = [
    { value: 'us-east-1', label: 'US East (N. Virginia)' },
    { value: 'us-east-2', label: 'US East (Ohio)' },
    { value: 'us-west-1', label: 'US West (N. California)' },
    { value: 'us-west-2', label: 'US West (Oregon)' },
    { value: 'eu-west-1', label: 'Europe (Ireland)' },
    { value: 'eu-central-1', label: 'Europe (Frankfurt)' },
    { value: 'ap-southeast-1', label: 'Asia Pacific (Singapore)' },
    { value: 'ap-southeast-2', label: 'Asia Pacific (Sydney)' },
    { value: 'ap-northeast-1', label: 'Asia Pacific (Tokyo)' },
    { value: 'nyc3', label: 'DigitalOcean (New York 3)' },
    { value: 'ams3', label: 'DigitalOcean (Amsterdam 3)' },
    { value: 'sgp1', label: 'DigitalOcean (Singapore 1)' },
    { value: 'auto', label: 'Auto (Cloudflare R2)' },
];

function NewConnectionPage() {
    const navigate = useNavigate();
    const createMutation = useCreateConnection();
    const defaults = getDefaultFormValues('AWS_S3');
    const [showSecret, setShowSecret] = useState(false);

    const form = useForm({
        defaultValues: {
            name: defaults.name || '',
            provider: (defaults.provider as S3Provider) || 'AWS_S3',
            endpoint: defaults.endpoint || '',
            region: defaults.region || 'us-east-1',
            accessKey: defaults.accessKey || '',
            secretKey: defaults.secretKey || '',
            pathStyle: defaults.pathStyle || false,
            profile: 'NONE' as ConnectionProfile,
        },
        onSubmit: async ({ value }) => {
            try {
                const input: CreateConnectionInput = {
                    name: value.name,
                    endpoint: value.endpoint,
                    region: value.region,
                    accessKey: value.accessKey,
                    secretKey: value.secretKey,
                    provider: value.provider,
                    pathStyle: value.pathStyle,
                    profile: value.profile,
                };

                const newConnection = await createMutation.mutateAsync(input);
                toast.success(`Connection "${value.name}" created successfully`);
                await saveActiveConnection(newConnection.id);
                navigate({
                    to: '/$connectionId/buckets',
                    params: { connectionId: newConnection.id },
                });
            } catch (error) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                toast.error('Failed to create connection', {
                    description: errorMessage,
                });
            }
        },
    });

    const handleCancel = () => {
        navigate({ to: '/' });
    };

    const handleProviderChange = (newProvider: S3Provider) => {
        const newDefaults = getDefaultFormValues(newProvider);
        form.setFieldValue('provider', newProvider);
        if (newDefaults.endpoint) form.setFieldValue('endpoint', newDefaults.endpoint);
        if (newDefaults.region) form.setFieldValue('region', newDefaults.region);
        if (newDefaults.pathStyle !== undefined) form.setFieldValue('pathStyle', newDefaults.pathStyle);
    };

    const providers = Object.entries(PROVIDER_CONFIG) as [S3Provider, (typeof PROVIDER_CONFIG)[S3Provider]][];

    return (
        <div className='flex min-h-svh w-full items-center justify-center bg-muted p-6 md:p-10'>
            <div className='flex w-full max-w-md flex-col items-center justify-center gap-6'>
                <div className='flex flex-col items-center gap-3 text-center'>
                    <div className='flex size-14 items-center justify-center rounded-xl border'>
                        <Database className='size-8' />
                    </div>
                    <div className='flex flex-col gap-2'>
                        <h1 className='text-2xl font-bold tracking-tight text-foreground'>Data Sources</h1>
                        <p className='text-sm text-muted-foreground'>Configure your object storage connection securely.</p>
                    </div>
                </div>

                {/* Main Card */}
                <div className='w-full'>
                    <Card>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                form.handleSubmit();
                            }}
                        >
                            <CardHeader className='flex flex-col gap-3'>
                                <CardTitle className='text-center text-lg'>Configure S3</CardTitle>
                                <CardDescription className='flex w-full'>Enter the credentials to authenticate with your storage provider.</CardDescription>
                            </CardHeader>

                            <CardContent className='mt-3 flex flex-col gap-6'>
                                <Tabs defaultValue='essential' className='w-full'>
                                    <TabsList className='grid w-full grid-cols-2 bg-muted'>
                                        <TabsTrigger value='essential' className='data-[state=active]:bg-background data-[state=active]:shadow-sm'>
                                            General & Credentials
                                        </TabsTrigger>
                                        <TabsTrigger value='advanced' className='data-[state=active]:bg-background data-[state=active]:shadow-sm'>
                                            Advanced Settings
                                        </TabsTrigger>
                                    </TabsList>

                                    <TabsContent value='essential' className='mt-3'>
                                        <FieldSet>
                                            <FieldGroup>
                                                {/* Connection Name */}
                                                <form.Field
                                                    name='name'
                                                    validators={{
                                                        onChange: connectionFormSchema.shape.name,
                                                    }}
                                                >
                                                    {(field) => (
                                                        <Field>
                                                            <FieldLabel htmlFor={field.name}>Connection Name</FieldLabel>
                                                            <InputGroup>
                                                                <InputGroupInput
                                                                    aria-invalid={field.state.meta.errors.length > 0 ? true : false}
                                                                    id={field.name}
                                                                    name={field.name}
                                                                    value={field.state.value}
                                                                    onBlur={field.handleBlur}
                                                                    onChange={(e) => field.handleChange(e.target.value)}
                                                                    placeholder='e.g., Production Assets'
                                                                />
                                                                <InputGroupAddon>
                                                                    <HardDrive className='size-3' />
                                                                </InputGroupAddon>
                                                            </InputGroup>
                                                            {field.state.meta.errors.length > 0 ? (
                                                                <FieldError>{field.state.meta.errors[0]?.message}</FieldError>
                                                            ) : (
                                                                <FieldDescription>A friendly name to identify this storage bucket.</FieldDescription>
                                                            )}
                                                        </Field>
                                                    )}
                                                </form.Field>

                                                {/* <div className='grid gap-6 sm:grid-cols-2'> */}
                                                {/* Provider Select */}
                                                <form.Field
                                                    name='provider'
                                                    validators={{
                                                        onChange: connectionFormSchema.shape.provider,
                                                    }}
                                                >
                                                    {(field) => (
                                                        <Field>
                                                            <FieldLabel htmlFor={field.name}>S3 Provider</FieldLabel>
                                                            <Select
                                                                value={field.state.value}
                                                                onValueChange={(value) => {
                                                                    if (value) handleProviderChange(value as S3Provider);
                                                                }}
                                                            >
                                                                <SelectTrigger id={field.name} aria-invalid={field.state.meta.errors.length > 0 ? true : false}>
                                                                    <SelectValue>{renderProvider}</SelectValue>
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    {providers.map(([providerKey, config]) => (
                                                                        <SelectItem key={providerKey} value={providerKey}>
                                                                            <div className='flex items-center gap-2'>
                                                                                {getProviderLogo(providerKey) && (
                                                                                    <img
                                                                                        src={getProviderLogo(providerKey)}
                                                                                        alt={config.label}
                                                                                        className='h-4 w-4 object-contain'
                                                                                    />
                                                                                )}
                                                                                <span>{config.label}</span>
                                                                            </div>
                                                                        </SelectItem>
                                                                    ))}
                                                                </SelectContent>
                                                            </Select>
                                                            {field.state.meta.errors.length > 0 && (
                                                                <FieldError>{field.state.meta.errors[0]?.message}</FieldError>
                                                            )}
                                                        </Field>
                                                    )}
                                                </form.Field>

                                                {/* Region Select */}
                                                <form.Field
                                                    name='region'
                                                    validators={{
                                                        onChange: connectionFormSchema.shape.region,
                                                    }}
                                                >
                                                    {(field) => (
                                                        <Field>
                                                            <FieldLabel htmlFor={field.name}>Region</FieldLabel>
                                                            <Select
                                                                value={field.state.value}
                                                                onValueChange={(value) => {
                                                                    if (value) field.handleChange(value);
                                                                }}
                                                            >
                                                                <SelectTrigger id={field.name} aria-invalid={field.state.meta.errors.length > 0 ? true : false}>
                                                                    <SelectValue>
                                                                        {(value: (typeof COMMON_REGIONS)[number]['value'] | null) =>
                                                                            value
                                                                                ? COMMON_REGIONS.find((region) => region.value === value)!.label
                                                                                : 'Select a region...'
                                                                        }
                                                                    </SelectValue>
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    {COMMON_REGIONS.map((region) => (
                                                                        <SelectItem key={region.value} value={region.value}>
                                                                            {region.label}
                                                                        </SelectItem>
                                                                    ))}
                                                                </SelectContent>
                                                            </Select>
                                                            {field.state.meta.errors.length > 0 && (
                                                                <FieldError>{field.state.meta.errors[0]?.message}</FieldError>
                                                            )}
                                                        </Field>
                                                    )}
                                                </form.Field>
                                                {/* </div> */}

                                                <FieldSeparator className='*:data-[slot=field-separator-content]:bg-card'>Security Credentials</FieldSeparator>

                                                {/* Access Key */}
                                                <form.Field
                                                    name='accessKey'
                                                    validators={{
                                                        onChange: connectionFormSchema.shape.accessKey,
                                                    }}
                                                >
                                                    {(field) => (
                                                        <Field>
                                                            <FieldLabel htmlFor={field.name}>Access Key ID</FieldLabel>
                                                            <InputGroup>
                                                                <InputGroupInput
                                                                    id={field.name}
                                                                    name={field.name}
                                                                    value={field.state.value}
                                                                    onBlur={field.handleBlur}
                                                                    onChange={(e) => field.handleChange(e.target.value)}
                                                                    aria-invalid={field.state.meta.errors.length > 0 ? true : false}
                                                                    placeholder='AKIA...'
                                                                    autoComplete='username'
                                                                />
                                                                <InputGroupAddon>
                                                                    <Key className='size-3' />
                                                                </InputGroupAddon>
                                                            </InputGroup>
                                                            {field.state.meta.errors.length > 0 && (
                                                                <FieldError>{field.state.meta.errors[0]?.message}</FieldError>
                                                            )}
                                                        </Field>
                                                    )}
                                                </form.Field>

                                                {/* Secret Key */}
                                                <form.Field
                                                    name='secretKey'
                                                    validators={{
                                                        onChange: connectionFormSchema.shape.secretKey,
                                                    }}
                                                >
                                                    {(field) => (
                                                        <Field>
                                                            <FieldLabel htmlFor={field.name}>Secret Access Key</FieldLabel>
                                                            <InputGroup>
                                                                <InputGroupInput
                                                                    id={field.name}
                                                                    name={field.name}
                                                                    type={showSecret ? 'text' : 'password'}
                                                                    value={field.state.value}
                                                                    onBlur={field.handleBlur}
                                                                    onChange={(e) => field.handleChange(e.target.value)}
                                                                    placeholder='••••••••••••••••••••••••'
                                                                    autoComplete='current-password'
                                                                    aria-invalid={field.state.meta.errors.length > 0 ? true : false}
                                                                />
                                                                <InputGroupAddon>
                                                                    <Shield className='size-3' />
                                                                </InputGroupAddon>
                                                                <InputGroupAddon align='inline-end'>
                                                                    <InputGroupButton size='icon-xs' onClick={() => setShowSecret(!showSecret)}>
                                                                        {showSecret ? <EyeOff /> : <Eye />}
                                                                    </InputGroupButton>
                                                                </InputGroupAddon>
                                                            </InputGroup>
                                                            {field.state.meta.errors.length > 0 && (
                                                                <FieldError>{field.state.meta.errors[0]?.message}</FieldError>
                                                            )}
                                                        </Field>
                                                    )}
                                                </form.Field>
                                            </FieldGroup>
                                        </FieldSet>
                                    </TabsContent>

                                    <TabsContent value='advanced' className='mt-3'>
                                        <FieldSet>
                                            <FieldGroup>
                                                {/* Endpoint URL */}
                                                <form.Field
                                                    name='endpoint'
                                                    validators={{
                                                        onChange: connectionFormSchema.shape.endpoint,
                                                    }}
                                                >
                                                    {(field) => (
                                                        <Field>
                                                            <FieldLabel htmlFor={field.name}>Endpoint URL</FieldLabel>
                                                            <InputGroup>
                                                                <InputGroupInput
                                                                    id={field.name}
                                                                    name={field.name}
                                                                    value={field.state.value}
                                                                    onBlur={field.handleBlur}
                                                                    onChange={(e) => field.handleChange(e.target.value)}
                                                                    placeholder='https://s3.amazonaws.com'
                                                                    aria-invalid={field.state.meta.errors.length > 0 ? true : false}
                                                                />
                                                                <InputGroupAddon>
                                                                    <LinkIcon className='size-3' />
                                                                </InputGroupAddon>
                                                            </InputGroup>
                                                            <p className='text-[0.8rem] text-muted-foreground'>
                                                                The fully qualified URL for your S3-compatible service endpoint.
                                                            </p>
                                                            {field.state.meta.errors.length > 0 && (
                                                                <FieldError>{field.state.meta.errors[0]?.message}</FieldError>
                                                            )}
                                                        </Field>
                                                    )}
                                                </form.Field>

                                                {/* Path Style Checkbox */}
                                                <form.Field name='pathStyle'>
                                                    {(field) => (
                                                        <Field
                                                            orientation='horizontal'
                                                            className='mt-2 flex flex-row items-start space-x-3 rounded-lg border bg-muted/20 p-4'
                                                        >
                                                            <FieldContent>
                                                                <FieldLabel htmlFor={field.name}>Use path-style URLs</FieldLabel>
                                                                <FieldDescription>
                                                                    Required for MinIO and some custom S3 implementations. Constructs URLs as{' '}
                                                                    <code>endpoint/bucket</code> instead of <code>bucket.endpoint</code>.
                                                                </FieldDescription>
                                                            </FieldContent>
                                                            <Switch
                                                                id={field.name}
                                                                checked={field.state.value}
                                                                onCheckedChange={(checked) => field.handleChange(checked === true)}
                                                            />
                                                        </Field>
                                                    )}
                                                </form.Field>

                                                <FieldSeparator className='*:data-[slot=field-separator-content]:bg-card'>Organization</FieldSeparator>

                                                {/* Profile Select */}
                                                <form.Field name='profile'>
                                                    {(field) => (
                                                        <Field>
                                                            <FieldLabel htmlFor={field.name}>Profile</FieldLabel>
                                                            <Select
                                                                value={field.state.value}
                                                                onValueChange={(value) => {
                                                                    if (value) field.handleChange(value as ConnectionProfile);
                                                                }}
                                                            >
                                                                <SelectTrigger id={field.name}>
                                                                    <SelectValue>{renderProfile}</SelectValue>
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
                                                            <FieldDescription>Organize connections by environment (Production, Staging, etc.)</FieldDescription>
                                                        </Field>
                                                    )}
                                                </form.Field>
                                            </FieldGroup>
                                        </FieldSet>
                                    </TabsContent>
                                </Tabs>

                                <FieldGroup>
                                    <Field className='grid grid-cols-2 gap-4'>
                                        <Button type='button' variant='ghost' onClick={handleCancel} className='text-muted-foreground hover:text-foreground'>
                                            Cancel
                                        </Button>

                                        <Button type='submit' disabled={createMutation.isPending} className='min-w-35 gap-2'>
                                            {createMutation.isPending ? (
                                                'Saving...'
                                            ) : (
                                                <>
                                                    <LinkIcon />
                                                    Save Connection
                                                </>
                                            )}
                                        </Button>
                                    </Field>
                                </FieldGroup>
                            </CardContent>
                        </form>
                    </Card>

                    <div className='mt-8 text-center'>
                        <p className='text-xs text-muted-foreground'>Protected by Argon2 encryption.</p>
                    </div>
                </div>
            </div>
            <ListThemeToggle />
        </div>
    );

    function renderProvider(value: S3Provider | null) {
        if (!value) return 'Select provider...';
        const config = PROVIDER_CONFIG[value];
        const logo = getProviderLogo(value);
        return (
            <div className='flex items-center gap-2'>
                {logo && <img src={logo} alt={config.label} className='size-4 object-contain' />}
                <span>{config.label}</span>
            </div>
        );
    }

    function renderProfile(value: ConnectionProfile | null) {
        if (!value || value === 'NONE') return <span className='text-muted-foreground'>No Profile</span>;
        const profileInfo = PROFILE_CONFIGS[value];
        return (
            <div className='flex items-center gap-2'>
                <span className={cn('inline-block size-2 rounded-full', profileInfo.bgColor, 'border', profileInfo.borderColor)} />
                {profileInfo.label}
            </div>
        );
    }
}
