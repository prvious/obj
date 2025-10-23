<?php

namespace App\Livewire\Forms;

use App\Models\Credential;
use Livewire\Attributes\Validate;
use Livewire\Form;

class CreateCredential extends Form
{
    #[Validate('required|string|min:10|max:5')]
    public string $name;

    #[Validate('required|string|max:255')]
    public string $access_key_id;

    #[Validate('required|string|max:255')]
    public string $secret_access_key;

    #[Validate('required|string|max:255')]
    public string $region;

    #[Validate('nullable|string|max:255')]
    public string $default_bucket;

    public function save()
    {
        Credential::query()
            ->create([
                'name' => $this->name,
                'access_key_id' => $this->access_key_id,
                'secret_access_key' => $this->secret_access_key,
                'region' => $this->region,
                'default_bucket' => $this->default_bucket,
            ]);
    }
}
