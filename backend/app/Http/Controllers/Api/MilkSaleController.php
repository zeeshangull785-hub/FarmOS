<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\MedicineUsage;
use App\Models\MilkSale;
use App\Services\EditRequestService;
use App\Services\MilkSaleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MilkSaleController extends Controller
{
    public function __construct(private MilkSaleService $sales, private EditRequestService $editRequests) {}

    public function index(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = MilkSale::where('farm_id', $farmId)->with('customer:id,name,phone');

        if ($customerId = $request->query('customer_id')) {
            $q->where('customer_id', (int) $customerId);
        }
        if ($status = $request->query('payment_status')) {
            $q->where('payment_status', $status);
        }
        if ($from = $request->query('from')) {
            $q->whereDate('sale_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $q->whereDate('sale_date', '<=', $to);
        }

        $summary = [
            'total_quantity' => round((float) (clone $q)->sum('quantity'), 3),
            'total_amount' => round((float) (clone $q)->sum('total_amount'), 2),
            'total_paid' => round((float) (clone $q)->sum('paid_amount'), 2),
        ];
        $summary['total_outstanding'] = round(max(0, $summary['total_amount'] - $summary['total_paid']), 2);
        $summary['active_withdrawals'] = MedicineUsage::where('farm_id', $farmId)
            ->whereNotNull('withdrawal_ends_at')
            ->whereDate('withdrawal_ends_at', '>=', now()->toDateString())
            ->with(['animal:id,tag_number,name', 'medicine:id,name'])
            ->orderBy('withdrawal_ends_at')
            ->get(['id', 'animal_id', 'medicine_id', 'usage_date', 'withdrawal_days', 'withdrawal_ends_at', 'withdrawal_notes']);

        $paginator = $q->orderByDesc('sale_date')->orderByDesc('id')->paginate($this->perPage($request));
        return $this->paginated($paginator, ['summary' => $summary]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'customer_id' => 'nullable|integer',
            'sale_date' => 'required|date',
            'quantity' => 'required|numeric|gt:0',
            'unit' => 'nullable|string|max:16',
            'unit_price' => 'required|numeric|gte:0',
            'paid_amount' => 'nullable|numeric|gte:0',
            'payment_method' => 'nullable|string|max:32',
            'payment_date' => 'nullable|date',
            'notes' => 'nullable|string|max:1000',
        ]);

        return $this->ok($this->sales->create($request->user(), $data), 'Milk sale recorded.', 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $sale = MilkSale::where('farm_id', $request->user()->farm_id)->find($id);
        if (! $sale) {
            throw new ApiException('NOT_FOUND', 'Milk sale not found.', 404);
        }

        $data = $request->validate([
            'quantity' => 'sometimes|numeric|gt:0',
            'unit_price' => 'sometimes|numeric|gte:0',
            'total_amount' => 'sometimes|numeric|gte:0',
            'paid_amount' => 'sometimes|numeric|gte:0',
            'payment_method' => 'nullable|string|max:32',
            'payment_date' => 'nullable|date',
            'notes' => 'nullable|string|max:1000',
            'edit_reason' => 'required|string|min:3|max:500',
        ]);

        $editReason = $data['edit_reason'] ?? null;
        $this->editRequests->consumeApprovalForNonAdmin($request->user(), 'milk_sales', $sale->id, $editReason);
        if ($editReason) {
            $baseNote = array_key_exists('notes', $data) ? (string) ($data['notes'] ?? '') : (string) ($sale->notes ?? '');
            $data['notes'] = trim(($baseNote !== '' ? "{$baseNote} | " : '')."Edit reason: {$editReason}");
        }

        return $this->ok($this->sales->update($request->user(), $sale, collect($data)->except('edit_reason')->all()), 'Milk sale updated.');
    }
}
