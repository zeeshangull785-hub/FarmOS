<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MilkSale extends Model
{
    public const PAYMENT_STATUSES = ['paid', 'partial', 'outstanding'];

    protected $fillable = [
        'farm_id', 'customer_id', 'sale_date', 'quantity', 'unit',
        'unit_price', 'total_amount', 'paid_amount', 'payment_status',
        'payment_method', 'payment_date', 'notes', 'created_by', 'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'sale_date' => 'date:Y-m-d',
            'payment_date' => 'date:Y-m-d',
            'quantity' => 'decimal:3',
            'unit_price' => 'decimal:2',
            'total_amount' => 'decimal:2',
            'paid_amount' => 'decimal:2',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }
}
