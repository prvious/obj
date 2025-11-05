<?php

declare(strict_types=1);

use App\Models\Credential;
use App\Queries\Aws\S3\Bucket;
use Illuminate\Support\Collection;

describe('Bucket Query Class', function () {
    it('can be instantiated with a credential', function () {
        $credential = Credential::factory()->create();

        $bucketQuery = new Bucket($credential);

        expect($bucketQuery)->toBeInstanceOf(Bucket::class);
    });

    it('can be instantiated with a credential and region', function () {
        $credential = Credential::factory()->create();

        $bucketQuery = new Bucket($credential, 'us-west-2');

        expect($bucketQuery)->toBeInstanceOf(Bucket::class);
    });

    it('can be created using forCredential static method', function () {
        $credential = Credential::factory()->create();

        $bucketQuery = Bucket::forCredential($credential);

        expect($bucketQuery)->toBeInstanceOf(Bucket::class);
    });

    it('can be created using forCredential with region', function () {
        $credential = Credential::factory()->create();

        $bucketQuery = Bucket::forCredential($credential, 'eu-west-1');

        expect($bucketQuery)->toBeInstanceOf(Bucket::class);
    });

    it('all method returns a collection', function () {
        $credential = Credential::factory()->create([
            'access_key_id' => 'AKIAIOSFODNN7EXAMPLE',
            'secret_access_key' => 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
            'region' => 'us-east-1',
        ]);

        $bucketQuery = new Bucket($credential);

        $result = $bucketQuery->all();

        expect($result)->toBeInstanceOf(Collection::class);
    });

    it('all method returns empty collection when AWS credentials are invalid', function () {
        $credential = Credential::factory()->create([
            'access_key_id' => 'INVALID_KEY',
            'secret_access_key' => 'INVALID_SECRET',
            'region' => 'us-east-1',
        ]);

        $bucketQuery = new Bucket($credential);

        $result = $bucketQuery->all();

        expect($result)->toBeInstanceOf(Collection::class)
            ->and($result)->toBeEmpty();
    });

    it('handles AWS exceptions gracefully', function () {
        $credential = Credential::factory()->create([
            'access_key_id' => 'WILL_CAUSE_EXCEPTION',
            'secret_access_key' => 'WILL_CAUSE_EXCEPTION',
            'region' => 'invalid-region',
        ]);

        $bucketQuery = new Bucket($credential);

        // Should not throw exception, should return empty collection
        $result = $bucketQuery->all();

        expect($result)->toBeInstanceOf(Collection::class)
            ->and($result)->toBeEmpty();
    });

    it('getRegion method is available for individual bucket lookups', function () {
        $credential = Credential::factory()->create();

        $bucketQuery = new Bucket($credential);

        // Method should exist and be callable (though it will fail with fake credentials)
        expect(method_exists($bucketQuery, 'getRegion'))->toBeTrue();
    });
});
