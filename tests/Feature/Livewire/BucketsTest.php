<?php

declare(strict_types=1);

use App\Livewire\Buckets;
use App\Models\Credential;
use Livewire\Livewire;
use Native\Desktop\Facades\Settings;

describe('Buckets Livewire Component', function () {
    beforeEach(function () {
        Settings::forget('active-bucket');
        Settings::forget('active-account');
        Settings::forget('active-region');
    });

    it('can be rendered', function () {
        Livewire::test(Buckets::class)
            ->assertStatus(200);
    });

    it('displays empty state when no buckets are available', function () {
        Livewire::test(Buckets::class)
            ->assertSee('No S3 buckets found.');
    });

    it('can select a bucket', function () {
        $bucketName = 'test-bucket';

        Livewire::test(Buckets::class)
            ->call('selectBucket', $bucketName)
            ->assertDispatched('bucket-selected', bucketName: $bucketName);

        expect(Settings::get('active-bucket'))->toBe($bucketName);
    });

    it('stores selected bucket in settings', function () {
        $bucketName = 'my-s3-bucket';

        Livewire::test(Buckets::class)
            ->call('selectBucket', $bucketName);

        expect(Settings::get('active-bucket'))->toBe($bucketName);
    });

    it('dispatches bucket-selected event when a bucket is selected', function () {
        $bucketName = 'production-bucket';

        Livewire::test(Buckets::class)
            ->call('selectBucket', $bucketName)
            ->assertDispatched('bucket-selected', bucketName: $bucketName);
    });

    it('returns null for active bucket when none is selected', function () {
        Livewire::test(Buckets::class)
            ->assertSet('activeBucket', null);
    });

    it('returns active bucket from settings', function () {
        $bucketName = 'stored-bucket';
        Settings::set('active-bucket', $bucketName);

        Livewire::test(Buckets::class)
            ->assertSet('activeBucket', $bucketName);
    });

    it('refreshes buckets when region is switched', function () {
        $credential = Credential::factory()->create();
        Settings::set('active-account', $credential->id);

        $component = Livewire::test(Buckets::class);

        // Trigger the event
        $component->dispatch('region-switched');

        // Component should still render successfully after refresh
        $component->assertStatus(200);
    });

    it('returns empty collection when no credential is set', function () {
        Settings::forget('active-account');

        $component = Livewire::test(Buckets::class);

        expect($component->get('buckets'))->toBeEmpty();
    });

    it('returns empty collection when credential does not exist', function () {
        Settings::set('active-account', 'non-existent-id');

        $component = Livewire::test(Buckets::class);

        expect($component->get('buckets'))->toBeEmpty();
    });
});
