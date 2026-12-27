<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Animal;
use App\Services\AnimalService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AnimalController extends Controller
{
    public function __construct(private AnimalService $animals) {}
    public function index(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = Animal::where('farm_id', $farmId);

        if ($search = trim((string) $request->query('search', ''))) {
            $q->where(function ($sub) use ($search) {
                $sub->where('tag_number', 'like', "%{$search}%")
                    ->orWhere('name', 'like', "%{$search}%")
                    ->orWhere('breed', 'like', "%{$search}%");
            });
        }

        if ($status = $request->query('status')) {
            $q->where('status', $status);
        }

        $paginator = $q->orderByDesc('id')->paginate($this->perPage($request));
        return $this->paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'tag_number' => [
                'required', 'string', 'max:64',
                Rule::unique('animals', 'tag_number')->where('farm_id', $user->farm_id),
            ],
            'name' => 'nullable|string|max:120',
            'breed' => 'required|string|max:80',
            'gender' => ['required', Rule::in(Animal::GENDERS)],
            'date_of_birth' => 'nullable|date',
            'estimated_age_months' => 'nullable|integer|min:0|max:480',
            'purchase_date' => 'nullable|date',
            'purchase_price' => 'nullable|numeric|min:0',
            'sale_date' => 'nullable|date',
            'sale_price' => 'nullable|numeric|min:0',
            'buyer_name' => 'nullable|string|max:120',
            'sale_notes' => 'nullable|string|max:1000',
            'status' => ['nullable', Rule::in(Animal::STATUSES)],
            'notes' => 'nullable|string|max:2000',
            'image_url' => 'nullable|string|max:500',
        ]);

        return $this->ok($this->animals->create($user, $data), 'Animal created.', 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $animal = $this->findForFarm($request, $id);
        $animal->load(['activeWithdrawals.medicine:id,name,category']);
        return $this->ok($animal);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $animal = $this->findForFarm($request, $id);

        $data = $request->validate([
            'tag_number' => [
                'sometimes', 'required', 'string', 'max:64',
                Rule::unique('animals', 'tag_number')->where('farm_id', $user->farm_id)->ignore($animal->id),
            ],
            'name' => 'nullable|string|max:120',
            'breed' => 'sometimes|required|string|max:80',
            'gender' => ['sometimes', Rule::in(Animal::GENDERS)],
            'date_of_birth' => 'nullable|date',
            'estimated_age_months' => 'nullable|integer|min:0|max:480',
            'purchase_date' => 'nullable|date',
            'purchase_price' => 'nullable|numeric|min:0',
            'sale_date' => 'nullable|date',
            'sale_price' => 'nullable|numeric|min:0',
            'buyer_name' => 'nullable|string|max:120',
            'sale_notes' => 'nullable|string|max:1000',
            'status' => ['sometimes', Rule::in(Animal::STATUSES)],
            'notes' => 'nullable|string|max:2000',
            'image_url' => 'nullable|string|max:500',
        ]);

        return $this->ok($this->animals->update($user, $animal, $data), 'Animal updated.');
    }

    public function history(Request $request, int $id): JsonResponse
    {
        return $this->ok($this->animals->history($this->findForFarm($request, $id)));
    }

    private function findForFarm(Request $request, int $id): Animal
    {
        $animal = Animal::where('farm_id', $request->user()->farm_id)->find($id);
        if (! $animal) {
            throw new ApiException('NOT_FOUND', 'Animal not found.', 404);
        }
        return $animal;
    }
}
