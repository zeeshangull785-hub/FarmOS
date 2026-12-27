<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\FinancialTransaction;
use App\Models\User;

class FinanceService
{
    /**
     * Idempotently create or update a financial transaction linked to an originating record.
     * Enforces README §6.13: no duplicate financial entry from the same source event.
     */
    public function upsertFromSource(
        User $user,
        string $type,
        string $category,
        string $transactionDate,
        float $amount,
        string $sourceType,
        int $sourceId,
        ?string $description = null,
        ?int $animalId = null,
        ?float $paidAmount = null,
        ?string $paymentMethod = null,
        ?string $idempotencyKey = null,
    ): ?FinancialTransaction {
        $amount = round($amount, 2);
        if ($amount <= 0) {
            return null;
        }

        $paid = $paidAmount !== null ? round(min($paidAmount, $amount), 2) : $amount;
        $status = $paid <= 0 ? 'outstanding' : ($paid >= $amount ? 'paid' : 'partial');

        $existing = FinancialTransaction::where('farm_id', $user->farm_id)
            ->where('source_type', $sourceType)
            ->where('source_id', $sourceId)
            ->first();

        if ($existing) {
            $before = $existing->toArray();
            $existing->update([
                'transaction_date' => $transactionDate,
                'amount' => $amount,
                'paid_amount' => $paid,
                'payment_status' => $status,
                'payment_method' => $paymentMethod ?? $existing->payment_method,
                'description' => $description ?? $existing->description,
                'animal_id' => $animalId ?? $existing->animal_id,
                'updated_by' => $user->id,
            ]);
            ActivityLog::record($user, 'update', 'finance', $existing, $before, $existing->fresh()->toArray());
            return $existing->fresh();
        }

        if ($idempotencyKey) {
            $byKey = FinancialTransaction::where('farm_id', $user->farm_id)
                ->where('idempotency_key', $idempotencyKey)
                ->first();
            if ($byKey) {
                return $byKey;
            }
        }

        $tx = FinancialTransaction::create([
            'farm_id' => $user->farm_id,
            'type' => $type,
            'category' => $category,
            'transaction_date' => $transactionDate,
            'amount' => $amount,
            'paid_amount' => $paid,
            'payment_status' => $status,
            'payment_method' => $paymentMethod,
            'description' => $description,
            'animal_id' => $animalId,
            'source_type' => $sourceType,
            'source_id' => $sourceId,
            'idempotency_key' => $idempotencyKey ?: null,
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'finance', $tx, null, $tx->toArray());

        return $tx;
    }
}
