<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/**
 * Adds strict API security headers and strips untrusted Proxy headers
 * (mitigating HTTP_PROXY / Guzzle MITM advisories before outbound payment calls).
 */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next)
    {
        // Mitigate HTTP_PROXY header injection (e.g., Guzzle GHSA-jxpx-53gf-mvvw)
        $request->headers->remove('Proxy');
        unset($_SERVER['HTTP_PROXY']);

        $response = $next($request);

        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Referrer-Policy', 'no-referrer');
        $response->headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
        $response->headers->set('Cache-Control', 'no-store, no-cache, must-revalidate, private');

        if ($request->isSecure()) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        return $response;
    }
}
