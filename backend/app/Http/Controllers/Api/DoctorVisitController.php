<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Animal;
use App\Models\Doctor;
use App\Models\DoctorVisit;
use App\Services\DoctorPanelService;
use App\Services\FinanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DoctorVisitController extends Controller
{
    public function __construct(private FinanceService $finance, private DoctorPanelService $doctorPanel) {}
    public function index(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = DoctorVisit::where('farm_id', $farmId)
            ->with(['doctor:id,name,specialty,phone', 'animal:id,tag_number,name,breed']);

        if ($animalId = $request->query('animal_id')) {
            $q->where('animal_id', (int) $animalId);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $q->where(function ($sub) use ($search) {
                $sub->where('reason', 'like', "%{$search}%")
                    ->orWhere('diagnosis', 'like', "%{$search}%")
                    ->orWhereHas('animal', fn ($a) => $a->where('tag_number', 'like', "%{$search}%")->orWhere('name', 'like', "%{$search}%"))
                    ->orWhereHas('doctor', fn ($d) => $d->where('name', 'like', "%{$search}%"));
            });
        }
        if ($doctorId = $request->query('doctor_id')) {
            $q->where('doctor_id', (int) $doctorId);
        }
        if ($status = $request->query('status')) {
            $q->where('status', $status);
        }
        if ($from = $request->query('from')) {
            $q->whereDate('visit_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $q->whereDate('visit_date', '<=', $to);
        }

        $totalFees = round((float) (clone $q)->sum('service_fee'), 2);
        $paginator = $q->orderByDesc('visit_date')->orderByDesc('id')->paginate($this->perPage($request));

        return $this->paginated($paginator, ['summary' => ['total_service_fees' => $totalFees]]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'doctor_id' => 'nullable|integer',
            'animal_id' => 'nullable|integer',
            'visit_date' => 'required|date',
            'reason' => 'required|string|max:255',
            'findings' => 'nullable|string|max:2000',
            'diagnosis' => 'nullable|string|max:2000',
            'instructions' => 'nullable|string|max:2000',
            'service_fee' => 'nullable|numeric|gte:0',
            'follow_up_date' => 'nullable|date|after_or_equal:visit_date',
            'status' => ['nullable', Rule::in(DoctorVisit::STATUSES)],
        ]);

        if (! empty($data['doctor_id'])) {
            if (! Doctor::where('farm_id', $user->farm_id)->where('id', $data['doctor_id'])->exists()) {
                throw new ApiException('NOT_FOUND', 'Doctor not found in this farm.', 404);
            }
        }
        if (! empty($data['animal_id'])) {
            if (! Animal::where('farm_id', $user->farm_id)->where('id', $data['animal_id'])->exists()) {
                throw new ApiException('NOT_FOUND', 'Animal not found in this farm.', 404);
            }
        }

        $defaultStatus = $data['visit_date'] >= now()->toDateString() ? 'scheduled' : 'completed';

        $visit = DoctorVisit::create($data + [
            'farm_id' => $user->farm_id,
            'service_fee' => round((float) ($data['service_fee'] ?? 0), 2),
            'status' => $data['status'] ?? $defaultStatus,
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'doctor_visits', $visit, null, $visit->toArray());

        if ((float) $visit->service_fee > 0) {
            $this->finance->upsertFromSource(
                user: $user,
                type: 'expense',
                category: 'doctor_fees',
                transactionDate: $data['visit_date'],
                amount: (float) $visit->service_fee,
                sourceType: 'doctor_visit',
                sourceId: $visit->id,
                description: "Doctor visit: {$visit->reason}",
                animalId: $visit->animal_id,
            );
        }

        $animal = $visit->animal_id ? Animal::find($visit->animal_id) : null;
        $tag = $animal ? "#{$animal->tag_number} {$animal->name}" : 'Farm-wide';
        $this->doctorPanel->notifyAssignedDoctor(
            $user,
            $user->farm_id,
            $visit->doctor_id ? (int) $visit->doctor_id : null,
            $visit->animal_id,
            "New visit ({$tag}) on {$visit->visit_date?->toDateString()}: {$visit->reason}"
        );

        return $this->ok(
            $visit->load(['doctor:id,name,specialty,phone', 'animal:id,tag_number,name,breed']),
            'Doctor visit recorded.',
            201
        );
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $visit = DoctorVisit::where('farm_id', $user->farm_id)->find($id);
        if (! $visit) {
            throw new ApiException('NOT_FOUND', 'Doctor visit not found.', 404);
        }

        $data = $request->validate([
            'doctor_id' => 'nullable|integer',
            'visit_date' => 'sometimes|date',
            'reason' => 'sometimes|required|string|max:255',
            'findings' => 'nullable|string|max:2000',
            'diagnosis' => 'nullable|string|max:2000',
            'instructions' => 'nullable|string|max:2000',
            'service_fee' => 'sometimes|numeric|gte:0',
            'follow_up_date' => 'nullable|date',
            'status' => ['sometimes', Rule::in(DoctorVisit::STATUSES)],
        ]);

        if (! empty($data['doctor_id']) && ! Doctor::where('farm_id', $user->farm_id)->where('id', $data['doctor_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Doctor not found in this farm.', 404);
        }

        $prevDoctorId = $visit->doctor_id;
        $before = $visit->toArray();
        $visit->update($data + ['updated_by' => $user->id]);
        ActivityLog::record($user, 'update', 'doctor_visits', $visit, $before, $visit->fresh()->toArray());

        $updated = $visit->fresh();
        if ($updated->doctor_id && (int) $updated->doctor_id !== (int) $prevDoctorId) {
            $animal = $updated->animal_id ? Animal::find($updated->animal_id) : null;
            $tag = $animal ? "#{$animal->tag_number} {$animal->name}" : 'Farm-wide';
            $this->doctorPanel->notifyAssignedDoctor(
                $user,
                $user->farm_id,
                (int) $updated->doctor_id,
                $updated->animal_id,
                "Visit assigned to you ({$tag}) on {$updated->visit_date?->toDateString()}: {$updated->reason}"
            );
        }

        return $this->ok(
            $updated->load(['doctor:id,name,specialty,phone', 'animal:id,tag_number,name,breed']),
            'Doctor visit updated.'
        );
    }
}
