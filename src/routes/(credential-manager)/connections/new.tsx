import { useForm } from '@tanstack/react-form';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Eye, EyeOff, Database, Key, Shield, HardDrive, Link as LinkIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { PROVIDER_CONFIG, getProviderLogo } from '@/config/providers';
import { useCreateConnection } from '@/hooks/queries';
import { connectionFormSchema, getDefaultFormValues } from '@/lib/validation/connection-schema';
import type { CreateConnectionInput, S3Provider } from '@/types/connection';
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldSet, FieldTitle } from '@/components/ui/field';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { Separator } from '@/components/ui/separator';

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
                };

                await createMutation.mutateAsync(input);
                toast.success(`Connection "${value.name}" created successfully`);
                navigate({ to: '/' });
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
        <div className='flex min-h-screen flex-col items-center py-12 sm:px-6 lg:px-8 bg-accent justify-center'>
            {/* Page Header */}
            <div className='mb-8 flex flex-col items-center space-y-4 text-center'>
                <div className='flex h-12 w-12 items-center justify-center rounded-xl border bg-background shadow-sm'>
                    <Database className='h-6 w-6 text-foreground' />
                </div>
                <div className='space-y-1'>
                    <h1 className='text-2xl font-bold tracking-tight text-foreground'>Data Sources</h1>
                    <p className='text-sm text-muted-foreground'>Configure your object storage connection securely.</p>
                </div>
            </div>

            {/* Main Card */}
            <div className='w-full max-w-2xl'>
                <Card className='shadow-none'>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            form.handleSubmit();
                        }}
                    >
                        <CardHeader className=''>
                            <CardTitle className='text-xl font-semibold'>Configure S3</CardTitle>
                            <CardDescription className='w-full flex'>
                                <span>Enter the credentials to authenticate with your storage provider.</span>
                                <Badge variant='secondary' className='ml-auto'>
                                    New Connection
                                </Badge>
                            </CardDescription>
                        </CardHeader>

                        <CardContent>
                            <Tabs defaultValue='advanced' className='w-full'>
                                <TabsList className='w-full bg-muted grid grid-cols-2 [--radius:9999px]'>
                                    <TabsTrigger value='essential' className='data-[state=active]:bg-background data-[state=active]:shadow-sm'>
                                        General & Credentials
                                    </TabsTrigger>
                                    <TabsTrigger value='advanced' className='data-[state=active]:bg-background data-[state=active]:shadow-sm'>
                                        Advanced Settings
                                    </TabsTrigger>
                                </TabsList>

                                <TabsContent value='essential' className='[--radius:9999px]'>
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
                                                        <FieldDescription>A friendly name to identify this storage bucket.</FieldDescription>
                                                        {field.state.meta.errors.length > 0 && (
                                                            <p className='text-sm font-medium text-destructive'>{field.state.meta.errors.join(', ')}</p>
                                                        )}
                                                    </Field>
                                                )}
                                            </form.Field>

                                            <div className='grid gap-6 sm:grid-cols-2'>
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
                                                                onValueChange={(value: S3Provider) => handleProviderChange(value)}
                                                            >
                                                                <SelectTrigger id={field.name}>
                                                                    <SelectValue placeholder='Select provider' />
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
                                                                <p className='text-sm font-medium text-destructive'>{field.state.meta.errors.join(', ')}</p>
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
                                                            <Select value={field.state.value} onValueChange={(value) => field.handleChange(value)}>
                                                                <SelectTrigger id={field.name}>
                                                                    <SelectValue placeholder='Select a region...' />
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
                                                                <p className='text-sm font-medium text-destructive'>{field.state.meta.errors.join(', ')}</p>
                                                            )}
                                                        </Field>
                                                    )}
                                                </form.Field>
                                            </div>

                                            <div className='relative py-1'>
                                                <div className='absolute inset-0 flex items-center'>
                                                    <span className='w-full border-t' />
                                                </div>
                                                <div className='relative flex justify-center text-xs'>
                                                    <span className='bg-background px-2 text-muted-foreground'>Security Credentials</span>
                                                </div>
                                            </div>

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
                                                                placeholder='AKIA...'
                                                                autoComplete='username'
                                                            />
                                                            <InputGroupAddon>
                                                                <Key className='size-3' />
                                                            </InputGroupAddon>
                                                        </InputGroup>
                                                        {field.state.meta.errors.length > 0 && (
                                                            <p className='text-sm font-medium text-destructive'>{field.state.meta.errors.join(', ')}</p>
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
                                                    <Field className='space-y-2'>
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
                                                                className='pl-9 pr-10 font-mono'
                                                                autoComplete='current-password'
                                                            />
                                                            <InputGroupAddon>
                                                                <Shield className='size-3' />
                                                            </InputGroupAddon>
                                                            <InputGroupAddon align='inline-end'>
                                                                <InputGroupButton size='icon-xs' onClick={() => setShowSecret(!showSecret)}>
                                                                    {showSecret ? (
                                                                        <EyeOff className='h-4 w-4 text-muted-foreground' />
                                                                    ) : (
                                                                        <Eye className='h-4 w-4 text-muted-foreground' />
                                                                    )}
                                                                </InputGroupButton>
                                                            </InputGroupAddon>
                                                        </InputGroup>
                                                        {field.state.meta.errors.length > 0 && (
                                                            <p className='text-sm font-medium text-destructive'>{field.state.meta.errors.join(', ')}</p>
                                                        )}
                                                    </Field>
                                                )}
                                            </form.Field>
                                        </FieldGroup>
                                    </FieldSet>
                                </TabsContent>

                                <TabsContent value='advanced'>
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
                                                    <Field className='[--radius:9999px]'>
                                                        <FieldLabel htmlFor={field.name}>Endpoint URL</FieldLabel>
                                                        <InputGroup>
                                                            <InputGroupInput
                                                                id={field.name}
                                                                name={field.name}
                                                                value={field.state.value}
                                                                onBlur={field.handleBlur}
                                                                onChange={(e) => field.handleChange(e.target.value)}
                                                                placeholder='https://s3.amazonaws.com'
                                                                type='url'
                                                            />
                                                            <InputGroupAddon>
                                                                <LinkIcon className='size-3' />
                                                            </InputGroupAddon>
                                                        </InputGroup>
                                                        <p className='text-[0.8rem] text-muted-foreground'>
                                                            The fully qualified URL for your S3-compatible service endpoint.
                                                        </p>
                                                        {field.state.meta.errors.length > 0 && (
                                                            <p className='text-sm font-medium text-destructive'>{field.state.meta.errors.join(', ')}</p>
                                                        )}
                                                    </Field>
                                                )}
                                            </form.Field>

                                            {/* Path Style Checkbox */}
                                            <form.Field name='pathStyle'>
                                                {(field) => (
                                                    <FieldGroup className='flex flex-row items-start space-x-3 rounded-lg border p-4 shadow-sm bg-muted/20'>
                                                        <Field orientation='horizontal'>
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
                                                    </FieldGroup>
                                                )}
                                            </form.Field>
                                        </FieldGroup>
                                    </FieldSet>
                                </TabsContent>
                            </Tabs>
                        </CardContent>

                        <CardFooter className='flex items-center justify-between border-t bg-muted/10 px-6 py-4'>
                            <Button type='button' variant='ghost' onClick={handleCancel} className='text-muted-foreground hover:text-foreground'>
                                Cancel
                            </Button>
                            <Button type='submit' disabled={createMutation.isPending} className='min-w-[140px] gap-2'>
                                {createMutation.isPending ? (
                                    'Saving...'
                                ) : (
                                    <>
                                        <LinkIcon className='h-4 w-4' />
                                        Save Connection
                                    </>
                                )}
                            </Button>
                        </CardFooter>
                    </form>
                </Card>

                <div className='mt-8 text-center'>
                    <p className='text-xs text-muted-foreground'>Protected by 256-bit SSL encryption.</p>
                </div>
            </div>
        </div>
    );
}
