<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Animal;
use App\Models\FinancialTransaction;
use App\Services\EditRequestService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class FinanceController extends Controller
{
    public function __construct(private EditRequestService $editRequests) {}
    public function index(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $q = FinancialTransaction::where('farm_id', $farmId)
            ->with('animal:id,tag_number,name');

        if ($type = $request->query('type')) {
            $q->where('type', $type);
        }
        if ($category = $request->query('category')) {
            $q->where('category', $category);
        }
        if ($animalId = $request->query('animal_id')) {
            $q->where('animal_id', (int) $animalId);
        }
        if ($status = $request->query('payment_status')) {
            $q->where('payment_status', $status);
        }
        if ($from = $request->query('from')) {
            $q->whereDate('transaction_date', '>=', $from);
        }
        if ($to = $request->query('to')) {
            $q->whereDate('transaction_date', '<=', $to);
        }

        $income = round((float) (clone $q)->where('type', 'income')->sum('amount'), 2);
        $expenses = round((float) (clone $q)->where('type', 'expense')->sum('amount'), 2);

        $paginator = $q->orderByDesc('transaction_date')->orderByDesc('id')->paginate($this->perPage($request));

        return $this->paginated($paginator, [
            'summary' => [
                'total_income' => $income,
                'total_expenses' => $expenses,
                'net_profit' => round($income - $expenses, 2),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'type' => ['required', Rule::in(FinancialTransaction::TYPES)],
            'category' => 'required|string|max:64',
            'transaction_date' => 'required|date',
            'amount' => 'required|numeric|gt:0',
            'paid_amount' => 'nullable|numeric|gte:0',
            'payment_method' => 'nullable|string|max:32',
            'description' => 'nullable|string|max:255',
            'animal_id' => 'nullable|integer',
            'idempotency_key' => 'nullable|string|max:100',
        ]);

        if (! empty($data['idempotency_key'])) {
            $existing = FinancialTransaction::where('farm_id', $user->farm_id)
                ->where('idempotency_key', $data['idempotency_key'])
                ->first();
            if ($existing) {
                return $this->ok($existing->load('animal:id,tag_number,name'), 'Transaction already recorded.');
            }
        }

        if (! empty($data['animal_id']) && ! Animal::where('farm_id', $user->farm_id)->where('id', $data['animal_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Animal not found in this farm.', 404);
        }

        $amount = round((float) $data['amount'], 2);
        $paid = array_key_exists('paid_amount', $data) && $data['paid_amount'] !== null
            ? round((float) $data['paid_amount'], 2)
            : $amount;

        if ($paid > $amount) {
            throw new ApiException('VALIDATION_ERROR', 'Paid amount cannot exceed total amount.', 422);
        }

        $status = $paid <= 0 ? 'outstanding' : ($paid >= $amount ? 'paid' : 'partial');

        $tx = FinancialTransaction::create([
            'farm_id' => $user->farm_id,
            'type' => $data['type'],
            'category' => $data['category'],
            'transaction_date' => $data['transaction_date'],
            'amount' => $amount,
            'paid_amount' => $paid,
            'payment_status' => $status,
            'payment_method' => $data['payment_method'] ?? null,
            'description' => $data['description'] ?? null,
            'animal_id' => $data['animal_id'] ?? null,
            'idempotency_key' => $data['idempotency_key'] ?? null,
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'finance', $tx, null, $tx->toArray());

        return $this->ok($tx->load('animal:id,tag_number,name'), 'Financial transaction recorded.', 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $tx = FinancialTransaction::where('farm_id', $user->farm_id)->find($id);
        if (! $tx) {
            throw new ApiException('NOT_FOUND', 'Financial transaction not found.', 404);
        }

        $data = $request->validate([
            'paid_amount' => 'sometimes|numeric|gte:0',
            'payment_method' => 'nullable|string|max:32',
            'description' => 'nullable|string|max:255',
            'category' => 'sometimes|string|max:64',
            'edit_reason' => 'nullable|string|max:500',
        ]);

        $editReason = $data['edit_reason'] ?? null;
        $this->editRequests->consumeApprovalForNonAdmin($user, 'financial_transactions', $tx->id, $editReason);
        if ($editReason) {
            $baseDesc = array_key_exists('description', $data) ? (string) ($data['description'] ?? '') : (string) ($tx->description ?? '');
            $data['description'] = trim(($baseDesc !== '' ? "{$baseDesc} | " : '')."Edit reason: {$editReason}");
        }

        $amount = (float) $tx->amount;
        $paid = array_key_exists('paid_amount', $data) ? round((float) $data['paid_amount'], 2) : (float) $tx->paid_amount;
        if ($paid > $amount) {
            throw new ApiException('VALIDATION_ERROR', 'Paid amount cannot exceed total amount.', 422);
        }

        $before = $tx->toArray();
        $tx->update([
            'paid_amount' => $paid,
            'payment_status' => $paid <= 0 ? 'outstanding' : ($paid >= $amount ? 'paid' : 'partial'),
            'payment_method' => $data['payment_method'] ?? $tx->payment_method,
            'description' => array_key_exists('description', $data) ? $data['description'] : $tx->description,
            'category' => $data['category'] ?? $tx->category,
            'updated_by' => $user->id,
        ]);

        ActivityLog::record($user, 'update', 'finance', $tx, $before, $tx->fresh()->toArray());

        return $this->ok($tx->fresh()->load('animal:id,tag_number,name'), 'Financial transaction updated.');
    }

    public function summary(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        $from = $request->query('from', now()->startOfMonth()->toDateString());
        $to = $request->query('to', now()->toDateString());

        $base = FinancialTransaction::where('farm_id', $farmId)
            ->whereDate('transaction_date', '>=', $from)
            ->whereDate('transaction_date', '<=', $to);

        $totalIncome = round((float) (clone $base)->where('type', 'income')->sum('amount'), 2);
        $totalIncomePaid = round((float) (clone $base)->where('type', 'income')->sum('paid_amount'), 2);
        $totalExpenses = round((float) (clone $base)->where('type', 'expense')->sum('amount'), 2);
        $totalExpensesPaid = round((float) (clone $base)->where('type', 'expense')->sum('paid_amount'), 2);

        $byCategory = (clone $base)
            ->selectRaw('type, category, SUM(amount) as total, COUNT(*) as count')
            ->groupBy('type', 'category')
            ->orderByDesc('total')
            ->get()
            ->map(fn ($r) => [
                'type' => $r->type,
                'category' => $r->category,
                'total' => round((float) $r->total, 2),
                'count' => (int) $r->count,
            ]);

        return $this->ok([
            'from' => $from,
            'to' => $to,
            'total_income' => $totalIncome,
            'cash_received' => $totalIncomePaid,
            'total_expenses' => $totalExpenses,
            'cash_paid' => $totalExpensesPaid,
            'net_profit' => round($totalIncome - $totalExpenses, 2),
            'by_category' => $byCategory,
            'categories' => [
                'income' => FinancialTransaction::INCOME_CATEGORIES,
                'expense' => FinancialTransaction::EXPENSE_CATEGORIES,
            ],
        ]);
    }
}
