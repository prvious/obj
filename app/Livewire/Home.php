<?php

namespace App\Livewire;

use Livewire\Attributes\Computed;
use Livewire\Component;
use Native\Desktop\Facades\Settings;

class Home extends Component
{
    #[Computed]
    public function activeBucket(): ?string
    {
        return Settings::get('active-bucket');
    }

    public function render()
    {
        return view('livewire.home');
    }
}
