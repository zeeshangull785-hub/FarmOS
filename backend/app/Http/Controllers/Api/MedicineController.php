<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Medicine;
use App\Models\MedicineUsage;
use App\Services\MedicineService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class MedicineController extends Controller
{
    public function __construct(private MedicineService $medicines) {}

    public function index(Request $request): JsonResponse
    {
        $q = Medicine::where('farm_id', $request->user()->farm_id)
            ->with('inventoryItem:id,current_stock,low_stock_threshold,unit');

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

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('medicines', 'name')->where('farm_id', $user->farm_id)],
            'category' => ['required', Rule::in(Medicine::CATEGORIES)],
            'unit' => 'nullable|string|max:16',
            'default_unit_cost' => 'nullable|numeric|gte:0',
            'low_stock_threshold' => 'nullable|numeric|gte:0',
            'initial_quantity' => 'nullable|numeric|gte:0',
            'notes' => 'nullable|string|max:1500',
        ]);

        return $this->ok($this->medicines->createMedicine($user, $data), 'Medicine created.', 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $medicine = Medicine::where('farm_id', $user->farm_id)->find($id);
        if (! $medicine) {
            throw new ApiException('NOT_FOUND', 'Medicine not found.', 404);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120', Rule::unique('medicines', 'name')->where('farm_id', $user->farm_id)->ignore($medicine->id)],
            'category' => ['sometimes', Rule::in(Medicine::CATEGORIES)],
            'default_unit_cost' => 'nullable|numeric|gte:0',
            'low_stock_threshold' => 'nullable|numeric|gte:0',
            'notes' => 'nullable|string|max:1500',
            'is_active' => 'sometimes|boolean',
        ]);

        return $this->ok($this->medicines->updateMedicine($user, $medicine, $data), 'Medicine updated.');
    }

    public function usagesIndex(Request $request): JsonResponse
    {
        $q = MedicineUsage::where('farm_id', $request->user()->farm_id)
            ->with(['medicine:id,name,category,unit', 'animal:id,tag_number,name,breed', 'doctor:id,name,specialty']);

        if ($animalId = $request->query('animal_id')) {
            $q->where('animal_id', (int) $animalId);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $q->where(function ($sub) use ($search) {
                $sub->whereHas('animal', fn ($a) => $a->where('tag_number', 'like', "%{$search}%")->orWhere('name', 'like', "%{$search}%"))
                    ->orWhereHas('medicine', fn ($m) => $m->where('name', 'like', "%{$search}%"));
            });
        }
        if ($medicineId = $request->query('medicine_id')) {
            $q->where('medicine_id', (int) $medicineId);
        }
        if ($request->boolean('active_withdrawal')) {
            $q->whereNotNull('withdrawal_ends_at')->whereDate('withdrawal_ends_at', '>=', now()->toDateString());
        }
        if ($from = $request->query('from')) {
            $q->whereDate('usage_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $q->whereDate('usage_date', '<=', $to);
        }

        $totalCost = round((float) (clone $q)->sum('total_cost'), 2);
        return $this->paginated(
            $q->orderByDesc('usage_date')->orderByDesc('id')->paginate($this->perPage($request)),
            ['summary' => ['total_cost' => $totalCost]]
        );
    }

    public function usagesStore(Request $request): JsonResponse
    {
        $data = $request->validate([
            'medicine_id' => 'required|integer',
            'animal_id' => 'required|integer',
            'doctor_id' => 'nullable|integer',
            'doctor_visit_id' => 'nullable|integer',
            'health_record_id' => 'nullable|integer',
            'usage_date' => 'required|date',
            'quantity' => 'required|numeric|gt:0',
            'dosage' => 'nullable|string|max:120',
            'frequency' => 'nullable|string|max:120',
            'duration_days' => 'nullable|integer|min:1|max:365',
            'unit_cost' => 'nullable|numeric|gte:0',
            'withdrawal_days' => 'nullable|integer|min:0|max:365',
            'withdrawal_notes' => 'nullable|string|max:1000',
            'notes' => 'nullable|string|max:1500',
            'idempotency_key' => 'nullable|string|max:100',
        ]);

        $res = $this->medicines->recordUsage($request->user(), $data);
        return $this->ok(
            $res['usage'],
            $res['existing'] ? 'Medicine usage already recorded.' : 'Medicine usage recorded.',
            $res['existing'] ? 200 : 201
        );
    }

    public function activeWithdrawals(Request $request): JsonResponse
    {
        $warnings = MedicineUsage::where('farm_id', $request->user()->farm_id)
            ->whereNotNull('withdrawal_ends_at')
            ->whereDate('withdrawal_ends_at', '>=', now()->toDateString())
            ->with(['animal:id,tag_number,name,breed', 'medicine:id,name,category'])
            ->orderBy('withdrawal_ends_at')
            ->get();

        return $this->ok($warnings);
    }
}
