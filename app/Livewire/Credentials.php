<?php

namespace App\Livewire;

use App\Livewire\Forms\CreateCredential;
use App\Models\Credential;
use App\Queries\Aws\Region;
use Illuminate\Support\Collection;
use Livewire\Attributes\Computed;
use Livewire\Component;
use Native\Desktop\Facades\Settings;

class Credentials extends Component
{
    public CreateCredential $form;

    #[Computed()]
    public function credentials()
    {
        return Credential::all();
    }

    #[Computed]
    public function regions(): Collection
    {
        return app(Region::class)->all();
    }

    public function select(Credential $credential)
    {
        Settings::set('active-account', $credential->id);

        $this->redirect(route('home'), true);
    }

    public function delete(Credential $credential)
    {
        $credential->delete();
    }

    public function save()
    {
        $this->form->validate();

        $credential = $this->form->save();

        Settings::set('active-account', $credential->id);

        $this->redirect(route('home'), true);
    }

    public function render()
    {
        return view('livewire.credentials');
    }
}
