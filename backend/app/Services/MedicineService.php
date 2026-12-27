<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\ActivityLog;
use App\Models\Animal;
use App\Models\AnimalHealthRecord;
use App\Models\Doctor;
use App\Models\DoctorVisit;
use App\Models\InventoryItem;
use App\Models\Medicine;
use App\Models\MedicineUsage;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class MedicineService
{
    public function __construct(private StockService $stock, private FinanceService $finance) {}

    public function createMedicine(User $user, array $data): Medicine
    {
        $unit = $data['unit'] ?? 'ml';
        $initQty = isset($data['initial_quantity']) ? (float) $data['initial_quantity'] : 0.0;
        $unitCost = isset($data['default_unit_cost']) ? (float) $data['default_unit_cost'] : null;

        return DB::transaction(function () use ($user, $data, $unit, $initQty, $unitCost) {
            $item = InventoryItem::create([
                'farm_id' => $user->farm_id,
                'name' => $data['name'],
                'category' => 'medicine',
                'unit' => $unit,
                'current_stock' => 0,
                'low_stock_threshold' => $data['low_stock_threshold'] ?? null,
                'notes' => $data['notes'] ?? null,
                'created_by' => $user->id,
            ]);

            $med = Medicine::create([
                'farm_id' => $user->farm_id,
                'inventory_item_id' => $item->id,
                'name' => $data['name'],
                'category' => $data['category'],
                'unit' => $unit,
                'default_unit_cost' => $unitCost,
                'notes' => $data['notes'] ?? null,
                'is_active' => true,
                'created_by' => $user->id,
            ]);

            if ($initQty > 0) {
                $totalCost = $unitCost !== null ? round($initQty * $unitCost, 2) : null;
                $this->stock->record(
                    user: $user,
                    item: $item,
                    movementType: 'in',
                    quantity: $initQty,
                    reason: "Initial stock for medicine {$med->name}",
                    unitCost: $unitCost,
                    totalCost: $totalCost,
                    sourceType: 'medicine_init',
                    sourceId: $med->id,
                );
            }

            ActivityLog::record($user, 'create', 'medicines', $med, null, $med->toArray());
            return $med->load('inventoryItem:id,current_stock,low_stock_threshold,unit');
        });
    }

    public function updateMedicine(User $user, Medicine $medicine, array $data): Medicine
    {
        $before = $medicine->toArray();
        DB::transaction(function () use ($medicine, $data) {
            $medicine->update(collect($data)->except('low_stock_threshold')->all());
            if (array_key_exists('low_stock_threshold', $data) || array_key_exists('name', $data)) {
                $invUpdates = [];
                if (array_key_exists('low_stock_threshold', $data)) {
                    $invUpdates['low_stock_threshold'] = $data['low_stock_threshold'];
                }
                if (array_key_exists('name', $data)) {
                    $invUpdates['name'] = $data['name'];
                }
                $medicine->inventoryItem()->update($invUpdates);
            }
        });

        ActivityLog::record($user, 'update', 'medicines', $medicine, $before, $medicine->fresh()->toArray());
        return $medicine->fresh()->load('inventoryItem:id,current_stock,low_stock_threshold,unit');
    }

    /** @return array{usage: MedicineUsage, existing: bool} */
    public function recordUsage(User $user, array $data): array
    {
        if (! empty($data['idempotency_key'])) {
            $existing = MedicineUsage::where('farm_id', $user->farm_id)
                ->where('idempotency_key', $data['idempotency_key'])
                ->first();
            if ($existing) {
                return [
                    'usage' => $existing->load(['medicine:id,name,category,unit', 'animal:id,tag_number,name,breed', 'doctor:id,name,specialty']),
                    'existing' => true,
                ];
            }
        }

        $medicine = Medicine::where('farm_id', $user->farm_id)->with('inventoryItem')->find($data['medicine_id']);
        if (! $medicine) {
            throw new ApiException('NOT_FOUND', 'Medicine not found in this farm.', 404);
        }
        $animal = Animal::where('farm_id', $user->farm_id)->find($data['animal_id']);
        if (! $animal) {
            throw new ApiException('NOT_FOUND', 'Animal not found in this farm.', 404);
        }
        if (! empty($data['doctor_id']) && ! Doctor::where('farm_id', $user->farm_id)->where('id', $data['doctor_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Doctor not found in this farm.', 404);
        }
        if (! empty($data['doctor_visit_id']) && ! DoctorVisit::where('farm_id', $user->farm_id)->where('id', $data['doctor_visit_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Doctor visit not found in this farm.', 404);
        }
        if (! empty($data['health_record_id']) && ! AnimalHealthRecord::where('farm_id', $user->farm_id)->where('id', $data['health_record_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Health record not found in this farm.', 404);
        }

        $withdrawalDays = isset($data['withdrawal_days']) && (int) $data['withdrawal_days'] > 0
            ? (int) $data['withdrawal_days']
            : null;
        $withdrawalEndsAt = $withdrawalDays !== null
            ? Carbon::parse($data['usage_date'])->addDays($withdrawalDays)->toDateString()
            : null;

        $unitCost = array_key_exists('unit_cost', $data) && $data['unit_cost'] !== null
            ? (float) $data['unit_cost']
            : ($medicine->default_unit_cost !== null ? (float) $medicine->default_unit_cost : null);
        $totalCost = $unitCost !== null ? round((float) $data['quantity'] * $unitCost, 2) : null;

        $usage = DB::transaction(function () use ($user, $medicine, $animal, $data, $unitCost, $totalCost, $withdrawalDays, $withdrawalEndsAt) {
            $u = MedicineUsage::create([
                'farm_id' => $user->farm_id,
                'medicine_id' => $medicine->id,
                'animal_id' => $animal->id,
                'doctor_id' => $data['doctor_id'] ?? null,
                'doctor_visit_id' => $data['doctor_visit_id'] ?? null,
                'health_record_id' => $data['health_record_id'] ?? null,
                'usage_date' => $data['usage_date'],
                'quantity' => $data['quantity'],
                'unit' => $medicine->unit,
                'dosage' => $data['dosage'] ?? null,
                'frequency' => $data['frequency'] ?? null,
                'duration_days' => $data['duration_days'] ?? null,
                'unit_cost' => $unitCost,
                'total_cost' => $totalCost,
                'withdrawal_days' => $withdrawalDays,
                'withdrawal_ends_at' => $withdrawalEndsAt,
                'withdrawal_notes' => $data['withdrawal_notes'] ?? null,
                'notes' => $data['notes'] ?? null,
                'idempotency_key' => $data['idempotency_key'] ?? null,
                'created_by' => $user->id,
            ]);

            $this->stock->record(
                user: $user,
                item: $medicine->inventoryItem,
                movementType: 'out',
                quantity: (float) $data['quantity'],
                reason: "Medicine {$medicine->name} used for {$animal->tag_number}",
                unitCost: $unitCost,
                totalCost: $totalCost,
                sourceType: 'medicine_usage',
                sourceId: $u->id,
                idempotencyKey: ! empty($data['idempotency_key']) ? 'med_usage:'.$data['idempotency_key'] : null,
            );

            ActivityLog::record($user, 'create', 'medicine_usages', $u, null, $u->toArray());

            if ($totalCost !== null && $totalCost > 0) {
                $this->finance->upsertFromSource(
                    user: $user,
                    type: 'expense',
                    category: 'medicines',
                    transactionDate: $data['usage_date'],
                    amount: $totalCost,
                    sourceType: 'medicine_usage',
                    sourceId: $u->id,
                    description: "Medicine {$medicine->name} for #{$animal->tag_number}",
                    animalId: $animal->id,
                );
            }

            return $u;
        });

        return [
            'usage' => $usage->load(['medicine:id,name,category,unit', 'animal:id,tag_number,name,breed', 'doctor:id,name,specialty']),
            'existing' => false,
        ];
    }
}
