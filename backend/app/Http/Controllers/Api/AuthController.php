<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Farm;
use App\Models\User;
use App\Services\AdminLockService;
use App\Services\EmailVerificationService;
use App\Services\InvitationService;
use App\Services\TokenService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class AuthController extends Controller
{
    public function __construct(
        private TokenService $tokens,
        private AdminLockService $locks,
        private EmailVerificationService $verifications,
        private InvitationService $invitations,
    ) {}

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'login' => 'required|string|max:255',
            'password' => 'required|string|max:255',
            'remember_me' => 'sometimes|boolean',
            'device_name' => 'nullable|string|max:100',
            'device_id' => 'nullable|string|max:100',
        ]);

        $user = User::where('username', $data['login'])->orWhere('email', $data['login'])->first();

        // Same response for unknown user / wrong password; always run a hash check to limit timing leaks.
        $ok = Hash::check($data['password'], $user?->password ?? '$2y$12$iC/32UJk6CUUblrQgJNVI.etiqltcFTscRFv5hXK0484jLqb48/dG');
        if (! $user || ! $ok) {
            throw new ApiException('INVALID_CREDENTIALS', 'Invalid username or password.', 401);
        }
        if (! $user->is_active) {
            throw new ApiException('ACCOUNT_DISABLED', 'This account is disabled.', 403);
        }
        if ($this->verifications->hasPendingVerification($user)) {
            throw new ApiException('EMAIL_NOT_VERIFIED', 'Please verify your email address before signing in.', 403);
        }

        $remember = (bool) ($data['remember_me'] ?? false);

        [$raw, $token] = DB::transaction(function () use ($user, $request, $data, $remember) {
            [$raw, $token] = $this->tokens->issue($user, $data['device_name'] ?? null, $request->ip(), $remember);
            if ($user->isAdmin()) {
                $this->locks->acquire($user, $token, $data['device_id'] ?? null); // throws 409 => whole login rolls back
            }
            return [$raw, $token];
        });

        ActivityLog::record($user, 'login', 'auth');

        return $this->ok([
            'token' => $raw,
            'expires_at' => $token->expires_at->toIso8601String(),
            'user' => $this->userPayload($user),
        ], 'Logged in.');
    }

    /**
     * Public self-registration is strictly for Farm Owners (Admin).
     * Staff and Doctor accounts are provisioned directly by the Farm Owner with a one-time temporary password.
     */
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'farm_name' => 'nullable|string|max:120',
            'username' => 'required|string|min:3|max:64|alpha_dash|unique:users,username',
            'email' => 'required|email|max:255|unique:users,email',
            'password' => 'required|string|min:6|max:255|confirmed',
            'role' => ['nullable', Rule::in(['admin', 'staff', 'doctor'])],
            'device_name' => 'nullable|string|max:100',
        ]);

        $requestedRole = $data['role'] ?? 'admin';
        if ($requestedRole !== 'admin') {
            throw new ApiException(
                'OWNER_PROVISIONED_ONLY',
                ucfirst($requestedRole).' accounts are created by the Farm Owner. Sign in using the temporary credentials sent to you.',
                403
            );
        }

        try {
            $user = DB::transaction(function () use ($data) {
                $farmName = trim((string) ($data['farm_name'] ?? '')) ?: ($data['name']."'s Farm");
                $farm = Farm::create(['name' => $farmName]);

                $user = User::create([
                    'name' => $data['name'],
                    'username' => strtolower($data['username']),
                    'email' => strtolower($data['email']),
                    'password' => $data['password'],
                    'role' => 'admin',
                    'is_active' => true,
                    'must_change_password' => false,
                    'farm_id' => $farm->id,
                ]);

                ActivityLog::record($user, 'register', 'auth', $user, null, ['role' => 'admin']);
                return $user;
            });
        } catch (\DomainException $e) {
            throw new ApiException('ADMIN_LIMIT_REACHED', $e->getMessage(), 422);
        }

        $verification = $this->verifications->sendCode($user);

        return $this->ok([
            'requires_verification' => true,
            'role' => $user->role,
            'email' => $user->email,
            'verification_token' => $verification['verification_token'],
            'expires_at' => $verification['expires_at'],
            ...($verification['dev_code'] ? ['dev_verification_code' => $verification['dev_code']] : []),
        ], 'Verification code sent to your email.', 201);
    }

    public function verifyEmail(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => 'required|email|max:255',
            'code' => 'required|string|size:6',
            'verification_token' => 'required|string|max:128',
            'device_name' => 'nullable|string|max:100',
        ]);

        $user = $this->verifications->verify($data['email'], $data['code'], $data['verification_token']);
        [$raw, $token] = DB::transaction(function () use ($user, $data, $request) {
            [$raw, $token] = $this->tokens->issue($user, $data['device_name'] ?? 'android', $request->ip(), true);
            if ($user->isAdmin()) {
                $this->locks->acquire($user, $token, null);
            }
            return [$raw, $token];
        });

        return $this->ok([
            'token' => $raw,
            'expires_at' => $token->expires_at->toIso8601String(),
            'user' => $this->userPayload($user),
        ], 'Email verified successfully.');
    }

    public function resendVerification(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => 'required|email|max:255',
        ]);

        $user = User::where('email', strtolower(trim($data['email'])))->first();
        if (! $user || $user->email_verified_at !== null) {
            return $this->ok(['sent' => true], 'If this account awaits verification, a new code has been sent.');
        }

        $verification = $this->verifications->sendCode($user);

        return $this->ok([
            'sent' => true,
            'email' => $user->email,
            'verification_token' => $verification['verification_token'],
            'expires_at' => $verification['expires_at'],
            ...($verification['dev_code'] ? ['dev_verification_code' => $verification['dev_code']] : []),
        ], 'A new verification code has been sent to your email.');
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'login' => 'required|string|max:255',
        ]);

        $user = User::where('email', strtolower($data['login']))
            ->orWhere('username', strtolower($data['login']))
            ->first();

        $devCode = null;
        if ($user && $user->is_active) {
            $code = (string) random_int(100000, 999999);
            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $user->email],
                ['token' => hash('sha256', $code), 'created_at' => now()]
            );
            ActivityLog::record($user, 'forgot_password', 'auth', $user);
            if (config('app.debug') && ! app()->isProduction()) {
                $devCode = $code;
            }
        }

        // Same generic message whether account exists or not; dev_code only exposed when APP_DEBUG=true.
        $payload = ['message_sent' => true];
        if ($devCode !== null) {
            $payload['dev_reset_code'] = $devCode;
        }

        return $this->ok($payload, 'If an account matches, a 6-digit reset code has been generated.');
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'login' => 'required|string|max:255',
            'code' => 'required|string|size:6',
            'password' => 'required|string|min:6|max:255|confirmed',
        ]);

        $user = User::where('email', strtolower($data['login']))
            ->orWhere('username', strtolower($data['login']))
            ->first();

        if (! $user) {
            throw new ApiException('INVALID_RESET_CODE', 'Invalid or expired reset code.', 422);
        }

        $row = DB::table('password_reset_tokens')->where('email', $user->email)->first();
        $expired = ! $row || now()->diffInMinutes($row->created_at) > 15;
        if ($expired || ! hash_equals((string) $row->token, hash('sha256', $data['code']))) {
            throw new ApiException('INVALID_RESET_CODE', 'Invalid or expired reset code.', 422);
        }

        DB::transaction(function () use ($user, $data) {
            $user->update(['password' => $data['password']]);
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();
            $this->tokens->revokeAllForUser($user);
            ActivityLog::record($user, 'reset_password', 'auth', $user);
        });

        return $this->ok(null, 'Password reset successfully. Please sign in with your new password.');
    }

    public function logout(Request $request): JsonResponse
    {
        $token = $request->attributes->get('auth_token');
        DB::transaction(function () use ($token) {
            $this->locks->release($token);
            $this->tokens->revoke($token);
        });
        ActivityLog::record($request->user(), 'logout', 'auth');

        return $this->ok(null, 'Logged out.');
    }

    public function me(Request $request): JsonResponse
    {
        return $this->ok($this->userPayload($request->user()));
    }

    public function heartbeat(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user->isAdmin() && ! $this->locks->heartbeat($request->attributes->get('auth_token'))) {
            throw new ApiException('ADMIN_SESSION_EXPIRED', 'Admin session lock expired.', 401);
        }
        return $this->ok(['ttl_seconds' => $this->locks->ttl()]);
    }

    public function changePassword(Request $request): JsonResponse
    {
        $user = $request->user();
        $rules = [
            'password' => 'required|string|min:6|max:255|confirmed',
        ];
        if (! $user->must_change_password) {
            $rules['current_password'] = 'required|string|max:255';
        }
        $data = $request->validate($rules);

        if (! $user->must_change_password && ! Hash::check($data['current_password'], $user->password)) {
            throw new ApiException('INVALID_CURRENT_PASSWORD', 'Current password is incorrect.', 422);
        }

        $user->update([
            'password' => $data['password'],
            'must_change_password' => false,
        ]);

        ActivityLog::record($user, 'change_password', 'auth', $user);

        return $this->ok(['user' => $this->userPayload($user->fresh())], 'Password updated successfully.');
    }

    private function userPayload(User $u): array
    {
        return [
            'id' => $u->id,
            'name' => $u->name,
            'username' => $u->username,
            'role' => $u->role,
            'farm_id' => $u->farm_id,
            'must_change_password' => (bool) $u->must_change_password,
            'permissions' => $u->effectivePermissions(),
        ];
    }
}
