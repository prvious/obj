import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { validateBucketName, type BucketAcl, type CreateBucketInput } from '@/types/bucket';

/**
 * Common AWS regions for bucket creation
 */
const AWS_REGIONS = [
    { value: 'us-east-1', label: 'US East (N. Virginia)' },
    { value: 'us-east-2', label: 'US East (Ohio)' },
    { value: 'us-west-1', label: 'US West (N. California)' },
    { value: 'us-west-2', label: 'US West (Oregon)' },
    { value: 'eu-west-1', label: 'Europe (Ireland)' },
    { value: 'eu-west-2', label: 'Europe (London)' },
    { value: 'eu-west-3', label: 'Europe (Paris)' },
    { value: 'eu-central-1', label: 'Europe (Frankfurt)' },
    { value: 'ap-northeast-1', label: 'Asia Pacific (Tokyo)' },
    { value: 'ap-northeast-2', label: 'Asia Pacific (Seoul)' },
    { value: 'ap-southeast-1', label: 'Asia Pacific (Singapore)' },
    { value: 'ap-southeast-2', label: 'Asia Pacific (Sydney)' },
    { value: 'ap-south-1', label: 'Asia Pacific (Mumbai)' },
    { value: 'sa-east-1', label: 'South America (São Paulo)' },
    { value: 'ca-central-1', label: 'Canada (Central)' },
];

/**
 * ACL options for bucket creation
 */
const ACL_OPTIONS: { value: BucketAcl; label: string; description: string }[] = [
    {
        value: 'private',
        label: 'Private',
        description: 'Owner gets full control. No one else has access.',
    },
    {
        value: 'public-read',
        label: 'Public Read',
        description: 'Owner gets full control. Everyone can read.',
    },
    {
        value: 'public-read-write',
        label: 'Public Read/Write',
        description: 'Owner gets full control. Everyone can read and write.',
    },
    {
        value: 'authenticated-read',
        label: 'Authenticated Read',
        description: 'Owner gets full control. Authenticated users can read.',
    },
];

interface FormData {
    bucketName: string;
    region: string;
    acl: BucketAcl;
}

interface FormErrors {
    bucketName?: string;
    region?: string;
}

interface CreateBucketDialogProps {
    isOpen: boolean;
    connectionId: string;
    onClose: () => void;
    onCreateBucket: (input: CreateBucketInput) => Promise<void>;
}

