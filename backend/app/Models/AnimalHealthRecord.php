<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AnimalHealthRecord extends Model
{
    public const STATUSES = ['active', 'recovering', 'recovered', 'chronic'];

    protected $fillable = [
        'farm_id', 'animal_id', 'doctor_id', 'doctor_visit_id',
        'recorded_date', 'condition_name', 'symptoms', 'diagnosis',
        'treatment_plan', 'treatment_date', 'follow_up_date',
        'status', 'notes', 'created_by', 'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'recorded_date' => 'date:Y-m-d',
            'treatment_date' => 'date:Y-m-d',
            'follow_up_date' => 'date:Y-m-d',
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

    public function doctorVisit(): BelongsTo
    {
        return $this->belongsTo(DoctorVisit::class);
    }
}
