<?php

namespace App\Livewire;

use App\Models\Bucket;
use Livewire\Attributes\Computed;
use Livewire\Component;
use Native\Desktop\Facades\Settings;

class Home extends Component
{
    #[Computed()]
    public function buckets()
    {
        return Bucket::query()->whereCredentialId(Settings::get('active-account'))->get();
    }

    public function render()
    {
        return view('livewire.home');
    }
}
