<?php

namespace App\Providers;

use Native\Desktop\Contracts\ProvidesPhpIni;
use Native\Desktop\Facades\Menu;
use Native\Desktop\Facades\Window;

class NativeAppServiceProvider implements ProvidesPhpIni
{
    /**
     * Executed once the native application has been booted.
     * Use this method to open windows, register global shortcuts, etc.
     */
    public function boot(): void
    {
        Menu::create(
            Menu::app(),

            Menu::file(),

            Menu::edit(),

            Menu::window(),

            Menu::devTools(),
            Menu::make(
                Menu::route('clear')
                    ->hotkey('Cmd+Shift+C')
                    ->label('clear'),
            )->label('Credentials'),
        );

        Window::open()
            ->rememberState()
            ->minHeight(640)
            ->minWidth(1024)
            ->height(768)
            ->width(1024);
    }

    /**
     * Return an array of php.ini directives to be set.
     */
    public function phpIni(): array
    {
        return [];
    }
}
