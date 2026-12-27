<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Customer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = Customer::where('farm_id', $farmId)
            ->withSum('milkSales as total_billed', 'total_amount')
            ->withSum('milkSales as total_paid', 'paid_amount');

        if ($search = trim((string) $request->query('search', ''))) {
            $q->where(function ($sub) use ($search) {
                $sub->where('name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
            });
        }

        $paginator = $q->orderBy('name')->paginate($this->perPage($request));
        $paginator->getCollection()->transform(function (Customer $c) {
            $billed = round((float) ($c->total_billed ?? 0), 2);
            $paid = round((float) ($c->total_paid ?? 0), 2);
            $c->setAttribute('outstanding_balance', round(max(0, $billed - $paid), 2));
            return $c;
        });

        return $this->paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'phone' => 'nullable|string|max:40',
            'address' => 'nullable|string|max:255',
            'notes' => 'nullable|string|max:1000',
        ]);

        $customer = Customer::create($data + [
            'farm_id' => $user->farm_id,
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'customers', $customer, null, $customer->toArray());

        return $this->ok($customer, 'Customer created.', 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $customer = Customer::where('farm_id', $user->farm_id)->find($id);
        if (! $customer) {
            throw new ApiException('NOT_FOUND', 'Customer not found.', 404);
        }

        $data = $request->validate([
            'name' => 'sometimes|required|string|max:120',
            'phone' => 'nullable|string|max:40',
            'address' => 'nullable|string|max:255',
            'notes' => 'nullable|string|max:1000',
            'is_active' => 'sometimes|boolean',
        ]);

        $before = $customer->toArray();
        $customer->update($data);
        ActivityLog::record($user, 'update', 'customers', $customer, $before, $customer->fresh()->toArray());

        return $this->ok($customer->fresh(), 'Customer updated.');
    }
}
