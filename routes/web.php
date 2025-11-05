<?php

use App\Http\Middleware\CheckForActiveAccount;
use App\Livewire\Credentials;
use App\Livewire\Home;
use Illuminate\Support\Facades\Route;
use Native\Desktop\Facades\Settings;

Route::get('/', Home::class)->middleware(CheckForActiveAccount::class)->name('home');

Route::get('/credentials', Credentials::class)->name('credentials');

Route::get('/clear', function () {
    Settings::clear();

    return redirect()->route('home');
})->name('clear');
