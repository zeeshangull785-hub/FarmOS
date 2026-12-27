<?php

namespace App\Services;

use App\Models\BreedingRecord;
use App\Models\DoctorVisit;
use App\Models\FarmNotification;
use App\Models\InventoryItem;
use App\Models\MedicineUsage;
use App\Models\Reminder;
use App\Models\VaccinationRecord;

class ReminderService
{
    /**
     * Synchronize idempotent reminders & in-app notifications for a farm
     * from vaccinations, doctor follow-ups, expected calvings, low stock, and milk withdrawals.
     */
    public function syncForFarm(int $farmId): int
    {
        $created = 0;
        $today = now()->toDateString();
        $in14Days = now()->addDays(14)->toDateString();
        $in30Days = now()->addDays(30)->toDateString();

        // 1. Due / overdue vaccinations
        $vaccines = VaccinationRecord::where('farm_id', $farmId)
            ->whereNotNull('next_due_date')
            ->whereDate('next_due_date', '<=', $in14Days)
            ->with('animal:id,tag_number,name')
            ->get();

        foreach ($vaccines as $v) {
            $tag = $v->animal?->tag_number ?? 'Animal';
            $due = $v->next_due_date?->toDateString() ?? $today;
            $label = $due < $today ? 'Overdue vaccination' : 'Upcoming vaccination';
            if ($this->ensureReminder(
                $farmId,
                'vaccination',
                "{$label}: {$v->vaccine_name} (#{$tag})",
                "Due on {$due} for animal #{$tag}.",
                $due,
                $v->animal_id,
                'vaccination_due',
                $v->id
            )) {
                $created++;
            }
        }

        // 2. Doctor visit follow-ups
        $visits = DoctorVisit::where('farm_id', $farmId)
            ->whereNotNull('follow_up_date')
            ->whereDate('follow_up_date', '>=', $today)
            ->whereDate('follow_up_date', '<=', $in14Days)
            ->with('animal:id,tag_number,name')
            ->get();

        foreach ($visits as $visit) {
            $tag = $visit->animal ? "#{$visit->animal->tag_number}" : 'Farm';
            $due = $visit->follow_up_date?->toDateString() ?? $today;
            if ($this->ensureReminder(
                $farmId,
                'doctor_follow_up',
                "Doctor follow-up ({$tag}): {$visit->reason}",
                "Scheduled follow-up on {$due}.",
                $due,
                $visit->animal_id,
                'doctor_visit_followup',
                $visit->id
            )) {
                $created++;
            }
        }

        // 3. Expected calvings within 30 days
        $calvings = BreedingRecord::where('farm_id', $farmId)
            ->where('pregnancy_status', 'pregnant')
            ->whereNotNull('expected_calving_date')
            ->whereDate('expected_calving_date', '<=', $in30Days)
            ->with('animal:id,tag_number,name')
            ->get();

        foreach ($calvings as $b) {
            $tag = $b->animal?->tag_number ?? 'Animal';
            $due = $b->expected_calving_date?->toDateString() ?? $today;
            if ($this->ensureReminder(
                $farmId,
                'calving',
                "Expected calving: #{$tag}",
                "Expected calving date: {$due}.",
                $due,
                $b->animal_id,
                'breeding_calving',
                $b->id
            )) {
                $created++;
            }
        }

        // 4. Low stock items
        $lowStock = InventoryItem::where('farm_id', $farmId)
            ->whereNotNull('low_stock_threshold')
            ->whereColumn('current_stock', '<=', 'low_stock_threshold')
            ->get();

        foreach ($lowStock as $item) {
            if ($this->ensureReminder(
                $farmId,
                'low_stock',
                "Low stock: {$item->name}",
                "Remaining: {$item->current_stock} {$item->unit} (threshold: {$item->low_stock_threshold}).",
                $today,
                null,
                'low_stock_item',
                $item->id
            )) {
                $created++;
            }
        }

        // 5. Active milk withdrawal warnings
        $withdrawals = MedicineUsage::where('farm_id', $farmId)
            ->whereNotNull('withdrawal_ends_at')
            ->whereDate('withdrawal_ends_at', '>=', $today)
            ->with(['animal:id,tag_number', 'medicine:id,name'])
            ->get();

        foreach ($withdrawals as $w) {
            $tag = $w->animal?->tag_number ?? 'Animal';
            $med = $w->medicine?->name ?? 'Medicine';
            $ends = $w->withdrawal_ends_at?->toDateString() ?? $today;
            if ($this->ensureReminder(
                $farmId,
                'withdrawal',
                "Milk withdrawal active: #{$tag} ({$med})",
                "Do not sell or mix milk until {$ends}.",
                $ends,
                $w->animal_id,
                'milk_withdrawal',
                $w->id
            )) {
                $created++;
            }
        }

        return $created;
    }

    private function ensureReminder(
        int $farmId,
        string $category,
        string $title,
        string $message,
        string $dueDate,
        ?int $animalId,
        string $sourceType,
        int $sourceId,
    ): bool {
        $existing = Reminder::where('farm_id', $farmId)
            ->where('source_type', $sourceType)
            ->where('source_id', $sourceId)
            ->first();

        if ($existing) {
            return false;
        }

        $reminder = Reminder::create([
            'farm_id' => $farmId,
            'category' => $category,
            'title' => $title,
            'message' => $message,
            'due_date' => $dueDate,
            'status' => 'pending',
            'animal_id' => $animalId,
            'source_type' => $sourceType,
            'source_id' => $sourceId,
        ]);

        FarmNotification::create([
            'farm_id' => $farmId,
            'user_id' => null,
            'category' => $category,
            'title' => $title,
            'body' => $message,
            'animal_id' => $animalId,
            'source_type' => $sourceType,
            'source_id' => $reminder->id,
        ]);

        return true;
    }
}
