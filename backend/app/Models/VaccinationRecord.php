<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VaccinationRecord extends Model
{
    public const STATUSES = ['scheduled', 'completed', 'missed'];

    protected $fillable = [
        'farm_id', 'animal_id', 'doctor_id', 'medicine_id',
        'vaccine_name', 'vaccination_date', 'dose', 'administered_by',
        'cost', 'next_due_date', 'status', 'notes',
        'created_by', 'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'vaccination_date' => 'date:Y-m-d',
            'next_due_date' => 'date:Y-m-d',
            'cost' => 'decimal:2',
        ];
    }

    public function animal(): BelongsTo
    {
        return $this->belongsTo(Animal::class);
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(Doctor::class);
    }

    public function medicine(): BelongsTo
    {
        return $this->belongsTo(Medicine::class);
    }
}
