<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FeedPurchase extends Model
{
    protected $fillable = [
        'farm_id', 'feed_type_id', 'supplier_name', 'purchase_date',
        'quantity', 'unit', 'unit_cost', 'total_cost', 'notes', 'idempotency_key', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'purchase_date' => 'date:Y-m-d',
            'quantity' => 'decimal:3',
            'unit_cost' => 'decimal:2',
            'total_cost' => 'decimal:2',
        ];
    }

    public function feedType(): BelongsTo
    {
        return $this->belongsTo(FeedType::class);
    }
}
