<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Animal extends Model
{
    public const STATUSES = ['active', 'sold', 'deceased', 'inactive'];
    public const GENDERS = ['female', 'male'];

    protected $fillable = [
        'farm_id', 'tag_number', 'name', 'breed', 'gender',
        'date_of_birth', 'estimated_age_months', 'purchase_date', 'purchase_price',
        'sale_date', 'sale_price', 'buyer_name', 'sale_notes',
        'status', 'notes', 'image_url', 'created_by', 'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'date_of_birth' => 'date:Y-m-d',
            'purchase_date' => 'date:Y-m-d',
            'purchase_price' => 'decimal:2',
            'sale_date' => 'date:Y-m-d',
            'sale_price' => 'decimal:2',
        ];
    }

    public function milkProductions(): HasMany
    {
        return $this->hasMany(MilkProduction::class);
    }

    public function feedConsumptions(): HasMany
    {
        return $this->hasMany(FeedConsumption::class);
    }

    public function doctorVisits(): HasMany
    {
        return $this->hasMany(DoctorVisit::class);
    }

    public function healthRecords(): HasMany
    {
        return $this->hasMany(AnimalHealthRecord::class);
    }

    public function medicineUsages(): HasMany
    {
        return $this->hasMany(MedicineUsage::class);
    }

    public function vaccinations(): HasMany
    {
        return $this->hasMany(VaccinationRecord::class);
    }

    public function breedingRecords(): HasMany
    {
        return $this->hasMany(BreedingRecord::class);
    }

    public function activeWithdrawals(?string $onDate = null): HasMany
    {
        $date = $onDate ?? now()->toDateString();
        return $this->hasMany(MedicineUsage::class)
            ->whereNotNull('withdrawal_ends_at')
            ->whereDate('withdrawal_ends_at', '>=', $date)
            ->orderByDesc('withdrawal_ends_at');
    }
}
