<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EditRequest extends Model
{
    public const MODULES = ['milk_productions', 'milk_sales', 'financial_transactions'];
    public const STATUSES = ['pending', 'approved', 'rejected', 'used'];

    protected $fillable = [
        'farm_id', 'module', 'record_id', 'requested_by', 'reason',
        'proposed_changes', 'status', 'reviewed_by', 'review_note',
        'reviewed_at', 'used_at',
    ];

    protected function casts(): array
    {
        return [
            'proposed_changes' => 'array',
            'reviewed_at' => 'datetime',
            'used_at' => 'datetime',
        ];
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
