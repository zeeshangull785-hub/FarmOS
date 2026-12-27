<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Animal;
use App\Models\AnimalHealthRecord;
use App\Models\Doctor;
use App\Models\DoctorVisit;
use App\Services\DoctorPanelService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class HealthRecordController extends Controller
{
    public function __construct(private DoctorPanelService $doctorPanel) {}
    public function index(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = AnimalHealthRecord::where('farm_id', $farmId)
            ->with(['animal:id,tag_number,name,breed', 'doctor:id,name,specialty']);

        if ($animalId = $request->query('animal_id')) {
            $q->where('animal_id', (int) $animalId);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $q->where(function ($sub) use ($search) {
                $sub->where('condition_name', 'like', "%{$search}%")
                    ->orWhere('diagnosis', 'like', "%{$search}%")
                    ->orWhereHas('animal', fn ($a) => $a->where('tag_number', 'like', "%{$search}%")->orWhere('name', 'like', "%{$search}%"));
            });
        }
        if ($status = $request->query('status')) {
            $q->where('status', $status);
        }
        if ($from = $request->query('from')) {
            $q->whereDate('recorded_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $q->whereDate('recorded_date', '<=', $to);
        }

        $paginator = $q->orderByDesc('recorded_date')->orderByDesc('id')->paginate($this->perPage($request));
        return $this->paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'animal_id' => 'required|integer',
            'doctor_id' => 'nullable|integer',
            'doctor_visit_id' => 'nullable|integer',
            'recorded_date' => 'required|date',
            'condition_name' => 'required|string|max:160',
            'symptoms' => 'nullable|string|max:2000',
            'diagnosis' => 'nullable|string|max:2000',
            'treatment_plan' => 'nullable|string|max:2000',
            'treatment_date' => 'nullable|date',
            'follow_up_date' => 'nullable|date',
            'status' => ['nullable', Rule::in(AnimalHealthRecord::STATUSES)],
            'notes' => 'nullable|string|max:2000',
        ]);

        if (! Animal::where('farm_id', $user->farm_id)->where('id', $data['animal_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Animal not found in this farm.', 404);
        }
        if (! empty($data['doctor_id']) && ! Doctor::where('farm_id', $user->farm_id)->where('id', $data['doctor_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Doctor not found in this farm.', 404);
        }
        if (! empty($data['doctor_visit_id']) && ! DoctorVisit::where('farm_id', $user->farm_id)->where('id', $data['doctor_visit_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Doctor visit not found in this farm.', 404);
        }

        $record = AnimalHealthRecord::create($data + [
            'farm_id' => $user->farm_id,
            'status' => $data['status'] ?? 'active',
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'health_records', $record, null, $record->toArray());

        $animal = Animal::find($record->animal_id);
        $tag = $animal ? "#{$animal->tag_number} {$animal->name}" : 'Animal';
        $this->doctorPanel->notifyAssignedDoctor(
            $user,
            $user->farm_id,
            $record->doctor_id ? (int) $record->doctor_id : null,
            $record->animal_id,
            "Sick/Health case ({$tag}): {$record->condition_name}".($record->symptoms ? " · {$record->symptoms}" : '')
        );

        return $this->ok(
            $record->load(['animal:id,tag_number,name,breed', 'doctor:id,name,specialty']),
            'Health record created.',
            201
        );
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $record = AnimalHealthRecord::where('farm_id', $user->farm_id)->find($id);
        if (! $record) {
            throw new ApiException('NOT_FOUND', 'Health record not found.', 404);
        }

        $data = $request->validate([
            'doctor_id' => 'nullable|integer',
            'condition_name' => 'sometimes|required|string|max:160',
            'symptoms' => 'nullable|string|max:2000',
            'diagnosis' => 'nullable|string|max:2000',
            'treatment_plan' => 'nullable|string|max:2000',
            'treatment_date' => 'nullable|date',
            'follow_up_date' => 'nullable|date',
            'status' => ['sometimes', Rule::in(AnimalHealthRecord::STATUSES)],
            'notes' => 'nullable|string|max:2000',
        ]);

        if (! empty($data['doctor_id']) && ! Doctor::where('farm_id', $user->farm_id)->where('id', $data['doctor_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Doctor not found in this farm.', 404);
        }

        $prevDoctorId = $record->doctor_id;
        $before = $record->toArray();
        $record->update($data + ['updated_by' => $user->id]);
        ActivityLog::record($user, 'update', 'health_records', $record, $before, $record->fresh()->toArray());

        $updated = $record->fresh();
        if ($updated->doctor_id && (int) $updated->doctor_id !== (int) $prevDoctorId) {
            $animal = Animal::find($updated->animal_id);
            $tag = $animal ? "#{$animal->tag_number} {$animal->name}" : 'Animal';
            $this->doctorPanel->notifyAssignedDoctor(
                $user,
                $user->farm_id,
                (int) $updated->doctor_id,
                $updated->animal_id,
                "Sick/Health case assigned to you ({$tag}): {$updated->condition_name}"
            );
        }

        return $this->ok(
            $updated->load(['animal:id,tag_number,name,breed', 'doctor:id,name,specialty']),
            'Health record updated.'
        );
    }
}
