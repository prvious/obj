<?php

declare(strict_types=1);

use App\Models\Credential;
use App\Queries\Aws\S3\S3Object;
use Aws\ResultPaginator;
use Illuminate\Pagination\Paginator;
use Illuminate\Support\Collection;

describe('Object Query Class', function () {
    it('can be instantiated with credential and bucket name', function () {
        $credential = Credential::factory()->create();
        $bucketName = 'test-bucket';

        $objectQuery = new S3Object($credential, $bucketName);

        expect($objectQuery)->toBeInstanceOf(S3Object::class);
    });

    it('can be instantiated with credential, bucket name, and prefix', function () {
        $credential = Credential::factory()->create();
        $bucketName = 'test-bucket';
        $prefix = 'images/2024/';

        $objectQuery = new S3Object($credential, $bucketName, $prefix);

        expect($objectQuery)->toBeInstanceOf(S3Object::class);
    });

    it('can be created using forBucket static method', function () {
        $credential = Credential::factory()->create();
        $bucketName = 'test-bucket';

        $objectQuery = S3Object::forBucket($credential, $bucketName);

        expect($objectQuery)->toBeInstanceOf(S3Object::class);
    });

    it('can be created using forBucket with prefix', function () {
        $credential = Credential::factory()->create();
        $bucketName = 'test-bucket';
        $prefix = 'documents/';

        $objectQuery = S3Object::forBucket($credential, $bucketName, $prefix);

        expect($objectQuery)->toBeInstanceOf(S3Object::class);
    });

    it('all method returns a collection', function () {
        $credential = Credential::factory()->create([
            'access_key_id' => 'AKIAIOSFODNN7EXAMPLE',
            'secret_access_key' => 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
            'region' => 'us-east-1',
        ]);

        $objectQuery = new S3Object($credential, 'test-bucket');

        $result = $objectQuery->all();

        expect($result)->toBeInstanceOf(Collection::class);
    });

    it('all method returns empty collection when AWS credentials are invalid', function () {
        $credential = Credential::factory()->create([
            'access_key_id' => 'INVALID_KEY',
            'secret_access_key' => 'INVALID_SECRET',
            'region' => 'us-east-1',
        ]);

        $objectQuery = new S3Object($credential, 'test-bucket');

        $result = $objectQuery->all();

        expect($result)->toBeInstanceOf(Collection::class)
            ->and($result)->toBeEmpty();
    });

    it('iterator method returns ResultPaginator', function () {
        $credential = Credential::factory()->create([
            'access_key_id' => 'AKIAIOSFODNN7EXAMPLE',
            'secret_access_key' => 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
            'region' => 'us-east-1',
        ]);

        $objectQuery = new S3Object($credential, 'test-bucket');

        $result = $objectQuery->iterator();

        expect($result)->toBeInstanceOf(ResultPaginator::class);
    });

    it('simplePaginate method returns Paginator', function () {
        $credential = Credential::factory()->create([
            'access_key_id' => 'AKIAIOSFODNN7EXAMPLE',
            'secret_access_key' => 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
            'region' => 'us-east-1',
        ]);

        $objectQuery = new S3Object($credential, 'test-bucket');

        $result = $objectQuery->simplePaginate(10);

        expect($result)->toBeInstanceOf(Paginator::class);
    });

    it('handles AWS exceptions gracefully in all methods', function () {
        $credential = Credential::factory()->create([
            'access_key_id' => 'WILL_CAUSE_EXCEPTION',
            'secret_access_key' => 'WILL_CAUSE_EXCEPTION',
            'region' => 'invalid-region',
        ]);

        $objectQuery = new S3Object($credential, 'non-existent-bucket');

        // Should not throw exceptions, should return empty/default results
        $allResult = $objectQuery->all();
        $simplePaginateResult = $objectQuery->simplePaginate(10);

        expect($allResult)->toBeInstanceOf(Collection::class)
            ->and($allResult)->toBeEmpty()
            ->and($simplePaginateResult)->toBeInstanceOf(Paginator::class);
    });

    it('forBucket static method works correctly', function () {
        $credential = Credential::factory()->create();
        $bucketName = 'my-test-bucket';
        $prefix = 'uploads/images/';

        $objectQuery1 = S3Object::forBucket($credential, $bucketName);
        $objectQuery2 = S3Object::forBucket($credential, $bucketName, $prefix);

        expect($objectQuery1)->toBeInstanceOf(S3Object::class)
            ->and($objectQuery2)->toBeInstanceOf(S3Object::class);
    });

    it('can handle different per page sizes for pagination', function () {
        $credential = Credential::factory()->create();
        $objectQuery = new S3Object($credential, 'test-bucket');

        $result1 = $objectQuery->simplePaginate(25);
        $result2 = $objectQuery->simplePaginate(50);

        expect($result1->perPage())->toBe(25)
            ->and($result2->perPage())->toBe(50);
    });

    it('count method returns integer', function () {
        $credential = Credential::factory()->create([
            'access_key_id' => 'AKIAIOSFODNN7EXAMPLE',
            'secret_access_key' => 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
            'region' => 'us-east-1',
        ]);

        $objectQuery = new S3Object($credential, 'test-bucket');

        $result = $objectQuery->count();

        expect($result)->toBeInt()
            ->and($result)->toBeGreaterThanOrEqual(0);
    });

    it('getFileKeys method returns generator', function () {
        $credential = Credential::factory()->create([
            'access_key_id' => 'AKIAIOSFODNN7EXAMPLE',
            'secret_access_key' => 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
            'region' => 'us-east-1',
        ]);

        $objectQuery = new S3Object($credential, 'test-bucket');

        $result = $objectQuery->getFileKeys();

        expect($result)->toBeInstanceOf(\Generator::class);
    });

    it('getFolderPrefixes method returns generator', function () {
        $credential = Credential::factory()->create([
            'access_key_id' => 'AKIAIOSFODNN7EXAMPLE',
            'secret_access_key' => 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
            'region' => 'us-east-1',
        ]);

        $objectQuery = new S3Object($credential, 'test-bucket');

        $result = $objectQuery->getFolderPrefixes();

        expect($result)->toBeInstanceOf(\Generator::class);
    });
});
