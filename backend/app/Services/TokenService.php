<?php

namespace App\Services;

use App\Models\AuthToken;
use App\Models\User;

class TokenService
{
    /** @return array{0: string, 1: AuthToken} raw token (returned once) and stored record */
    public function issue(User $user, ?string $device = null, ?string $ip = null, bool $remember = false): array
    {
        $raw = bin2hex(random_bytes(32));
        if ($user->isDoctor()) {
            // WhatsApp-style persistent Doctor session (365 days until explicit logout or deactivation)
            $ttlMinutes = 60 * 24 * 365;
        } else {
            $ttlMinutes = $remember
                ? max((int) config('farmos.token_ttl_minutes'), 60 * 24 * 30) // 30 days when Remember Me is checked
                : (int) config('farmos.token_ttl_minutes');
        }

        $token = AuthToken::create([
            'user_id' => $user->id,
            'token_hash' => $this->hash($raw),
            'device_name' => $device,
            'ip_address' => $ip,
            'expires_at' => now()->addMinutes($ttlMinutes),
        ]);

        return [$raw, $token];
    }

    public function hash(string $raw): string
    {
        return hash('sha256', $raw);
    }

    public function find(string $raw): ?AuthToken
    {
        return AuthToken::where('token_hash', $this->hash($raw))
            ->whereNull('revoked_at')
            ->where('expires_at', '>', now())
            ->first();
    }

    public function revoke(AuthToken $token): void
    {
        $token->update(['revoked_at' => now()]);
    }

    public function revokeAllForUser(User $user): void
    {
        AuthToken::where('user_id', $user->id)->whereNull('revoked_at')->update(['revoked_at' => now()]);
    }
}
