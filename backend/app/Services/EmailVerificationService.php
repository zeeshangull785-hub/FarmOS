<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Mail\EmailVerificationCodeMail;
use App\Models\ActivityLog;
use App\Models\EmailVerificationCode;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

class EmailVerificationService
{
    public const TTL_MINUTES = 15;
    public const MAX_ATTEMPTS = 5;

    /**
     * Issue a fresh 6-digit verification code + cryptographic verification token,
     * persist only SHA-256 hashes, and send the verification email.
     *
     * @return array{verification_token: string, expires_at: string, dev_code: ?string}
     */
    public function sendCode(User $user): array
    {
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $rawToken = bin2hex(random_bytes(32));
        $expiresAt = now()->addMinutes(self::TTL_MINUTES);

        // Invalidate any previous pending codes for this user
        EmailVerificationCode::where('user_id', $user->id)
            ->whereNull('verified_at')
            ->delete();

        EmailVerificationCode::create([
            'user_id' => $user->id,
            'email' => $user->email,
            'token_hash' => hash('sha256', $rawToken),
            'code_hash' => hash('sha256', $code),
            'attempts' => 0,
            'expires_at' => $expiresAt,
        ]);

        Mail::to($user->email)->send(new EmailVerificationCodeMail($user, $code, $rawToken, self::TTL_MINUTES));

        ActivityLog::record($user, 'verification_sent', 'auth', $user);

        return [
            'verification_token' => $rawToken,
            'expires_at' => $expiresAt->toIso8601String(),
            'dev_code' => config('app.debug') && ! app()->isProduction() ? $code : null,
        ];
    }

    /**
     * Verify email using the 6-digit code and verification token.
     */
    public function verify(string $email, string $code, string $verificationToken): User
    {
        $record = EmailVerificationCode::where('email', strtolower(trim($email)))
            ->where('token_hash', hash('sha256', trim($verificationToken)))
            ->whereNull('verified_at')
            ->first();

        if (! $record) {
            throw new ApiException('INVALID_VERIFICATION_TOKEN', 'Invalid or expired verification request.', 422);
        }

        if ($record->expires_at->isPast()) {
            throw new ApiException('VERIFICATION_EXPIRED', 'Verification code has expired. Please request a new code.', 422);
        }

        if ($record->attempts >= self::MAX_ATTEMPTS) {
            throw new ApiException('TOO_MANY_ATTEMPTS', 'Too many invalid attempts. Please request a new code.', 429);
        }

        if (! hash_equals($record->code_hash, hash('sha256', trim($code)))) {
            $record->increment('attempts');
            throw new ApiException('INVALID_VERIFICATION_CODE', 'Invalid verification code.', 422);
        }

        return DB::transaction(function () use ($record) {
            $record->update(['verified_at' => now()]);
            $user = User::findOrFail($record->user_id);
            $user->forceFill(['email_verified_at' => now()])->save();

            ActivityLog::record($user, 'email_verified', 'auth', $user);
            return $user;
        });
    }

    public function hasPendingVerification(User $user): bool
    {
        return $user->email_verified_at === null
            && EmailVerificationCode::where('user_id', $user->id)->whereNull('verified_at')->exists();
    }
}
