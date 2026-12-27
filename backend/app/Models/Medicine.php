<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Medicine extends Model
{
    public const CATEGORIES = [
        'antibiotic', 'anti_inflammatory', 'antiparasitic',
        'vitamin', 'vaccine', 'antiseptic', 'other',
    ];

    protected $fillable = [
        'farm_id', 'inventory_item_id', 'name', 'category',
        'unit', 'default_unit_cost', 'notes', 'is_active', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'default_unit_cost' => 'decimal:2',
            'is_active' => 'boolean',
        ];
    }

    public function inventoryItem(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class);
    }

    public function usages(): HasMany
    {
        return $this->hasMany(MedicineUsage::class);
    }
}
