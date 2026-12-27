<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\ActivityLog;
use App\Models\InventoryItem;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class StockService
{
    /**
     * Record a traceable stock movement atomically.
     * - Idempotent by (farm_id, idempotency_key) and (farm_id, source_type, source_id).
     * - Blocks negative stock unless explicitly allowed on an Admin adjustment.
     */
    public function record(
        User $user,
        InventoryItem $item,
        string $movementType,
        float $quantity,
        ?string $reason = null,
        ?float $unitCost = null,
        ?float $totalCost = null,
        ?string $sourceType = null,
        ?int $sourceId = null,
        ?string $idempotencyKey = null,
        bool $allowNegative = false,
    ): StockMovement {
        if ($item->farm_id !== $user->farm_id) {
            throw new ApiException('NOT_FOUND', 'Inventory item not found.', 404);
        }

        return DB::transaction(function () use (
            $user, $item, $movementType, $quantity, $reason,
            $unitCost, $totalCost, $sourceType, $sourceId, $idempotencyKey, $allowNegative
        ) {
            if ($idempotencyKey !== null && $idempotencyKey !== '') {
                $existing = StockMovement::where('farm_id', $user->farm_id)
                    ->where('idempotency_key', $idempotencyKey)
                    ->first();
                if ($existing) {
                    return $existing;
                }
            }

            if ($sourceType !== null && $sourceId !== null) {
                $existing = StockMovement::where('farm_id', $user->farm_id)
                    ->where('source_type', $sourceType)
                    ->where('source_id', $sourceId)
                    ->first();
                if ($existing) {
                    return $existing;
                }
            }

            $locked = InventoryItem::where('id', $item->id)->lockForUpdate()->firstOrFail();

            $delta = match ($movementType) {
                'in' => abs($quantity),
                'out', 'disposal' => -abs($quantity),
                'adjustment' => $quantity,
                default => throw new ApiException('INVALID_MOVEMENT', 'Unsupported stock movement type.', 422),
            };

            $newStock = round((float) $locked->current_stock + $delta, 3);
            if ($newStock < 0 && ! ($allowNegative && $movementType === 'adjustment' && $user->isAdmin())) {
                throw new ApiException(
                    'INSUFFICIENT_STOCK',
                    "Insufficient stock for {$locked->name}. Available: {$locked->current_stock} {$locked->unit}.",
                    422
                );
            }

            $movement = StockMovement::create([
                'farm_id' => $user->farm_id,
                'inventory_item_id' => $locked->id,
                'movement_type' => $movementType,
                'quantity_delta' => $delta,
                'unit' => $locked->unit,
                'unit_cost' => $unitCost,
                'total_cost' => $totalCost,
                'reason' => $reason,
                'source_type' => $sourceType,
                'source_id' => $sourceId,
                'idempotency_key' => $idempotencyKey ?: null,
                'occurred_at' => now(),
                'created_by' => $user->id,
            ]);

            $locked->update(['current_stock' => $newStock]);

            ActivityLog::record($user, 'stock_movement', 'inventory', $movement, null, [
                'inventory_item_id' => $locked->id,
                'movement_type' => $movementType,
                'quantity_delta' => $delta,
                'new_stock' => $newStock,
            ]);

            return $movement;
        });
    }
}
