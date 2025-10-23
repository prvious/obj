<?php

namespace Database\Seeders;

use App\Models\Bucket;
use App\Models\Credential;
use App\Models\User;
// use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // User::factory(10)->create();

        Credential::factory(3)
            ->has(Bucket::factory()->count(5))
            ->create();
    }
}
