<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Append-only audit record: updates and deletes are refused at model level. */
class ActivityLog extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['farm_id', 'user_id', 'action', 'module', 'subject_type', 'subject_id', 'before', 'after', 'request_id'];

    protected function casts(): array
    {
        return ['before' => 'array', 'after' => 'array'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new \LogicException('Audit logs are immutable.'));
        static::deleting(fn () => throw new \LogicException('Audit logs are immutable.'));
    }

    public static function record(?User $user, string $action, string $module, ?Model $subject = null, ?array $before = null, ?array $after = null): self
    {
        return static::create([
            'farm_id' => $user?->farm_id,
            'user_id' => $user?->id,
            'action' => $action,
            'module' => $module,
            'subject_type' => $subject ? $subject::class : null,
            'subject_id' => $subject?->getKey(),
            'before' => $before,
            'after' => $after,
            'request_id' => request()->attributes->get('request_id'),
        ]);
    }
}
