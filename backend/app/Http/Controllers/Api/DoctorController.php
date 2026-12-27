<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Doctor;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DoctorController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = Doctor::where('farm_id', $farmId);

        if (! $request->boolean('include_inactive')) {
            $q->where('is_active', true);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $q->where(function ($sub) use ($search) {
                $sub->where('name', 'like', "%{$search}%")
                    ->orWhere('specialty', 'like', "%{$search}%")
                    ->orWhere('clinic_name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
            });
        }

        return $this->paginated($q->orderBy('name')->paginate($this->perPage($request)));
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'user_id' => 'nullable|integer',
            'name' => 'required|string|max:120',
            'phone' => 'required|string|min:7|max:40',
            'specialty' => 'nullable|string|max:120',
            'clinic_name' => 'nullable|string|max:160',
            'license_number' => 'nullable|string|max:80',
            'notes' => 'nullable|string|max:1500',
        ]);

        if (! empty($data['user_id'])) {
            $exists = User::where('farm_id', $user->farm_id)->where('id', $data['user_id'])->exists();
            if (! $exists) {
                throw new ApiException('NOT_FOUND', 'Linked user not found in this farm.', 404);
            }
        }

        $doctor = Doctor::create($data + [
            'farm_id' => $user->farm_id,
            'is_active' => true,
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'doctors', $doctor, null, $doctor->toArray());

        return $this->ok($doctor, 'Doctor created.', 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $doctor = Doctor::where('farm_id', $user->farm_id)->find($id);
        if (! $doctor) {
            throw new ApiException('NOT_FOUND', 'Doctor not found.', 404);
        }

        $data = $request->validate([
            'name' => 'sometimes|required|string|max:120',
            'phone' => 'sometimes|required|string|min:7|max:40',
            'specialty' => 'nullable|string|max:120',
            'clinic_name' => 'nullable|string|max:160',
            'license_number' => 'nullable|string|max:80',
            'notes' => 'nullable|string|max:1500',
            'is_active' => 'sometimes|boolean',
        ]);

        $before = $doctor->toArray();
        $doctor->update($data + ['updated_by' => $user->id]);
        ActivityLog::record($user, 'update', 'doctors', $doctor, $before, $doctor->fresh()->toArray());

        return $this->ok($doctor->fresh(), 'Doctor updated.');
    }
}
