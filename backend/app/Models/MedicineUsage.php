<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MedicineUsage extends Model
{
    protected $fillable = [
        'farm_id', 'medicine_id', 'animal_id', 'doctor_id',
        'doctor_visit_id', 'health_record_id', 'usage_date',
        'quantity', 'unit', 'dosage', 'frequency', 'duration_days',
        'unit_cost', 'total_cost', 'withdrawal_days', 'withdrawal_ends_at',
        'withdrawal_notes', 'notes', 'idempotency_key',
        'created_by', 'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'usage_date' => 'date:Y-m-d',
            'withdrawal_ends_at' => 'date:Y-m-d',
            'quantity' => 'decimal:3',
            'unit_cost' => 'decimal:2',
            'total_cost' => 'decimal:2',
        ];
    }

    public function medicine(): BelongsTo
    {
        return $this->belongsTo(Medicine::class);
    }

    public function animal(): BelongsTo
    {
        return $this->belongsTo(Animal::class);
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(Doctor::class);
    }
}
