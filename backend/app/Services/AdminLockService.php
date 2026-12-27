<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\AdminSessionLock;
use App\Models\AuthToken;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class AdminLockService
{
    public const KEY_PREFIX = 'admin:farm:';

    public static function keyForFarm(?int $farmId): string
    {
        return self::KEY_PREFIX.($farmId ?? 0);
    }

    public function ttl(): int
    {
        return (int) config('farmos.admin_lock_ttl_seconds');
    }

    /**
     * Atomically acquire the per-farm Admin lock for the given token.
     * Admins of different farms never block each other; only concurrent Admin
     * logins within the SAME farm are serialized.
     */
    public function acquire(User $user, AuthToken $token, ?string $deviceId = null): AdminSessionLock
    {
        $lockKey = self::keyForFarm($user->farm_id);

        return DB::transaction(function () use ($user, $token, $deviceId, $lockKey) {
            // Row lock on PostgreSQL; unique(lock_key) protects the first-insert race.
            $lock = AdminSessionLock::where('lock_key', $lockKey)->lockForUpdate()->first();
            $now = now();

            if ($lock && $lock->expires_at->isFuture() && $lock->auth_token_id !== $token->id) {
                throw new ApiException('ADMIN_SESSION_ACTIVE', 'Another Admin session is currently active on this farm.', 409);
            }

            $attrs = [
                'user_id' => $user->id,
                'auth_token_id' => $token->id,
                'device_id' => $deviceId,
                'heartbeat_at' => $now,
                'expires_at' => $now->copy()->addSeconds($this->ttl()),
            ];

            if ($lock) {
                $lock->update($attrs);
                return $lock;
            }

            try {
                return AdminSessionLock::create($attrs + ['lock_key' => $lockKey]);
            } catch (\Illuminate\Database\UniqueConstraintViolationException) {
                throw new ApiException('ADMIN_SESSION_ACTIVE', 'Another Admin session is currently active on this farm.', 409);
            }
        });
    }

    public function heldBy(AuthToken $token): ?AdminSessionLock
    {
        return AdminSessionLock::where('auth_token_id', $token->id)
            ->where('expires_at', '>', now())
            ->first();
    }

    public function heartbeat(AuthToken $token): bool
    {
        $now = now();
        return AdminSessionLock::where('auth_token_id', $token->id)
            ->where('expires_at', '>', $now)
            ->update(['heartbeat_at' => $now, 'expires_at' => $now->copy()->addSeconds($this->ttl())]) === 1;
    }

    public function release(AuthToken $token): void
    {
        AdminSessionLock::where('auth_token_id', $token->id)->delete();
    }
}
