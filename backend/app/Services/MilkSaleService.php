<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\ActivityLog;
use App\Models\Customer;
use App\Models\MilkSale;
use App\Models\User;

class MilkSaleService
{
    public function __construct(private FinanceService $finance) {}

    public function create(User $user, array $data): MilkSale
    {
        if (! empty($data['customer_id'])) {
            $exists = Customer::where('farm_id', $user->farm_id)->where('id', $data['customer_id'])->exists();
            if (! $exists) {
                throw new ApiException('NOT_FOUND', 'Customer not found in this farm.', 404);
            }
        }

        $total = round((float) $data['quantity'] * (float) $data['unit_price'], 2);
        $paid = round((float) ($data['paid_amount'] ?? 0), 2);
        if ($paid > $total) {
            throw new ApiException('VALIDATION_ERROR', 'Paid amount cannot exceed total amount.', 422);
        }

        $sale = MilkSale::create([
            'farm_id' => $user->farm_id,
            'customer_id' => $data['customer_id'] ?? null,
            'sale_date' => $data['sale_date'],
            'quantity' => $data['quantity'],
            'unit' => $data['unit'] ?? 'L',
            'unit_price' => $data['unit_price'],
            'total_amount' => $total,
            'paid_amount' => $paid,
            'payment_status' => $this->derivePaymentStatus($total, $paid),
            'payment_method' => $data['payment_method'] ?? null,
            'payment_date' => $paid > 0 ? ($data['payment_date'] ?? $data['sale_date']) : null,
            'notes' => $data['notes'] ?? null,
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'milk_sales', $sale, null, $sale->toArray());

        $this->finance->upsertFromSource(
            user: $user,
            type: 'income',
            category: 'milk_sales',
            transactionDate: $data['sale_date'],
            amount: $total,
            sourceType: 'milk_sale',
            sourceId: $sale->id,
            description: "Milk sale ({$data['quantity']} {$sale->unit})",
            paidAmount: $paid,
            paymentMethod: $data['payment_method'] ?? null,
        );

        return $sale->load('customer:id,name,phone');
    }

    public function update(User $user, MilkSale $sale, array $data): MilkSale
    {
        $before = $sale->toArray();
        $qty = array_key_exists('quantity', $data) ? (float) $data['quantity'] : (float) $sale->quantity;
        $unitPrice = array_key_exists('unit_price', $data) ? (float) $data['unit_price'] : (float) $sale->unit_price;

        if (array_key_exists('total_amount', $data)) {
            $total = round((float) $data['total_amount'], 2);
            if (! array_key_exists('unit_price', $data) && $qty > 0) {
                $unitPrice = round($total / $qty, 2);
            }
        } elseif (array_key_exists('quantity', $data) || array_key_exists('unit_price', $data)) {
            $total = round($qty * $unitPrice, 2);
        } else {
            $total = (float) $sale->total_amount;
        }

        $paid = array_key_exists('paid_amount', $data) ? round((float) $data['paid_amount'], 2) : (float) $sale->paid_amount;

        if ($paid > $total) {
            throw new ApiException('VALIDATION_ERROR', 'Paid amount cannot exceed total amount.', 422);
        }

        $sale->update([
            'quantity' => $qty,
            'unit_price' => $unitPrice,
            'total_amount' => $total,
            'paid_amount' => $paid,
            'payment_status' => $this->derivePaymentStatus($total, $paid),
            'payment_method' => $data['payment_method'] ?? $sale->payment_method,
            'payment_date' => $paid > 0 ? ($data['payment_date'] ?? $sale->payment_date ?? now()->toDateString()) : null,
            'notes' => array_key_exists('notes', $data) ? $data['notes'] : $sale->notes,
            'updated_by' => $user->id,
        ]);

        ActivityLog::record($user, 'update', 'milk_sales', $sale, $before, $sale->fresh()->toArray());

        $this->finance->upsertFromSource(
            user: $user,
            type: 'income',
            category: 'milk_sales',
            transactionDate: $sale->sale_date?->toDateString() ?? now()->toDateString(),
            amount: $total,
            sourceType: 'milk_sale',
            sourceId: $sale->id,
            description: "Milk sale ({$qty} {$sale->unit})",
            paidAmount: $paid,
            paymentMethod: $sale->payment_method,
        );

        return $sale->fresh()->load('customer:id,name,phone');
    }

    private function derivePaymentStatus(float $total, float $paid): string
    {
        if ($paid <= 0) {
            return 'outstanding';
        }
        return $paid >= $total ? 'paid' : 'partial';
    }
}
