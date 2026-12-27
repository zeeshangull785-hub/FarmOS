<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BreedingRecord extends Model
{
    public const METHODS = ['natural', 'ai', 'embryo_transfer', 'other'];
    public const PREGNANCY_STATUSES = ['pending', 'pregnant', 'not_pregnant', 'aborted', 'calved'];
    public const CALVING_OUTCOMES = ['live_birth', 'twins', 'stillbirth', 'complication', 'other'];

    protected $fillable = [
        'farm_id', 'animal_id', 'breeding_date', 'method', 'sire_details',
        'pregnancy_check_date', 'pregnancy_status', 'expected_calving_date',
        'actual_calving_date', 'calving_outcome', 'offspring_animal_id',
        'notes', 'created_by', 'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'breeding_date' => 'date:Y-m-d',
            'pregnancy_check_date' => 'date:Y-m-d',
            'expected_calving_date' => 'date:Y-m-d',
            'actual_calving_date' => 'date:Y-m-d',
        ];
    }

    public function animal(): BelongsTo
    {
        return $this->belongsTo(Animal::class);
    }

    public function offspring(): BelongsTo
    {
        return $this->belongsTo(Animal::class, 'offspring_animal_id');
    }
}
