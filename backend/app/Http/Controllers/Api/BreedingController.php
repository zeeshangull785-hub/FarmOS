<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Animal;
use App\Models\BreedingRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class BreedingController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = BreedingRecord::where('farm_id', $farmId)
            ->with(['animal:id,tag_number,name,breed', 'offspring:id,tag_number,name,breed']);

        if ($animalId = $request->query('animal_id')) {
            $q->where('animal_id', (int) $animalId);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $q->where(function ($sub) use ($search) {
                $sub->where('sire_details', 'like', "%{$search}%")
                    ->orWhereHas('animal', fn ($a) => $a->where('tag_number', 'like', "%{$search}%")->orWhere('name', 'like', "%{$search}%"));
            });
        }
        if ($status = $request->query('pregnancy_status')) {
            $q->where('pregnancy_status', $status);
        }
        if ($from = $request->query('from')) {
            $q->whereDate('breeding_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $q->whereDate('breeding_date', '<=', $to);
        }

        $paginator = $q->orderByDesc('breeding_date')->orderByDesc('id')->paginate($this->perPage($request));
        return $this->paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'animal_id' => 'required|integer',
            'breeding_date' => 'required|date',
            'method' => ['nullable', Rule::in(BreedingRecord::METHODS)],
            'sire_details' => 'nullable|string|max:160',
            'pregnancy_check_date' => 'nullable|date|after_or_equal:breeding_date',
            'pregnancy_status' => ['nullable', Rule::in(BreedingRecord::PREGNANCY_STATUSES)],
            'expected_calving_date' => 'nullable|date|after_or_equal:breeding_date',
            'actual_calving_date' => 'nullable|date|after_or_equal:breeding_date',
            'calving_outcome' => ['nullable', Rule::in(BreedingRecord::CALVING_OUTCOMES)],
            'offspring_animal_id' => 'nullable|integer',
            'notes' => 'nullable|string|max:2000',
        ]);

        if (! Animal::where('farm_id', $user->farm_id)->where('id', $data['animal_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Animal not found in this farm.', 404);
        }
        if (! empty($data['offspring_animal_id'])) {
            if ((int) $data['offspring_animal_id'] === (int) $data['animal_id']) {
                throw new ApiException('VALIDATION_ERROR', 'Offspring cannot be the same animal.', 422);
            }
            if (! Animal::where('farm_id', $user->farm_id)->where('id', $data['offspring_animal_id'])->exists()) {
                throw new ApiException('NOT_FOUND', 'Offspring animal not found in this farm.', 404);
            }
        }

        $status = $data['pregnancy_status'] ?? (! empty($data['actual_calving_date']) ? 'calved' : 'pending');

        $record = BreedingRecord::create($data + [
            'farm_id' => $user->farm_id,
            'method' => $data['method'] ?? 'ai',
            'pregnancy_status' => $status,
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'breeding', $record, null, $record->toArray());

        return $this->ok(
            $record->load(['animal:id,tag_number,name,breed', 'offspring:id,tag_number,name,breed']),
            'Breeding record created.',
            201
        );
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $record = BreedingRecord::where('farm_id', $user->farm_id)->find($id);
        if (! $record) {
            throw new ApiException('NOT_FOUND', 'Breeding record not found.', 404);
        }

        $data = $request->validate([
            'method' => ['sometimes', Rule::in(BreedingRecord::METHODS)],
            'sire_details' => 'nullable|string|max:160',
            'pregnancy_check_date' => 'nullable|date',
            'pregnancy_status' => ['sometimes', Rule::in(BreedingRecord::PREGNANCY_STATUSES)],
            'expected_calving_date' => 'nullable|date',
            'actual_calving_date' => 'nullable|date',
            'calving_outcome' => ['nullable', Rule::in(BreedingRecord::CALVING_OUTCOMES)],
            'offspring_animal_id' => 'nullable|integer',
            'notes' => 'nullable|string|max:2000',
        ]);

        if (! empty($data['offspring_animal_id'])) {
            if ((int) $data['offspring_animal_id'] === (int) $record->animal_id) {
                throw new ApiException('VALIDATION_ERROR', 'Offspring cannot be the same animal.', 422);
            }
            if (! Animal::where('farm_id', $user->farm_id)->where('id', $data['offspring_animal_id'])->exists()) {
                throw new ApiException('NOT_FOUND', 'Offspring animal not found in this farm.', 404);
            }
        }

        if (! empty($data['actual_calving_date']) && empty($data['pregnancy_status'])) {
            $data['pregnancy_status'] = 'calved';
        }

        $before = $record->toArray();
        $record->update($data + ['updated_by' => $user->id]);
        ActivityLog::record($user, 'update', 'breeding', $record, $before, $record->fresh()->toArray());

        return $this->ok(
            $record->fresh()->load(['animal:id,tag_number,name,breed', 'offspring:id,tag_number,name,breed']),
            'Breeding record updated.'
        );
    }
}
