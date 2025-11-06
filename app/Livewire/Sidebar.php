<?php

namespace App\Livewire;

use App\Models\Credential;
use App\Queries\Aws\Region;
use Livewire\Attributes\Computed;
use Livewire\Component;
use Native\Desktop\Facades\Settings;

class Sidebar extends Component
{
    public string $activeRegion;

    public function mount(): void
    {
        $this->activeRegion = Settings::get('active-region', 'us-east-1');
    }

    #[Computed]
    public function activeCredential()
    {
        /** @var ?string $activeAccountId */
        $activeAccountId = Settings::get('active-account');

        if (! $activeAccountId) {
            return;
        }

        return Credential::find($activeAccountId);
    }

    #[Computed]
    public function credentials()
    {
        return Credential::all();
    }

    #[Computed]
    public function regions()
    {
        return app(Region::class)->all();
    }

    public function switchAccount(Credential $credential): void
    {
        Settings::set('active-account', $credential->id);

        $this->dispatch('account-switched');
    }

    public function switchRegion(string $region): void
    {
        $this->activeRegion = $region;
        Settings::set('active-region', $region);

        $this->dispatch('region-switched');
    }

    public function clearCredential(): void
    {
        Settings::forget('active-account');

        $this->dispatch('account-switched');
    }

    public function render()
    {
        return view('livewire.sidebar');
    }
}
