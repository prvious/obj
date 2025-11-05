<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Native\Desktop\Facades\System;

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

    protected function initials(): Attribute
    {
        return Attribute::make(
            get: fn () => strtoupper(substr($this->name, 0, 2)),
        );
    }

    // public function accessKeyId(): Attribute
    // {
    //     return Attribute::make(
    //         get: fn () => System::decrypt($this->attributes['access_key_id']),
    //     );
    // }

    // public function secretAccessKey(): Attribute
    // {
    //     return Attribute::make(
    //         get: fn () => System::decrypt($this->attributes['secret_access_key']),
    //     );
    // }

    protected function endpoint(): Attribute
    {
        return Attribute::make(
            get: fn () => "https://s3.{$this->region}.amazonaws.com",
        );
    }

    protected function config(): Attribute
    {
        return Attribute::make(
            get: fn () => [
                'version' => 'latest',
                // 'region' => $this->region,
                'credentials' => [
                    'key' => $this->access_key_id,
                    'secret' => $this->secret_access_key,
                ],
                'endpoint' => 'https://s3.amazonaws.com',
            ]
        );
    }
}
