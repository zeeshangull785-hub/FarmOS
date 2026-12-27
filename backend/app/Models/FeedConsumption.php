<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FeedConsumption extends Model
{
    protected $fillable = [
        'farm_id', 'feed_type_id', 'animal_id', 'consumption_date',
        'quantity', 'unit', 'group_label', 'notes', 'idempotency_key', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'consumption_date' => 'date:Y-m-d',
            'quantity' => 'decimal:3',
        ];
    }

    public function feedType(): BelongsTo
    {
        return $this->belongsTo(FeedType::class);
    }

    public function animal(): BelongsTo
    {
        return $this->belongsTo(Animal::class);
    }
}
