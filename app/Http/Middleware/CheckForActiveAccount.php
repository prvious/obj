<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Native\Desktop\Facades\Settings;
use Symfony\Component\HttpFoundation\Response;

class CheckForActiveAccount
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (! Settings::get('active-account', null)) {
            return redirect()->route('credentials');
        }

        return $next($request);
    }
}
