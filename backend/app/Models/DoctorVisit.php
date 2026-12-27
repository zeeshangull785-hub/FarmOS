<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DoctorVisit extends Model
{
    public const STATUSES = ['scheduled', 'completed', 'follow_up'];

    protected $fillable = [
        'farm_id', 'doctor_id', 'animal_id', 'visit_date', 'reason',
        'findings', 'diagnosis', 'instructions', 'service_fee',
        'follow_up_date', 'status', 'created_by', 'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'visit_date' => 'date:Y-m-d',
            'follow_up_date' => 'date:Y-m-d',
            'service_fee' => 'decimal:2',
        ];
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(Doctor::class);
    }

    public function animal(): BelongsTo
    {
        return $this->belongsTo(Animal::class);
    }
}
