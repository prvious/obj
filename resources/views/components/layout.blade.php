<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8" />
        <meta
            name="viewport"
            content="width=device-width, initial-scale=1.0" />
        <meta
            name="csrf-token"
            content="{{ csrf_token() }}" />

        <title>{{ $title ?? 'Obj' }}</title>

        <!-- Fonts -->
        <link
            rel="preconnect"
            href="https://fonts.bunny.net" />

        <link
            href="https://fonts.bunny.net/css?family=jetbrains-mono:400,500,600"
            rel="stylesheet" />

        @vite(['resources/css/app.css', 'resources/js/app.js'])
    </head>
    <body class="bg-background text-foreground font-jetbrains h-dvh max-h-dvh antialiased">
        <div
            x-data="{ open: $persist(false) }"
            class="bg-sidebar flex h-full w-full justify-center p-3">
            <livewire:sidebar />

            <main class="bg-background border-border basis-full rounded-3xl border p-4 text-sm">
                {{ $slot }}
            </main>

            <aside
                x-cloak
                class="animate-in bg-background shrink-0 transition-[width] duration-200 ease-in-out"
                x-bind:class="{
                    'w-80 rounded-3xl border border-border ml-2': open,
                    'w-0': ! open,
                }"></aside>
        </div>

        <x-mog::overlay />
    </body>
</html>
