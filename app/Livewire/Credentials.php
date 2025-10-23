<?php

namespace App\Livewire;

use App\Livewire\Forms\CreateCredential;
use App\Models\Credential;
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
    public function regions(): array
    {
        return ['af-south-1', 'ap-east-1', 'ap-east-2', 'ap-northeast-1', 'ap-northeast-2', 'ap-northeast-3', 'ap-south-1', 'ap-south-2', 'ap-southeast-1', 'ap-southeast-2', 'ap-southeast-3', 'ap-southeast-4', 'ap-southeast-5', 'ap-southeast-7', 'ca-central-1', 'ca-west-1', 'eu-central-1', 'eu-central-2', 'eu-north-1', 'eu-south-1', 'eu-south-2', 'eu-west-1', 'eu-west-2', 'eu-west-3', 'il-central-1', 'me-central-1', 'me-south-1', 'mx-central-1', 'sa-east-1', 'us-east-1', 'us-east-2', 'us-west-1', 'us-west-2'];
    }

    public function select(Credential $credential)
    {
        Settings::set('active-account', $credential->id);

        $this->redirect(route('home'), true);
    }

    public function save()
    {
        $this->form->validate();

        $this->form->save();
    }

    public function render()
    {
        return view('livewire.credentials');
    }
}
