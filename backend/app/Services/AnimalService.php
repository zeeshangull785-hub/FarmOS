<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\Animal;
use App\Models\User;

class AnimalService
{
    public function __construct(private FinanceService $finance) {}

    public function create(User $user, array $data): Animal
    {
        $animal = Animal::create($data + [
            'farm_id' => $user->farm_id,
            'status' => $data['status'] ?? 'active',
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'animals', $animal, null, $animal->toArray());

        if ((float) ($animal->purchase_price ?? 0) > 0) {
            $this->finance->upsertFromSource(
                user: $user,
                type: 'expense',
                category: 'animal_purchase',
                transactionDate: $animal->purchase_date?->toDateString() ?? now()->toDateString(),
                amount: (float) $animal->purchase_price,
                sourceType: 'animal_purchase',
                sourceId: $animal->id,
                description: "Animal purchase: #{$animal->tag_number}".($animal->name ? " ({$animal->name})" : ''),
                animalId: $animal->id,
            );
        }

        return $animal;
    }

    public function update(User $user, Animal $animal, array $data): Animal
    {
        $before = $animal->toArray();
        if (($data['status'] ?? $animal->status) === 'sold' && empty($data['sale_date']) && ! $animal->sale_date) {
            $data['sale_date'] = now()->toDateString();
        }

        $animal->update($data + ['updated_by' => $user->id]);
        $fresh = $animal->fresh();

        ActivityLog::record($user, 'update', 'animals', $fresh, $before, $fresh->toArray());

        if ((float) ($fresh->purchase_price ?? 0) > 0) {
            $this->finance->upsertFromSource(
                user: $user,
                type: 'expense',
                category: 'animal_purchase',
                transactionDate: $fresh->purchase_date?->toDateString() ?? now()->toDateString(),
                amount: (float) $fresh->purchase_price,
                sourceType: 'animal_purchase',
                sourceId: $fresh->id,
                description: "Animal purchase: #{$fresh->tag_number}".($fresh->name ? " ({$fresh->name})" : ''),
                animalId: $fresh->id,
            );
        }

        if ($fresh->status === 'sold' && (float) ($fresh->sale_price ?? 0) > 0) {
            $buyer = $fresh->buyer_name ? " to {$fresh->buyer_name}" : '';
            $this->finance->upsertFromSource(
                user: $user,
                type: 'income',
                category: 'animal_sales',
                transactionDate: $fresh->sale_date?->toDateString() ?? now()->toDateString(),
                amount: (float) $fresh->sale_price,
                sourceType: 'animal_sale',
                sourceId: $fresh->id,
                description: "Animal sale: #{$fresh->tag_number}{$buyer}",
                animalId: $fresh->id,
            );
        }

        return $fresh;
    }

    public function history(Animal $animal): array
    {
        return [
            'animal' => $animal,
            'total_milk_liters' => round((float) $animal->milkProductions()->sum('quantity'), 3),
            'active_withdrawals' => $animal->activeWithdrawals()->with('medicine:id,name,category')->get(),
            'milk_productions' => $animal->milkProductions()->orderByDesc('production_date')->orderByDesc('id')->limit(50)->get(),
            'feed_consumptions' => $animal->feedConsumptions()->with('feedType:id,name,category,unit')->orderByDesc('consumption_date')->orderByDesc('id')->limit(50)->get(),
            'doctor_visits' => $animal->doctorVisits()->with('doctor:id,name,specialty')->orderByDesc('visit_date')->orderByDesc('id')->limit(30)->get(),
            'health_records' => $animal->healthRecords()->with('doctor:id,name,specialty')->orderByDesc('recorded_date')->orderByDesc('id')->limit(30)->get(),
            'medicine_usages' => $animal->medicineUsages()->with(['medicine:id,name,category,unit', 'doctor:id,name'])->orderByDesc('usage_date')->orderByDesc('id')->limit(30)->get(),
            'vaccinations' => $animal->vaccinations()->with('doctor:id,name')->orderByDesc('vaccination_date')->orderByDesc('id')->limit(30)->get(),
            'breeding_records' => $animal->breedingRecords()->with('offspring:id,tag_number,name')->orderByDesc('breeding_date')->orderByDesc('id')->limit(30)->get(),
        ];
    }
}
