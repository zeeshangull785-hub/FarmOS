<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InventoryItem extends Model
{
    public const CATEGORIES = ['feed', 'medicine', 'supply', 'other'];

    protected $fillable = [
        'farm_id', 'name', 'category', 'unit',
        'current_stock', 'low_stock_threshold', 'notes', 'is_active', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'current_stock' => 'decimal:3',
            'low_stock_threshold' => 'decimal:3',
            'is_active' => 'boolean',
        ];
    }

    public function movements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }
}
