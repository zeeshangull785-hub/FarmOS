<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Animal;
use App\Models\Doctor;
use App\Models\Medicine;
use App\Models\VaccinationRecord;
use App\Services\DoctorPanelService;
use App\Services\FinanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class VaccinationController extends Controller
{
    public function __construct(private FinanceService $finance, private DoctorPanelService $doctorPanel) {}
    public function index(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = VaccinationRecord::where('farm_id', $farmId)
            ->with(['animal:id,tag_number,name,breed', 'doctor:id,name,specialty']);

        if ($animalId = $request->query('animal_id')) {
            $q->where('animal_id', (int) $animalId);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $q->where(function ($sub) use ($search) {
                $sub->where('vaccine_name', 'like', "%{$search}%")
                    ->orWhereHas('animal', fn ($a) => $a->where('tag_number', 'like', "%{$search}%")->orWhere('name', 'like', "%{$search}%"));
            });
        }
        if ($status = $request->query('status')) {
            $q->where('status', $status);
        }
        if ($dueFilter = $request->query('due')) {
            $today = now()->toDateString();
            if ($dueFilter === 'overdue') {
                $q->whereNotNull('next_due_date')->whereDate('next_due_date', '<', $today);
            } elseif ($dueFilter === 'upcoming') {
                $q->whereNotNull('next_due_date')
                    ->whereDate('next_due_date', '>=', $today)
                    ->whereDate('next_due_date', '<=', now()->addDays(14)->toDateString());
            }
        }

        $totalCost = round((float) (clone $q)->sum('cost'), 2);
        $paginator = $q->orderByDesc('vaccination_date')->orderByDesc('id')->paginate($this->perPage($request));

        return $this->paginated($paginator, ['summary' => ['total_cost' => $totalCost]]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'animal_id' => 'required|integer',
            'doctor_id' => 'nullable|integer',
            'medicine_id' => 'nullable|integer',
            'vaccine_name' => 'required|string|max:140',
            'vaccination_date' => 'required|date',
            'dose' => 'nullable|string|max:80',
            'administered_by' => 'nullable|string|max:120',
            'cost' => 'nullable|numeric|gte:0',
            'next_due_date' => 'nullable|date|after_or_equal:vaccination_date',
            'status' => ['nullable', Rule::in(VaccinationRecord::STATUSES)],
            'notes' => 'nullable|string|max:1500',
        ]);

        if (! Animal::where('farm_id', $user->farm_id)->where('id', $data['animal_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Animal not found in this farm.', 404);
        }
        if (! empty($data['doctor_id']) && ! Doctor::where('farm_id', $user->farm_id)->where('id', $data['doctor_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Doctor not found in this farm.', 404);
        }
        if (! empty($data['medicine_id']) && ! Medicine::where('farm_id', $user->farm_id)->where('id', $data['medicine_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Medicine not found in this farm.', 404);
        }

        $record = VaccinationRecord::create($data + [
            'farm_id' => $user->farm_id,
            'cost' => round((float) ($data['cost'] ?? 0), 2),
            'status' => $data['status'] ?? 'completed',
            'administered_by' => $data['administered_by'] ?? $user->name,
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'vaccinations', $record, null, $record->toArray());

        if ((float) $record->cost > 0) {
            $this->finance->upsertFromSource(
                user: $user,
                type: 'expense',
                category: 'vaccines',
                transactionDate: $data['vaccination_date'],
                amount: (float) $record->cost,
                sourceType: 'vaccination',
                sourceId: $record->id,
                description: "Vaccination: {$record->vaccine_name}",
                animalId: $record->animal_id,
            );
        }

        $animal = Animal::find($record->animal_id);
        $tag = $animal ? "#{$animal->tag_number} {$animal->name}" : 'Animal';
        $this->doctorPanel->notifyAssignedDoctor(
            $user,
            $user->farm_id,
            $record->doctor_id ? (int) $record->doctor_id : null,
            $record->animal_id,
            "Vaccination ({$tag}): {$record->vaccine_name}".($record->next_due_date ? " · Due {$record->next_due_date?->toDateString()}" : '')
        );

        return $this->ok(
            $record->load(['animal:id,tag_number,name,breed', 'doctor:id,name,specialty']),
            'Vaccination recorded.',
            201
        );
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $record = VaccinationRecord::where('farm_id', $user->farm_id)->find($id);
        if (! $record) {
            throw new ApiException('NOT_FOUND', 'Vaccination record not found.', 404);
        }

        $data = $request->validate([
            'doctor_id' => 'nullable|integer',
            'vaccine_name' => 'sometimes|required|string|max:140',
            'vaccination_date' => 'sometimes|date',
            'dose' => 'nullable|string|max:80',
            'administered_by' => 'nullable|string|max:120',
            'cost' => 'sometimes|numeric|gte:0',
            'next_due_date' => 'nullable|date',
            'status' => ['sometimes', Rule::in(VaccinationRecord::STATUSES)],
            'notes' => 'nullable|string|max:1500',
        ]);

        if (! empty($data['doctor_id']) && ! Doctor::where('farm_id', $user->farm_id)->where('id', $data['doctor_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Doctor not found in this farm.', 404);
        }

        $prevDoctorId = $record->doctor_id;
        $before = $record->toArray();
        $record->update($data + ['updated_by' => $user->id]);
        ActivityLog::record($user, 'update', 'vaccinations', $record, $before, $record->fresh()->toArray());

        $updated = $record->fresh();
        if ($updated->doctor_id && (int) $updated->doctor_id !== (int) $prevDoctorId) {
            $animal = Animal::find($updated->animal_id);
            $tag = $animal ? "#{$animal->tag_number} {$animal->name}" : 'Animal';
            $this->doctorPanel->notifyAssignedDoctor(
                $user,
                $user->farm_id,
                (int) $updated->doctor_id,
                $updated->animal_id,
                "Vaccination assigned to you ({$tag}): {$updated->vaccine_name}"
            );
        }

        return $this->ok(
            $updated->load(['animal:id,tag_number,name,breed', 'doctor:id,name,specialty']),
            'Vaccination updated.'
        );
    }
}
