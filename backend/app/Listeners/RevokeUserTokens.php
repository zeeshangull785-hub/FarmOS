<?php

namespace App\Listeners;

use App\Events\UserDeactivated;
use App\Models\AuthToken;

class RevokeUserTokens
{
    public function handle(UserDeactivated $event): void
    {
        AuthToken::where('user_id', $event->user->id)
            ->whereNull('revoked_at')
            ->update(['revoked_at' => now()]);
    }
}
