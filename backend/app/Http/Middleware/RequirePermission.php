<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;

class RequirePermission
{
    public function handle(Request $request, Closure $next, string ...$permissions)
    {
        $user = $request->user();
        foreach ($permissions as $p) {
            if (! $user || ! $user->hasPermission($p)) {
                throw new ApiException('FORBIDDEN', 'You do not have permission for this action.', 403);
            }
        }
        return $next($request);
    }
}
