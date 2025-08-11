<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Native\Laravel\Facades\Settings;
use Symfony\Component\HttpFoundation\Response;

class CheckActiveAccount
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! Settings::get('active_account')) {
            return \to_route('credentials.index');
        }

        return $next($request);
    }
}
