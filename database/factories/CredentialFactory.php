<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Credential>
 */
class CredentialFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->company().' AWS',
            'access_key_id' => fake()->regexify('[A-Z0-9]{20}'),
            'secret_access_key' => fake()->regexify('[A-Za-z0-9/+=]{40}'),
            'region' => fake()->randomElement(['us-east-1', 'us-west-2', 'eu-west-1', 'ap-southeast-1']),
            'default_bucket' => fake()->optional()->slug(),
        ];
    }
}
