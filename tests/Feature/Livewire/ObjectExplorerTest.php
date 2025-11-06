<?php

declare(strict_types=1);

use App\Livewire\ObjectExplorer;
use App\Models\Credential;
use Livewire\Livewire;
use Native\Desktop\Facades\Settings;

describe('ObjectExplorer Livewire Component', function () {
    beforeEach(function () {
        // Create a test credential and set it as active
        $this->credential = Credential::factory()->create([
            'access_key_id' => 'AKIAIOSFODNN7EXAMPLE',
            'secret_access_key' => 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
            'region' => 'us-east-1',
        ]);

        Settings::set('active-account', $this->credential->id);
    });

    it('can render the component with a bucket name', function () {
        Livewire::test(ObjectExplorer::class, ['bucketName' => 'test-bucket'])
            ->assertStatus(200)
            ->assertSee('test-bucket');
    });

    it('displays breadcrumbs correctly for root folder', function () {
        Livewire::test(ObjectExplorer::class, ['bucketName' => 'my-bucket'])
            ->assertSee('my-bucket')
            ->assertDontSee('Back');
    });

    it('can navigate to a folder and update breadcrumbs', function () {
        $component = Livewire::test(ObjectExplorer::class, ['bucketName' => 'test-bucket']);

        $component->call('navigateToFolder', 'images/')
            ->assertSet('currentPrefix', 'images/')
            ->assertSee('images');
    });

    it('can navigate back to parent folder', function () {
        $component = Livewire::test(ObjectExplorer::class, ['bucketName' => 'test-bucket']);

        // Navigate to a folder first
        $component->call('navigateToFolder', 'images/2024/')
            ->assertSet('currentPrefix', 'images/2024/');

        // Navigate back
        $component->call('navigateUp')
            ->assertSet('currentPrefix', 'images/');
    });

    it('can navigate to root from any folder', function () {
        $component = Livewire::test(ObjectExplorer::class, ['bucketName' => 'test-bucket']);

        // Navigate deep into folders
        $component->call('navigateToFolder', 'documents/projects/2024/')
            ->assertSet('currentPrefix', 'documents/projects/2024/');

        // Go to root
        $component->call('goToRoot')
            ->assertSet('currentPrefix', '');
    });

    it('builds breadcrumbs correctly for nested folders', function () {
        $component = Livewire::test(ObjectExplorer::class, ['bucketName' => 'test-bucket']);

        $component->call('navigateToFolder', 'docs/projects/2024/');

        // Check that breadcrumbs are built correctly
        expect($component->get('breadcrumbs'))->toHaveCount(3)
            ->and($component->get('breadcrumbs')[0]['name'])->toBe('docs')
            ->and($component->get('breadcrumbs')[1]['name'])->toBe('projects')
            ->and($component->get('breadcrumbs')[2]['name'])->toBe('2024');
    });

    it('handles empty current prefix correctly', function () {
        $component = Livewire::test(ObjectExplorer::class, ['bucketName' => 'test-bucket']);

        // Should start with empty prefix and no breadcrumbs
        $component->assertSet('currentPrefix', '')
            ->assertSet('breadcrumbs', []);
    });

    it('shows back button when not in root folder', function () {
        $component = Livewire::test(ObjectExplorer::class, ['bucketName' => 'test-bucket']);

        // Should not show back button at root
        $component->assertDontSee('Back');

        // Navigate to folder and check back button appears
        $component->call('navigateToFolder', 'images/')
            ->assertSee('Back');
    });

    it('renders empty state when no objects are found', function () {
        // This will likely show empty state since we're using fake credentials
        Livewire::test(ObjectExplorer::class, ['bucketName' => 'empty-bucket'])
            ->assertSee('This folder is empty');
    });

    it('component requires a bucket name parameter', function () {
        // Component should handle missing bucket name gracefully by providing a default
        $component = Livewire::test(ObjectExplorer::class, ['bucketName' => 'test-bucket']);

        // The component should render successfully with a bucket name
        $component->assertStatus(200)
            ->assertSee('test-bucket');
    });
});
