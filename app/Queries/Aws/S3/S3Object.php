<?php

namespace App\Queries\Aws\S3;

use App\Models\Credential;
use Aws\Exception\AwsException;
use Aws\ResultPaginator;
use Aws\S3\S3Client;
use Illuminate\Pagination\Paginator;
use Illuminate\Support\Collection;

class S3Object
{
    private S3Client $s3Client;

    public function __construct(
        private Credential $credential,
        private string $bucketName,
        private ?string $prefix = null
    ) {
        $this->s3Client = new S3Client($this->credential->config);
    }

    /**
     * Get AWS SDK ResultPaginator for efficient iteration over S3 objects.
     * Uses AWS SDK's native pagination with lazy evaluation.
     * Uses ListObjects (original S3 API) instead of ListObjectsV2.
     */
    public function iterator(): ResultPaginator
    {
        $params = [
            'Bucket' => $this->bucketName,
            'Delimiter' => '/',
        ];

        if ($this->prefix) {
            $params['Prefix'] = $this->prefix;
        }

        return $this->s3Client->getPaginator('ListObjects', $params);
    }

    /**
     * Fetch all objects in the bucket with optional prefix filtering.
     * Uses AWS SDK's native ResultPaginator for automatic continuation token handling.
     * WARNING: This loads ALL objects into memory - use iterator() for large buckets.
     */
    public function all(): Collection
    {
        try {
            $objects = collect();
            $paginator = $this->iterator();

            foreach ($paginator as $result) {
                // Add folders (CommonPrefixes)
                if (isset($result['CommonPrefixes'])) {
                    foreach ($result['CommonPrefixes'] as $commonPrefix) {
                        $folderName = $this->extractFolderName($commonPrefix['Prefix']);
                        $objects->push([
                            'type' => 'folder',
                            'name' => $folderName,
                            'key' => $commonPrefix['Prefix'],
                            'prefix' => $commonPrefix['Prefix'],
                            'size' => null,
                            'last_modified' => null,
                            'etag' => null,
                            'storage_class' => null,
                            'is_folder' => true,
                        ]);
                    }
                }

                // Add files (Contents)
                if (isset($result['Contents'])) {
                    foreach ($result['Contents'] as $object) {
                        // Skip if it's a folder marker (ends with /)
                        if (str_ends_with($object['Key'], '/')) {
                            continue;
                        }

                        $fileName = $this->extractFileName($object['Key']);
                        $objects->push([
                            'type' => 'file',
                            'name' => $fileName,
                            'key' => $object['Key'],
                            'prefix' => null,
                            'size' => $object['Size'],
                            'last_modified' => $object['LastModified']->format('Y-m-d H:i:s'),
                            'etag' => trim($object['ETag'], '"'),
                            'storage_class' => $object['StorageClass'] ?? 'STANDARD',
                            'is_folder' => false,
                        ]);
                    }
                }
            }

            return $objects->sortBy('is_folder')->sortBy('name');
        } catch (AwsException $e) {
            logger()->error("Failed to fetch S3 objects from bucket {$this->bucketName}: ".$e->getMessage());

            return collect();
        }
    }

