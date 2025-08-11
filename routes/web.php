<?php

use App\Http\Controllers\CredentialController;
use App\Http\Middleware\CheckActiveAccount;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::middleware(CheckActiveAccount::class)->group(function () {
    Route::get('/', function () {
        return Inertia::render('home');
    });
});

Route::resource('credentials', CredentialController::class);
