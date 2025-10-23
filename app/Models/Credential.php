<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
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

    protected function accessKeyId(): Attribute
    {
        return Attribute::make(
            get: fn($value) => $this->canUseSystemEncryption() ? System::decrypt($value) : \decrypt($value),
            set: fn($value) => $this->canUseSystemEncryption() ? System::encrypt($value) : \encrypt($value),
        );
    }

    protected function secretAccessKey(): Attribute
    {
        return Attribute::make(
            get: fn($value) => $this->canUseSystemEncryption() ? System::decrypt($value) : \decrypt($value),
            set: fn($value) => $this->canUseSystemEncryption() ? System::encrypt($value) : \encrypt($value),
        );
    }

    private function canUseSystemEncryption(): bool
    {
        try {
            return System::canEncrypt() === true;
        } catch (\Exception $e) {
            return false;
        }
    }

    public function buckets(): HasMany
    {
        return $this->hasMany(Bucket::class);
    }
}
