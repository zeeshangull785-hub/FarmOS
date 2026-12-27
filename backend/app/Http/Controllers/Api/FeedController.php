<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Animal;
use App\Models\FeedConsumption;
use App\Models\FeedPurchase;
use App\Models\FeedType;
use App\Models\InventoryItem;
use App\Services\FinanceService;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class FeedController extends Controller
{
    public function __construct(private StockService $stock, private FinanceService $finance) {}

    public function typesIndex(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = FeedType::where('farm_id', $farmId)->with('inventoryItem:id,current_stock,low_stock_threshold,unit');

        if (! $request->boolean('include_inactive')) {
            $q->where('is_active', true);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $q->where('name', 'like', "%{$search}%");
        }
        if ($category = $request->query('category')) {
            $q->where('category', $category);
        }

        return $this->paginated($q->orderBy('name')->paginate($this->perPage($request)));
    }

    public function typesStore(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => [
                'required', 'string', 'max:120',
                Rule::unique('feed_types', 'name')->where('farm_id', $user->farm_id),
            ],
            'category' => ['required', Rule::in(FeedType::CATEGORIES)],
            'unit' => 'required|string|max:16',
            'low_stock_threshold' => 'required|numeric|gte:0',
            'initial_quantity' => 'required|numeric|gte:0',
            'initial_unit_cost' => 'required|numeric|gte:0',
            'supplier_name' => 'nullable|string|max:120',
        ]);

        $unit = $data['unit'] ?? 'kg';
        $initQty = isset($data['initial_quantity']) ? (float) $data['initial_quantity'] : 0.0;
        $initUnitCost = isset($data['initial_unit_cost']) ? (float) $data['initial_unit_cost'] : 0.0;

        $feedType = DB::transaction(function () use ($user, $data, $unit, $initQty, $initUnitCost) {
            $item = InventoryItem::create([
                'farm_id' => $user->farm_id,
                'name' => $data['name'],
                'category' => 'feed',
                'unit' => $unit,
                'current_stock' => 0,
                'low_stock_threshold' => $data['low_stock_threshold'] ?? null,
                'created_by' => $user->id,
            ]);

            $ft = FeedType::create([
                'farm_id' => $user->farm_id,
                'inventory_item_id' => $item->id,
                'name' => $data['name'],
                'category' => $data['category'],
                'unit' => $unit,
                'created_by' => $user->id,
            ]);

            if ($initQty > 0) {
                $totalCost = round($initQty * $initUnitCost, 2);
                $purchase = FeedPurchase::create([
                    'farm_id' => $user->farm_id,
                    'feed_type_id' => $ft->id,
                    'supplier_name' => $data['supplier_name'] ?? null,
                    'purchase_date' => now()->toDateString(),
                    'quantity' => $initQty,
                    'unit' => $unit,
                    'unit_cost' => $initUnitCost,
                    'total_cost' => $totalCost,
                    'notes' => 'Opening stock on feed type creation',
                    'created_by' => $user->id,
                ]);

                $this->stock->record(
                    user: $user,
                    item: $item,
                    movementType: 'in',
                    quantity: $initQty,
                    reason: 'Initial feed stock',
                    unitCost: $initUnitCost,
                    totalCost: $totalCost,
                    sourceType: 'feed_purchase',
                    sourceId: $purchase->id,
                );
            }

            return $ft;
        });

        ActivityLog::record($user, 'create', 'feed_types', $feedType, null, $feedType->toArray());

        return $this->ok($feedType->load('inventoryItem:id,current_stock,low_stock_threshold,unit'), 'Feed type created.', 201);
    }

    public function typesUpdate(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $feedType = FeedType::where('farm_id', $user->farm_id)->with('inventoryItem')->find($id);
        if (! $feedType) {
            throw new ApiException('NOT_FOUND', 'Feed type not found.', 404);
        }

        $data = $request->validate([
            'name' => [
                'sometimes', 'required', 'string', 'max:120',
                Rule::unique('feed_types', 'name')->where('farm_id', $user->farm_id)->ignore($feedType->id),
            ],
            'category' => ['sometimes', 'required', Rule::in(FeedType::CATEGORIES)],
            'unit' => 'sometimes|required|string|max:16',
            'low_stock_threshold' => 'sometimes|required|numeric|gte:0',
            'is_active' => 'sometimes|boolean',
        ]);

        $before = $feedType->toArray();
        DB::transaction(function () use ($feedType, $data) {
            $feedType->update(array_intersect_key($data, array_flip(['name', 'category', 'unit', 'is_active'])));
            if ($feedType->inventoryItem) {
                $invUpdate = [];
                if (isset($data['name'])) {
                    $invUpdate['name'] = $data['name'];
                }
                if (isset($data['unit'])) {
                    $invUpdate['unit'] = $data['unit'];
                }
                if (array_key_exists('low_stock_threshold', $data)) {
                    $invUpdate['low_stock_threshold'] = $data['low_stock_threshold'];
                }
                if (isset($data['is_active'])) {
                    $invUpdate['is_active'] = $data['is_active'];
                }
                if ($invUpdate !== []) {
                    $feedType->inventoryItem->update($invUpdate);
                }
            }
        });

        ActivityLog::record($user, 'update', 'feed_types', $feedType, $before, $feedType->fresh()->toArray());

        return $this->ok($feedType->fresh()->load('inventoryItem:id,current_stock,low_stock_threshold,unit'), 'Feed type updated.');
    }

    public function purchasesIndex(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = FeedPurchase::where('farm_id', $farmId)->with('feedType:id,name,category,unit');

        if ($feedTypeId = $request->query('feed_type_id')) {
            $q->where('feed_type_id', (int) $feedTypeId);
        }
        if ($from = $request->query('from')) {
            $q->whereDate('purchase_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $q->whereDate('purchase_date', '<=', $to);
        }

        $totalCost = round((float) (clone $q)->sum('total_cost'), 2);
        return $this->paginated(
            $q->orderByDesc('purchase_date')->orderByDesc('id')->paginate($this->perPage($request)),
            ['summary' => ['total_cost' => $totalCost]]
        );
    }

    public function purchasesStore(Request $request): JsonResponse
    {
        $user = $request->user();
        $idem = $request->header('Idempotency-Key');

        if ($idem) {
            $existing = FeedPurchase::where('farm_id', $user->farm_id)->where('idempotency_key', $idem)->first();
            if ($existing) {
                return $this->ok($existing->load('feedType.inventoryItem'), 'Feed purchase already recorded.');
            }
        }

        $data = $request->validate([
            'feed_type_id' => 'required|integer',
            'supplier_name' => 'nullable|string|max:120',
            'purchase_date' => 'required|date',
            'quantity' => 'required|numeric|gt:0',
            'unit_cost' => 'required|numeric|gte:0',
            'notes' => 'nullable|string|max:1000',
        ]);

        $feedType = FeedType::where('farm_id', $user->farm_id)->with('inventoryItem')->find($data['feed_type_id']);
        if (! $feedType) {
            throw new ApiException('NOT_FOUND', 'Feed type not found.', 404);
        }

        $totalCost = round((float) $data['quantity'] * (float) $data['unit_cost'], 2);

        $purchase = DB::transaction(function () use ($user, $feedType, $data, $totalCost, $idem) {
            $p = FeedPurchase::create([
                'farm_id' => $user->farm_id,
                'feed_type_id' => $feedType->id,
                'supplier_name' => $data['supplier_name'] ?? null,
                'purchase_date' => $data['purchase_date'],
                'quantity' => $data['quantity'],
                'unit' => $feedType->unit,
                'unit_cost' => $data['unit_cost'],
                'total_cost' => $totalCost,
                'notes' => $data['notes'] ?? null,
                'idempotency_key' => $idem ?: null,
                'created_by' => $user->id,
            ]);

            $this->stock->record(
                user: $user,
                item: $feedType->inventoryItem,
                movementType: 'in',
                quantity: (float) $data['quantity'],
                reason: 'Feed purchase',
                unitCost: (float) $data['unit_cost'],
                totalCost: $totalCost,
                sourceType: 'feed_purchase',
                sourceId: $p->id,
            );

            ActivityLog::record($user, 'create', 'feed_purchases', $p, null, $p->toArray());

            $this->finance->upsertFromSource(
                user: $user,
                type: 'expense',
                category: 'feed',
                transactionDate: $data['purchase_date'],
                amount: $totalCost,
                sourceType: 'feed_purchase',
                sourceId: $p->id,
                description: "Feed purchase: {$feedType->name} ({$data['quantity']} {$feedType->unit})",
            );

            return $p;
        });

        return $this->ok($purchase->load('feedType.inventoryItem'), 'Feed purchase recorded.', 201);
    }

    public function consumptionsIndex(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = FeedConsumption::where('farm_id', $farmId)
            ->with(['feedType:id,name,category,unit', 'animal:id,tag_number,name']);

        if ($feedTypeId = $request->query('feed_type_id')) {
            $q->where('feed_type_id', (int) $feedTypeId);
        }
        if ($animalId = $request->query('animal_id')) {
            $q->where('animal_id', (int) $animalId);
        }
        if ($from = $request->query('from')) {
            $q->whereDate('consumption_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $q->whereDate('consumption_date', '<=', $to);
        }

        $totalQty = round((float) (clone $q)->sum('quantity'), 3);
        return $this->paginated(
            $q->orderByDesc('consumption_date')->orderByDesc('id')->paginate($this->perPage($request)),
            ['summary' => ['total_quantity' => $totalQty]]
        );
    }

    public function consumptionsStore(Request $request): JsonResponse
    {
        $user = $request->user();
        $idem = $request->header('Idempotency-Key');

        if ($idem) {
            $existing = FeedConsumption::where('farm_id', $user->farm_id)->where('idempotency_key', $idem)->first();
            if ($existing) {
                return $this->ok($existing->load(['feedType.inventoryItem', 'animal:id,tag_number,name']), 'Feed consumption already recorded.');
            }
        }

        $data = $request->validate([
            'feed_type_id' => 'required|integer',
            'animal_id' => 'nullable|integer',
            'consumption_date' => 'required|date',
            'quantity' => 'required|numeric|gt:0',
            'group_label' => 'nullable|string|max:80',
            'notes' => 'nullable|string|max:1000',
        ]);

        $feedType = FeedType::where('farm_id', $user->farm_id)->with('inventoryItem')->find($data['feed_type_id']);
        if (! $feedType) {
            throw new ApiException('NOT_FOUND', 'Feed type not found.', 404);
        }
        if (! empty($data['animal_id']) && ! Animal::where('farm_id', $user->farm_id)->where('id', $data['animal_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Animal not found in this farm.', 404);
        }

        $consumption = DB::transaction(function () use ($user, $feedType, $data, $idem) {
            $c = FeedConsumption::create([
                'farm_id' => $user->farm_id,
                'feed_type_id' => $feedType->id,
                'animal_id' => $data['animal_id'] ?? null,
                'consumption_date' => $data['consumption_date'],
                'quantity' => $data['quantity'],
                'unit' => $feedType->unit,
                'group_label' => $data['group_label'] ?? null,
                'notes' => $data['notes'] ?? null,
                'idempotency_key' => $idem ?: null,
                'created_by' => $user->id,
            ]);

            $this->stock->record(
                user: $user,
                item: $feedType->inventoryItem,
                movementType: 'out',
                quantity: (float) $data['quantity'],
                reason: 'Feed consumption',
                sourceType: 'feed_consumption',
                sourceId: $c->id,
            );

            ActivityLog::record($user, 'create', 'feed_consumptions', $c, null, $c->toArray());
            return $c;
        });

        return $this->ok($consumption->load(['feedType.inventoryItem', 'animal:id,tag_number,name']), 'Feed consumption recorded.', 201);
    }
}
