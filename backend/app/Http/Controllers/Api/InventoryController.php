<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\InventoryItem;
use App\Models\StockMovement;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InventoryController extends Controller
{
    public function __construct(private StockService $stock) {}

    public function index(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = InventoryItem::where('farm_id', $farmId);

        if ($search = trim((string) $request->query('search', ''))) {
            $q->where('name', 'like', "%{$search}%");
        }
        if ($category = $request->query('category')) {
            $q->where('category', $category);
        }
        if ($request->boolean('low_stock')) {
            $q->whereNotNull('low_stock_threshold')
                ->whereColumn('current_stock', '<=', 'low_stock_threshold');
        }

        return $this->paginated($q->orderBy('name')->paginate($this->perPage($request)));
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'category' => ['required', Rule::in(InventoryItem::CATEGORIES)],
            'unit' => 'required|string|max:16',
            'low_stock_threshold' => 'nullable|numeric|gte:0',
            'notes' => 'nullable|string|max:1000',
        ]);

        $exists = InventoryItem::where('farm_id', $user->farm_id)
            ->where('name', $data['name'])
            ->where('category', $data['category'])
            ->exists();
        if ($exists) {
            throw new ApiException('DUPLICATE_ITEM', 'An inventory item with this name and category already exists.', 409);
        }

        $item = InventoryItem::create($data + [
            'farm_id' => $user->farm_id,
            'current_stock' => 0,
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'inventory_items', $item, null, $item->toArray());

        return $this->ok($item, 'Inventory item created.', 201);
    }

    public function movementsIndex(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = StockMovement::where('farm_id', $farmId)->with('item:id,name,category,unit');

        if ($itemId = $request->query('inventory_item_id')) {
            $q->where('inventory_item_id', (int) $itemId);
        }
        if ($type = $request->query('movement_type')) {
            $q->where('movement_type', $type);
        }
        if ($from = $request->query('from')) {
            $q->whereDate('occurred_at', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $q->whereDate('occurred_at', '<=', $to);
        }

        return $this->paginated($q->orderByDesc('occurred_at')->orderByDesc('id')->paginate($this->perPage($request)));
    }

    public function movementsStore(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'inventory_item_id' => 'required|integer',
            'movement_type' => ['required', Rule::in(StockMovement::TYPES)],
            'quantity' => 'required|numeric|not_in:0',
            'unit_cost' => 'nullable|numeric|gte:0',
            'total_cost' => 'nullable|numeric|gte:0',
            'reason' => 'nullable|string|max:255',
            'allow_negative' => 'sometimes|boolean',
        ]);

        $item = InventoryItem::where('farm_id', $user->farm_id)->find($data['inventory_item_id']);
        if (! $item) {
            throw new ApiException('NOT_FOUND', 'Inventory item not found.', 404);
        }

        $movement = $this->stock->record(
            user: $user,
            item: $item,
            movementType: $data['movement_type'],
            quantity: (float) $data['quantity'],
            reason: $data['reason'] ?? null,
            unitCost: isset($data['unit_cost']) ? (float) $data['unit_cost'] : null,
            totalCost: isset($data['total_cost']) ? (float) $data['total_cost'] : null,
            idempotencyKey: $request->header('Idempotency-Key'),
            allowNegative: (bool) ($data['allow_negative'] ?? false),
        );

        return $this->ok($movement->load('item:id,name,category,unit,current_stock'), 'Stock movement recorded.', 201);
    }
}