    /**
     * Simple pagination using S3's native pagination (recommended approach).
     * More efficient as it doesn't need to count total objects.
     * Uses single S3 API call per page.
     * Uses ListObjects (original S3 API) instead of ListObjectsV2.
     */
    public function simplePaginate(int $perPage = 50, ?string $marker = null): Paginator
    {
        try {
            $params = [
                'Bucket' => $this->bucketName,
                'Delimiter' => '/',
                'MaxKeys' => $perPage,
            ];

            if ($this->prefix) {
                $params['Prefix'] = $this->prefix;
            }

            if ($marker) {
                $params['Marker'] = $marker;
            }

            $result = $this->s3Client->listObjects($params);

            $objects = collect();

            // Add folders (CommonPrefixes)
            if (isset($result['CommonPrefixes'])) {
                foreach ($result['CommonPrefixes'] as $commonPrefix) {
                    $folderName = $this->extractFolderName($commonPrefix['Prefix']);
                    $objects->push([
                        'type' => 'folder',
                        'name' => $folderName,
                        'key' => $commonPrefix['Prefix'],
                        'prefix' => $commonPrefix['Prefix'],
                        'size' => null,
                        'last_modified' => null,
                        'etag' => null,
                        'storage_class' => null,
                        'is_folder' => true,
                    ]);
                }
            }

            // Add files (Contents)
            if (isset($result['Contents'])) {
                foreach ($result['Contents'] as $object) {
                    // Skip if it's a folder marker (ends with /)
                    if (str_ends_with($object['Key'], '/')) {
                        continue;
                    }

                    $fileName = $this->extractFileName($object['Key']);
                    $objects->push([
                        'type' => 'file',
                        'name' => $fileName,
                        'key' => $object['Key'],
                        'prefix' => null,
                        'size' => $object['Size'],
                        'last_modified' => $object['LastModified']->format('Y-m-d H:i:s'),
                        'etag' => trim($object['ETag'], '"'),
                        'storage_class' => $object['StorageClass'] ?? 'STANDARD',
                        'is_folder' => false,
                    ]);
                }
            }

            // Sort: folders first, then files, both alphabetically
            $sortedObjects = $objects->sortBy('is_folder')->sortBy('name');

            // Store the next marker for the paginator (ListObjects uses NextMarker instead of NextContinuationToken)
            $nextToken = $result['NextMarker'] ?? null;
            $hasMorePages = $result['IsTruncated'] ?? false;

            return new Paginator(
                items: $sortedObjects,
                perPage: $perPage,
                currentPage: $this->getPageFromToken($marker),
                options: [
                    'path' => Paginator::resolveCurrentPath(),
                    'hasMorePages' => $hasMorePages,
                    'nextToken' => $nextToken,
                ]
            );
        } catch (AwsException $e) {
            logger()->error("Failed to paginate S3 objects from bucket {$this->bucketName}: ".$e->getMessage());

            return new Paginator(collect(), $perPage, 1, [
                'path' => Paginator::resolveCurrentPath(),
            ]);
        }
    }

    /**
     * Extract folder name from full prefix path.
     */
    private function extractFolderName(string $prefix): string
    {
        $prefix = rtrim($prefix, '/');

        if ($this->prefix) {
            $prefix = str_replace($this->prefix, '', $prefix);
        }

        return basename($prefix);
    }

    /**
     * Extract file name from full object key.
     */
    private function extractFileName(string $key): string
    {
        return basename($key);
    }

    /**
     * Convert marker to page number (simplified approach).
     */
    private function getPageFromToken(?string $marker): int
    {
        // For simplicity, we'll use page 1 for first load, page 2+ for subsequent loads
        // In a real implementation, you might want to store marker-to-page mapping
        return $marker ? 2 : 1;
    }

    /**
     * Get only file keys using AWS SDK's search() method with JMESPath.
     * More efficient for large buckets when you only need file keys.
     */
    public function getFileKeys(): \Generator
    {
        $paginator = $this->iterator();

        foreach ($paginator->search('Contents[?!ends_with(Key, `/`)].Key') as $key) {
            yield $key;
        }
    }

    /**
     * Get only folder prefixes using AWS SDK's search() method with JMESPath.
     * More efficient for large buckets when you only need folder prefixes.
     */
    public function getFolderPrefixes(): \Generator
    {
        $paginator = $this->iterator();

        foreach ($paginator->search('CommonPrefixes[].Prefix') as $prefix) {
            yield $prefix;
        }
    }

    /**
     * Count total objects (files only) in the bucket/prefix.
     * WARNING: This iterates through all pages to count objects.
     */
    public function count(): int
    {
        try {
            $count = 0;
            $paginator = $this->iterator();

            foreach ($paginator as $result) {
                if (isset($result['Contents'])) {
                    foreach ($result['Contents'] as $object) {
                        if (! str_ends_with($object['Key'], '/')) {
                            $count++;
                        }
                    }
                }
            }

            return $count;
        } catch (AwsException $e) {
            logger()->error("Failed to count S3 objects from bucket {$this->bucketName}: ".$e->getMessage());

            return 0;
        }
    }

    /**
     * Static method to create instance from credential and bucket.
     */
    public static function forBucket(Credential $credential, string $bucketName, ?string $prefix = null): self
    {
        return new self($credential, $bucketName, $prefix);
    }
}
