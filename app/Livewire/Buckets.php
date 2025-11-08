<?php

namespace App\Livewire;

use App\Models\Credential;
use App\Queries\Aws\S3\Bucket;
use Livewire\Attributes\Computed;
use Livewire\Attributes\Lazy;
use Livewire\Attributes\On;
use Livewire\Component;
use Native\Desktop\Facades\Settings;

#[Lazy]
class Buckets extends Component
{
    #[Computed()]
    public function buckets()
    {
        $activeCredential = Settings::get('active-account');

        if (! $activeCredential) {
            return collect();
        }

        $credential = Credential::find($activeCredential);

        if (! $credential) {
            return collect();
        }

        $activeRegion = Settings::get('active-region', 'us-east-1');

        $buckets = Bucket::forCredential($credential, $activeRegion)->all();

        if ($this->activeBucket) {
            $buckets = $buckets->sortByDesc(fn ($bucket) => $bucket['name'] === $this->activeBucket);
        }

        return $buckets;
    }

    #[Computed]
    public function activeBucket()
    {
        return Settings::get('active-bucket');
    }

    #[On('region-switched')]
    #[On('account-switched')]
    public function refreshBuckets(): void
    {
        unset($this->buckets);
    }

    public function selectBucket(string $bucketName): void
    {
        Settings::set('active-bucket', $bucketName);

        $this->dispatch('bucket-selected', bucketName: $bucketName);
    }

    public function placeholder()
    {
        return <<<'HTML'
        <div class="space-y-3">
            <x-mog::skeleton class="h-12 w-full" />
            <x-mog::skeleton class="h-12 w-full" />
            <x-mog::skeleton class="h-12 w-full" />
        </div>
        HTML;
    }

    public function render()
    {
        return view('livewire.buckets');
    }
}
