<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Reminder extends Model
{
    public const CATEGORIES = [
        'vaccination', 'doctor_follow_up', 'treatment_follow_up',
        'pregnancy_check', 'calving', 'low_stock', 'withdrawal', 'custom',
    ];
    public const STATUSES = ['pending', 'completed', 'dismissed'];

    protected $fillable = [
        'farm_id', 'category', 'title', 'message', 'due_date',
        'status', 'animal_id', 'source_type', 'source_id', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'due_date' => 'date:Y-m-d',
        ];
    }

    public function animal(): BelongsTo
    {
        return $this->belongsTo(Animal::class);
    }
}
