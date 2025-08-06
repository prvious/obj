<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('credentials', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name');
            $table->text('access_key_id');
            $table->text('secret_access_key');
            $table->string('region')->default('us-east-1');
            $table->string('default_bucket')->nullable();
            $table->timestamps();
        });
    }
};
