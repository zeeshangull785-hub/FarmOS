<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MilkProduction extends Model
{
    public const PERIODS = ['morning', 'evening', 'other'];

    protected $fillable = [
        'farm_id', 'animal_id', 'production_date', 'period',
        'quantity', 'unit', 'notes', 'created_by', 'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'production_date' => 'date:Y-m-d',
            'quantity' => 'decimal:3',
        ];
    }

    public function animal(): BelongsTo
    {
        return $this->belongsTo(Animal::class);
    }
}
