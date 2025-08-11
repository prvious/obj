<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCredentialRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'access_key_id' => ['required', 'string'],
            'secret_access_key' => ['required', 'string'],
            'region' => ['required', 'string', 'max:255'],
            'default_bucket' => ['nullable', 'string', 'max:255'],
        ];
    }
}
