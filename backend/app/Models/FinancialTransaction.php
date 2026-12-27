<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FinancialTransaction extends Model
{
    public const TYPES = ['income', 'expense'];
    public const PAYMENT_STATUSES = ['paid', 'partial', 'outstanding'];

    public const INCOME_CATEGORIES = [
        'milk_sales', 'animal_sales', 'other_income',
    ];

    public const EXPENSE_CATEGORIES = [
        'feed', 'medicines', 'vaccines', 'doctor_fees',
        'animal_treatment', 'inventory', 'operating', 'other_expense',
    ];

    protected $fillable = [
        'farm_id', 'type', 'category', 'transaction_date',
        'amount', 'paid_amount', 'payment_status', 'payment_method',
        'description', 'animal_id', 'source_type', 'source_id',
        'idempotency_key', 'created_by', 'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'transaction_date' => 'date:Y-m-d',
            'amount' => 'decimal:2',
            'paid_amount' => 'decimal:2',
        ];
    }

    public function animal(): BelongsTo
    {
        return $this->belongsTo(Animal::class);
    }
}
