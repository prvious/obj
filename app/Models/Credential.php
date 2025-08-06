<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Native\Laravel\Facades\System;

class Credential extends Model
{
    /** @use HasFactory<\Database\Factories\CredentialFactory> */
    use HasFactory,  HasUuids;

    protected $fillable = [
        'name',
        'access_key_id',
        'secret_access_key',
        'region',
        'default_bucket',
    ];

    protected function accessKeyId(): Attribute
    {
        return Attribute::make(
            get: fn ($value) => System::canEncrypt() ? System::decrypt($value) : $value,
            set: fn ($value) => System::canEncrypt() ? System::encrypt($value) : $value,
        );
    }

    protected function secretAccessKey(): Attribute
    {
        return Attribute::make(
            get: fn ($value) => System::canEncrypt() ? System::decrypt($value) : $value,
            set: fn ($value) => System::canEncrypt() ? System::encrypt($value) : $value,
        );
    }
}
