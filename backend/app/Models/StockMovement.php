<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockMovement extends Model
{
    public const TYPES = ['in', 'out', 'adjustment', 'disposal'];

    protected $fillable = [
        'farm_id', 'inventory_item_id', 'movement_type', 'quantity_delta', 'unit',
        'unit_cost', 'total_cost', 'reason', 'source_type', 'source_id',
        'idempotency_key', 'occurred_at', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'quantity_delta' => 'decimal:3',
            'unit_cost' => 'decimal:2',
            'total_cost' => 'decimal:2',
            'occurred_at' => 'datetime',
        ];
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class, 'inventory_item_id');
    }
}