export function CreateBucketDialog({ isOpen, connectionId, onClose, onCreateBucket }: CreateBucketDialogProps) {
    const [formData, setFormData] = useState<FormData>({
        bucketName: '',
        region: 'us-east-1',
        acl: 'private',
    });
    const [errors, setErrors] = useState<FormErrors>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [submitProgress, setSubmitProgress] = useState<string | null>(null);

    const validateField = (name: keyof FormData, value: string): string | undefined => {
        switch (name) {
            case 'bucketName': {
                if (!value.trim()) return 'Bucket name is required';
                const bucketError = validateBucketName(value);
                if (bucketError) return bucketError;
                break;
            }
            case 'region':
                if (!value.trim()) return 'Region is required';
                break;
        }
        return undefined;
    };

    const validateForm = (): boolean => {
        const newErrors: FormErrors = {};
        let isValid = true;

        const bucketNameError = validateField('bucketName', formData.bucketName);
        if (bucketNameError) {
            newErrors.bucketName = bucketNameError;
            isValid = false;
        }

        const regionError = validateField('region', formData.region);
        if (regionError) {
            newErrors.region = regionError;
            isValid = false;
        }

        setErrors(newErrors);
        return isValid;
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;

        setFormData((prev) => ({
            ...prev,
            [name]: value,
        }));

        // Clear error when user starts typing
        const errorField = name as keyof FormErrors;
        if (errorField in errors && errors[errorField]) {
            setErrors((prev) => ({
                ...prev,
                [name]: undefined,
            }));
        }

        setSubmitError(null);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        const error = validateField(name as keyof FormData, value);
        if (error) {
            setErrors((prev) => ({
                ...prev,
                [name]: error,
            }));
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!validateForm()) return;

        setIsSubmitting(true);
        setSubmitError(null);
        setSubmitProgress('Creating bucket...');

        try {
            const input: CreateBucketInput = {
                bucketName: formData.bucketName,
                region: formData.region,
                acl: formData.acl,
                connectionId,
            };

            await onCreateBucket(input);

            setSubmitProgress('Bucket created successfully!');

            // Reset form and close after success
            setTimeout(() => {
                handleClose();
            }, 1500);
        } catch (error) {
            setSubmitError(`Failed to create bucket: ${error}`);
            setSubmitProgress(null);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleClose = () => {
        // Reset form state
        setFormData({
            bucketName: '',
            region: 'us-east-1',
            acl: 'private',
        });
        setErrors({});
        setSubmitError(null);
        setSubmitProgress(null);
        setIsSubmitting(false);
        onClose();
    };

    const handleOpenChange = (open: boolean) => {
        if (!open && !isSubmitting) {
            handleClose();
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogContent className='sm:max-w-[480px]' data-testid='create-bucket-dialog'>
                <DialogHeader>
                    <DialogTitle>Create New Bucket</DialogTitle>
                    <DialogDescription>Configure your new S3 bucket settings below.</DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} data-testid='create-bucket-form' className='space-y-5'>
                    <div className='space-y-2'>
                        <Label htmlFor='bucketName'>Bucket Name</Label>
                        <Input
                            type='text'
                            id='bucketName'
                            name='bucketName'
                            value={formData.bucketName}
                            onChange={handleInputChange}
                            onBlur={handleBlur}
                            placeholder='my-bucket-name'
                            disabled={isSubmitting}
                            data-testid='bucket-name-input'
                            autoFocus
                            className={errors.bucketName ? '' : ''}
                        />
                        {errors.bucketName && (
                            <p className='' data-testid='bucket-name-error'>
                                {errors.bucketName}
                            </p>
                        )}
                        <p className=''>3-63 characters, lowercase letters, numbers, hyphens, and periods only.</p>
                    </div>

                    <div className='space-y-2'>
                        <Label htmlFor='region'>Region</Label>
                        <Select
                            value={formData.region}
                            onValueChange={(value) => {
                                if (!value) return;
                                setFormData((prev) => ({ ...prev, region: value as string }));
                                if (errors.region) {
                                    setErrors((prev) => ({ ...prev, region: undefined }));
                                }
                                setSubmitError(null);
                            }}
                            disabled={isSubmitting}
                        >
                            <SelectTrigger id='region' data-testid='region-select' className={errors.region ? '' : ''}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {AWS_REGIONS.map((region) => (
                                    <SelectItem key={region.value} value={region.value}>
                                        {region.label} ({region.value})
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {errors.region && (
                            <p className='' data-testid='region-error'>
                                {errors.region}
                            </p>
                        )}
                    </div>

                    <div className='space-y-2'>
                        <Label htmlFor='acl'>Access Control (ACL)</Label>
                        <Select
                            value={formData.acl}
                            onValueChange={(value) => {
                                setFormData((prev) => ({ ...prev, acl: value as BucketAcl }));
                            }}
                            disabled={isSubmitting}
                        >
                            <SelectTrigger id='acl' data-testid='acl-select'>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {ACL_OPTIONS.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <p className=''>{ACL_OPTIONS.find((o) => o.value === formData.acl)?.description}</p>
                    </div>

                    {submitProgress && !submitError && (
                        <div className={` ${submitProgress.includes('successfully') ? '' : ''}`} data-testid='progress-message'>
                            {!submitProgress.includes('successfully') && <div className='' />}
                            <span>{submitProgress}</span>
                        </div>
                    )}

                    {submitError && (
                        <div className='' data-testid='submit-error'>
                            {submitError}
                        </div>
                    )}

                    <DialogFooter>
                        <Button type='button' variant='secondary' onClick={handleClose} disabled={isSubmitting} data-testid='cancel-btn'>
                            Cancel
                        </Button>
                        <Button type='submit' disabled={isSubmitting} data-testid='create-bucket-btn'>
                            {isSubmitting ? 'Creating...' : 'Create Bucket'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
