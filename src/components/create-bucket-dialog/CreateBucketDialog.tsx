import { useState } from 'react';

import { validateBucketName, type BucketAcl, type CreateBucketInput } from '../../types/bucket';
import './CreateBucketDialog.css';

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

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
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

    const handleBlur = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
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

    const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
        // Only close if clicking on the overlay, not the modal content
        if (e.target === e.currentTarget && !isSubmitting) {
            handleClose();
        }
    };

    if (!isOpen) return null;

    return (
        <div className='create-bucket-overlay' onClick={handleOverlayClick} data-testid='create-bucket-dialog'>
            <div className='create-bucket-modal'>
                <div className='create-bucket-header'>
                    <h3>Create New Bucket</h3>
                    <button
                        type='button'
                        className='close-button'
                        onClick={handleClose}
                        disabled={isSubmitting}
                        aria-label='Close dialog'
                        data-testid='close-dialog-btn'
                    >
                        ×
                    </button>
                </div>

                <form onSubmit={handleSubmit} data-testid='create-bucket-form'>
                    <div className={` ${errors.bucketName ? 'field-error' : ''}`}>
                        <label htmlFor='bucketName'>Bucket Name</label>
                        <input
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
                        />
                        {errors.bucketName && (
                            <div className='error-message' data-testid='bucket-name-error'>
                                {errors.bucketName}
                            </div>
                        )}
                        <div className='field-hint'>3-63 characters, lowercase letters, numbers, hyphens, and periods only.</div>
                    </div>

                    <div className={` ${errors.region ? 'field-error' : ''}`}>
                        <label htmlFor='region'>Region</label>
                        <select
                            id='region'
                            name='region'
                            value={formData.region}
                            onChange={handleInputChange}
                            onBlur={handleBlur}
                            disabled={isSubmitting}
                            data-testid='region-select'
                        >
                            {AWS_REGIONS.map((region) => (
                                <option key={region.value} value={region.value}>
                                    {region.label} ({region.value})
                                </option>
                            ))}
                        </select>
                        {errors.region && (
                            <div className='error-message' data-testid='region-error'>
                                {errors.region}
                            </div>
                        )}
                    </div>

                    <div className='form-group'>
                        <label htmlFor='acl'>Access Control (ACL)</label>
                        <select id='acl' name='acl' value={formData.acl} onChange={handleInputChange} disabled={isSubmitting} data-testid='acl-select'>
                            {ACL_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                        <div className='field-hint'>{ACL_OPTIONS.find((o) => o.value === formData.acl)?.description}</div>
                    </div>

                    {submitProgress && !submitError && (
                        <div className={` ${submitProgress.includes('successfully') ? 'success' : ''}`} data-testid='progress-message'>
                            {!submitProgress.includes('successfully') && <div className='spinner'></div>}
                            <span>{submitProgress}</span>
                        </div>
                    )}

                    {submitError && (
                        <div className='form-error' data-testid='submit-error'>
                            {submitError}
                        </div>
                    )}

                    <div className='form-actions'>
                        <button type='button' className='btn-secondary' onClick={handleClose} disabled={isSubmitting} data-testid='cancel-btn'>
                            Cancel
                        </button>
                        <button type='submit' className='btn-primary' disabled={isSubmitting} data-testid='create-bucket-btn'>
                            {isSubmitting ? 'Creating...' : 'Create Bucket'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
