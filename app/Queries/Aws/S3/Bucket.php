<?php

namespace App\Queries\Aws\S3;

use App\Models\Credential;
use Aws\Exception\AwsException;
use Aws\S3\S3Client;
use Illuminate\Support\Collection;

class Bucket
{
    private S3Client $s3Client;

    public function __construct(private Credential $credential, private ?string $region = null)
    {
        $config = $this->credential->config;

        // If a specific region is provided, override the config region
        // if ($this->region) {
        //     $config['region'] = $this->region;
        // }

        $this->s3Client = new S3Client($config);
    }

    /**
     * Fetch all buckets for the active account in the configured region.
     * Note: S3 listBuckets returns ALL buckets globally, but objects within buckets
     * are region-specific. This returns buckets without individual region lookups
     * to avoid N+1 API calls.
     */
    public function all(): Collection
    {
        try {
            $result = $this->s3Client->listBuckets();

            $buckets = collect($result['Buckets'])->map(function ($bucket) {
                return [
                    'name' => $bucket['Name'],
                    'creation_date' => $bucket['CreationDate']->format('Y-m-d H:i:s'),
                ];
            });

            return $buckets;
        } catch (AwsException $e) {
            logger()->error('Failed to fetch S3 buckets: '.$e->getMessage());

            return collect();
        }
    }

    /**
     * Get the region of a specific bucket.
     * Use sparingly as this makes an additional API call.
     */
    public function getRegion(string $bucketName): ?string
    {
        try {
            $result = $this->s3Client->getBucketLocation([
                'Bucket' => $bucketName,
            ]);

            // AWS returns null for us-east-1 region
            $region = $result['LocationConstraint'] ?? 'us-east-1';

            return $region === '' ? 'us-east-1' : $region;
        } catch (AwsException $e) {
            logger()->error("Failed to get bucket region for {$bucketName}: ".$e->getMessage());

            return null;
        }
    }

    /**
     * Static method to create instance from credential.
     */
    public static function forCredential(Credential $credential, ?string $region = null): self
    {
        return new self($credential, $region);
    }
}
