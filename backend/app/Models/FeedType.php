<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FeedType extends Model
{
    public const CATEGORIES = ['green_fodder', 'dry_fodder', 'bhoosa', 'wanda', 'silage', 'other'];

    protected $fillable = ['farm_id', 'inventory_item_id', 'name', 'category', 'unit', 'is_active', 'created_by'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function inventoryItem(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class);
    }
}
