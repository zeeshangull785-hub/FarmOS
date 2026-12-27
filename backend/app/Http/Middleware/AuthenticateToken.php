<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use App\Services\AdminLockService;
use App\Services\TokenService;
use Closure;
use Illuminate\Http\Request;

class AuthenticateToken
{
    public function __construct(private TokenService $tokens, private AdminLockService $locks) {}

    public function handle(Request $request, Closure $next)
    {
        $raw = $request->bearerToken();
        $token = $raw ? $this->tokens->find($raw) : null;
        $user = $token?->user;

        if (! $token || ! $user) {
            throw new ApiException('UNAUTHENTICATED', 'Invalid or expired token.', 401);
        }
        if (! $user->is_active) {
            throw new ApiException('ACCOUNT_DISABLED', 'This account is disabled.', 403);
        }
        // Global single-Admin rule is enforced server-side on every request.
        if ($user->isAdmin() && ! $this->locks->heldBy($token)) {
            throw new ApiException('ADMIN_SESSION_EXPIRED', 'Admin session lock was lost or expired. Please sign in again.', 401);
        }

        $token->forceFill(['last_used_at' => now()])->save();
        $request->setUserResolver(fn () => $user);
        $request->attributes->set('auth_token', $token);

        return $next($request);
    }
}
