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
        {{ $slot }}

        <x-mog::overlay />
    </body>
</html>
