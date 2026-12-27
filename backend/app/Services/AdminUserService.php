<?php

namespace App\Services;

use App\Events\UserDeactivated;
use App\Exceptions\ApiException;
use App\Mail\StaffWelcomeMail;
use App\Models\ActivityLog;
use App\Models\Doctor;
use App\Models\Farm;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class AdminUserService
{
    /** @return array{user: User, temporary_password: string} */
    public function createUser(User $admin, array $data): array
    {
        $plainPassword = ! empty($data['password'])
            ? (string) $data['password']
            : 'Farm#'.Str::upper(Str::random(3)).random_int(100, 999);

        $mustChange = in_array($data['role'], ['staff', 'doctor'], true);

        try {
            $user = DB::transaction(function () use ($admin, $data, $plainPassword, $mustChange) {
                $user = User::create([
                    'name' => $data['name'],
                    'username' => strtolower($data['username']),
                    'email' => strtolower($data['email']),
                    'password' => $plainPassword,
                    'role' => $data['role'],
                    'is_active' => true,
                    'must_change_password' => $mustChange,
                    'farm_id' => $admin->farm_id,
                ]);
                $user->forceFill(['email_verified_at' => now()])->save();

                if (! empty($data['permissions']) && $user->role !== 'admin') {
                    foreach (array_unique($data['permissions']) as $perm) {
                        $user->permissions()->create(['permission' => $perm]);
                    }
                }

                if ($user->role === 'doctor') {
                    Doctor::firstOrCreate(
                        ['farm_id' => $admin->farm_id, 'user_id' => $user->id],
                        ['name' => $user->name, 'is_active' => true]
                    );
                }

                ActivityLog::record($admin, 'create', 'users', $user, null, [
                    'username' => $user->username,
                    'role' => $user->role,
                    'must_change_password' => $mustChange,
                ]);

                return $user;
            });
        } catch (\DomainException $e) {
            throw new ApiException('ADMIN_LIMIT_REACHED', $e->getMessage(), 422);
        }

        if ($mustChange) {
            $farmName = Farm::find($admin->farm_id)?->name ?? 'FarmOS';
            Mail::to($user->email)->send(new StaffWelcomeMail($user, $plainPassword, $farmName));
        }

        return [
            'user' => $user,
            'temporary_password' => $plainPassword,
        ];
    }

    public function syncPermissions(User $admin, User $target, array $permissions): array
    {
        if ($target->isAdmin()) {
            throw new ApiException('VALIDATION_ERROR', 'Admin accounts already have full permissions.', 422);
        }

        $before = $target->permissions()->pluck('permission')->all();

        DB::transaction(function () use ($target, $permissions) {
            $target->permissions()->delete();
            foreach (array_unique($permissions) as $perm) {
                $target->permissions()->create(['permission' => $perm]);
            }
        });

        $after = $target->effectivePermissions();
        ActivityLog::record($admin, 'update_permissions', 'users', $target, $before, $after);

        return $after;
    }

    public function updateStatus(User $admin, User $target, bool $isActive): User
    {
        if ($target->id === $admin->id) {
            throw new ApiException('VALIDATION_ERROR', 'You cannot deactivate your own Admin account.', 422);
        }

        $before = ['is_active' => $target->is_active];
        $target->update(['is_active' => $isActive]);

        if (! $isActive) {
            UserDeactivated::dispatch($target);
        }

        ActivityLog::record($admin, 'update_status', 'users', $target, $before, ['is_active' => $target->is_active]);

        return $target->fresh();
    }
}
