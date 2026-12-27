<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Animal;
use App\Models\MedicineUsage;
use App\Models\MilkProduction;
use App\Services\EditRequestService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class MilkProductionController extends Controller
{
    public function __construct(private EditRequestService $editRequests) {}
    public function index(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = MilkProduction::where('farm_id', $farmId)->with('animal:id,tag_number,name,breed');

        if ($animalId = $request->query('animal_id')) {
            $q->where('animal_id', (int) $animalId);
        }
        if ($period = $request->query('period')) {
            $q->where('period', $period);
        }
        if ($from = $request->query('from')) {
            $q->whereDate('production_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $q->whereDate('production_date', '<=', $to);
        }

        $totalQuantity = round((float) (clone $q)->sum('quantity'), 3);
        $paginator = $q->orderByDesc('production_date')->orderByDesc('id')->paginate($this->perPage($request));

        $activeWithdrawals = MedicineUsage::where('farm_id', $farmId)
            ->whereNotNull('withdrawal_ends_at')
            ->whereDate('withdrawal_ends_at', '>=', now()->toDateString())
            ->with(['animal:id,tag_number,name', 'medicine:id,name'])
            ->orderBy('withdrawal_ends_at')
            ->get(['id', 'animal_id', 'medicine_id', 'usage_date', 'withdrawal_days', 'withdrawal_ends_at', 'withdrawal_notes']);

        return $this->paginated($paginator, [
            'summary' => [
                'total_quantity' => $totalQuantity,
                'active_withdrawals' => $activeWithdrawals,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'animal_id' => 'required|integer',
            'production_date' => 'required|date',
            'period' => ['required', Rule::in(MilkProduction::PERIODS)],
            'quantity' => 'required|numeric|gt:0|max:500',
            'unit' => 'nullable|string|max:16',
            'notes' => 'nullable|string|max:1000',
        ]);

        $animal = Animal::where('farm_id', $user->farm_id)->find($data['animal_id']);
        if (! $animal) {
            throw new ApiException('NOT_FOUND', 'Animal not found in this farm.', 404);
        }

        $record = MilkProduction::create($data + [
            'farm_id' => $user->farm_id,
            'unit' => $data['unit'] ?? 'L',
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'milk_productions', $record, null, $record->toArray());

        $activeWithdrawal = $animal->activeWithdrawals($data['production_date'])
            ->with('medicine:id,name')
            ->first();

        $payload = $record->load('animal:id,tag_number,name,breed')->toArray();
        $payload['withdrawal_warning'] = $activeWithdrawal ? [
            'medicine' => $activeWithdrawal->medicine?->name,
            'withdrawal_ends_at' => $activeWithdrawal->withdrawal_ends_at?->toDateString(),
            'withdrawal_notes' => $activeWithdrawal->withdrawal_notes,
            'message' => "Milk withdrawal active until {$activeWithdrawal->withdrawal_ends_at?->toDateString()} ({$activeWithdrawal->medicine?->name}). Do not sell or mix this milk.",
        ] : null;

        return $this->ok($payload, 'Milk production recorded.', 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $record = MilkProduction::where('farm_id', $user->farm_id)->find($id);
        if (! $record) {
            throw new ApiException('NOT_FOUND', 'Milk production record not found.', 404);
        }

        $data = $request->validate([
            'production_date' => 'sometimes|date',
            'period' => ['sometimes', Rule::in(MilkProduction::PERIODS)],
            'quantity' => 'sometimes|numeric|gt:0|max:500',
            'unit' => 'sometimes|string|max:16',
            'notes' => 'nullable|string|max:1000',
            'edit_reason' => 'nullable|string|max:500',
        ]);

        $editReason = $data['edit_reason'] ?? null;
        $this->editRequests->consumeApprovalForNonAdmin($user, 'milk_productions', $record->id, $editReason);

        $before = $record->toArray();
        $updates = collect($data)->except('edit_reason')->all();
        if ($editReason) {
            $baseNote = array_key_exists('notes', $updates) ? (string) ($updates['notes'] ?? '') : (string) ($record->notes ?? '');
            $updates['notes'] = trim(($baseNote !== '' ? "{$baseNote} | " : '')."Edit reason: {$editReason}");
        }
        $record->update($updates + ['updated_by' => $user->id]);
        ActivityLog::record($user, 'update', 'milk_productions', $record, $before, $record->fresh()->toArray() + ($editReason ? ['edit_reason' => $editReason] : []));

        return $this->ok($record->fresh()->load('animal:id,tag_number,name,breed'), 'Milk production updated.');
    }
}
