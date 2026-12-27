<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use HasFactory, Notifiable;

    public const ROLES = ['admin', 'staff', 'doctor', 'milkman'];
    public const MAX_ADMINS = 2;

    /**
     * Baseline V1 Doctor permissions (README §5.3 & permission-matrix.md).
     * Doctors get medical/breeding read+write and animal/milk/medicine-inventory read,
     * with no unrestricted access to sales, feed, or general farm administration.
     */
    public const DOCTOR_PERMISSIONS = [
        'animals.read',
        'milk.read',
        'inventory.read',
        'vet.read',
        'vet.write',
        'medicines.read',
        'medicines.write',
        'vaccinations.read',
        'vaccinations.write',
        'breeding.read',
        'breeding.write',
    ];

    protected $fillable = ['name', 'username', 'email', 'password', 'role', 'is_active', 'must_change_password', 'farm_id'];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'must_change_password' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        // README 5.1: at most two Admin accounts may exist per farm.
        static::saving(function (User $user) {
            if ($user->role === 'admin') {
                $others = static::where('role', 'admin')
                    ->where('farm_id', $user->farm_id)
                    ->when($user->exists, fn ($q) => $q->where('id', '!=', $user->id))
                    ->count();
                if ($others >= self::MAX_ADMINS) {
                    throw new \DomainException('Maximum number of Admin accounts reached for this farm.');
                }
            }
        });
    }

    public function permissions(): HasMany
    {
        return $this->hasMany(UserPermission::class);
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function isDoctor(): bool
    {
        return $this->role === 'doctor';
    }

    /** Effective permissions returned to mobile client and checked on server. */
    public function effectivePermissions(): array
    {
        if ($this->isAdmin()) {
            return ['*'];
        }
        $explicit = $this->permissions()->pluck('permission')->all();
        if ($this->isDoctor()) {
            return array_values(array_unique(array_merge(self::DOCTOR_PERMISSIONS, $explicit)));
        }
        return $explicit;
    }

    /** Admin has every permission; Doctor has baseline medical permissions + explicit grants; Staff needs explicit grant. */
    public function hasPermission(string $permission): bool
    {
        if ($this->isAdmin()) {
            return true;
        }
        if ($this->isDoctor() && in_array($permission, self::DOCTOR_PERMISSIONS, true)) {
            return true;
        }
        return $this->permissions()->where('permission', $permission)->exists();
    }
}
