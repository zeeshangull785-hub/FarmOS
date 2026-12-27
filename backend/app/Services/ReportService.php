<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Animal;
use App\Models\AnimalHealthRecord;
use App\Models\BreedingRecord;
use App\Models\Customer;
use App\Models\DoctorVisit;
use App\Models\FeedConsumption;
use App\Models\FeedPurchase;
use App\Models\FeedType;
use App\Models\FinancialTransaction;
use App\Models\InventoryItem;
use App\Models\Medicine;
use App\Models\MedicineUsage;
use App\Models\MilkProduction;
use App\Models\MilkSale;
use App\Models\StockMovement;
use App\Models\VaccinationRecord;

class ReportService
{
    public const REPORTS = [
        'animals_status' => 'Animal List & Status',
        'animal_history' => 'Animal-wise History',
        'milk_production' => 'Milk Production (Date Range)',
        'milk_by_animal' => 'Milk Production by Animal',
        'milk_sales_balances' => 'Milk Sales & Customer Balances',
        'feed_summary' => 'Feed Purchases, Consumption & Stock',
        'inventory_movements' => 'Inventory & Stock Movements',
        'medicine_usage_stock' => 'Medicine Usage & Stock',
        'doctor_visits_treatments' => 'Doctor Visits & Treatments',
        'vaccinations_status' => 'Vaccinations (Due, Completed & Overdue)',
        'breeding_calving' => 'Breeding, Pregnancy & Calving',
        'income_expenses' => 'Income & Expenses',
        'animal_medical_expenses' => 'Animal-wise Medical Expenses',
        'feed_expenses' => 'Feed Expenses',
        'doctor_vaccination_expenses' => 'Doctor & Vaccination Expenses',
        'profit_loss' => 'Overall Profit & Loss',
    ];

    public function catalog(): array
    {
        return collect(self::REPORTS)
            ->map(fn ($label, $key) => ['key' => $key, 'title' => $label])
            ->values()
            ->all();
    }

    public function generate(int $farmId, string $key, string $from, string $to, ?int $animalId = null): array
    {
        if (! array_key_exists($key, self::REPORTS)) {
            throw new ApiException('NOT_FOUND', 'Unknown report type.', 404);
        }

        $data = match ($key) {
            'animals_status' => $this->animalsStatus($farmId),
            'animal_history' => $this->animalHistory($farmId, $animalId),
            'milk_production' => $this->milkProduction($farmId, $from, $to, $animalId),
            'milk_by_animal' => $this->milkByAnimal($farmId, $from, $to),
            'milk_sales_balances' => $this->milkSalesBalances($farmId, $from, $to),
            'feed_summary' => $this->feedSummary($farmId, $from, $to),
            'inventory_movements' => $this->inventoryMovements($farmId, $from, $to),
            'medicine_usage_stock' => $this->medicineUsageStock($farmId, $from, $to),
            'doctor_visits_treatments' => $this->doctorVisitsTreatments($farmId, $from, $to, $animalId),
            'vaccinations_status' => $this->vaccinationsStatus($farmId),
            'breeding_calving' => $this->breedingCalving($farmId, $from, $to),
            'income_expenses' => $this->incomeExpenses($farmId, $from, $to),
            'animal_medical_expenses' => $this->animalMedicalExpenses($farmId, $from, $to),
            'feed_expenses' => $this->feedExpenses($farmId, $from, $to),
            'doctor_vaccination_expenses' => $this->doctorVaccinationExpenses($farmId, $from, $to),
            'profit_loss' => $this->profitLoss($farmId, $from, $to),
        };

        return [
            'key' => $key,
            'title' => self::REPORTS[$key],
            'from' => $from,
            'to' => $to,
        ] + $data;
    }

    private function animalsStatus(int $farmId): array
    {
        $rows = Animal::where('farm_id', $farmId)
            ->orderBy('tag_number')
            ->get(['id', 'tag_number', 'name', 'breed', 'gender', 'status', 'purchase_price']);

        $counts = $rows->groupBy('status')->map->count();
        return [
            'summary' => [
                'total' => $rows->count(),
                'active' => (int) ($counts['active'] ?? 0),
                'sold' => (int) ($counts['sold'] ?? 0),
                'deceased' => (int) ($counts['deceased'] ?? 0),
                'inactive' => (int) ($counts['inactive'] ?? 0),
            ],
            'rows' => $rows,
        ];
    }

    private function animalHistory(int $farmId, ?int $animalId): array
    {
        $animal = $animalId
            ? Animal::where('farm_id', $farmId)->find($animalId)
            : Animal::where('farm_id', $farmId)->orderBy('id')->first();

        if (! $animal) {
            return ['summary' => ['total_milk' => 0], 'rows' => []];
        }

        return [
            'summary' => [
                'animal' => "#{$animal->tag_number} {$animal->name}",
                'total_milk_liters' => round((float) $animal->milkProductions()->sum('quantity'), 3),
                'visits_count' => $animal->doctorVisits()->count(),
                'vaccinations_count' => $animal->vaccinations()->count(),
                'breeding_count' => $animal->breedingRecords()->count(),
            ],
            'rows' => [
                'milk_productions' => $animal->milkProductions()->orderByDesc('production_date')->limit(20)->get(),
                'doctor_visits' => $animal->doctorVisits()->orderByDesc('visit_date')->limit(20)->get(),
                'vaccinations' => $animal->vaccinations()->orderByDesc('vaccination_date')->limit(20)->get(),
                'breeding_records' => $animal->breedingRecords()->orderByDesc('breeding_date')->limit(20)->get(),
            ],
        ];
    }

    private function milkProduction(int $farmId, string $from, string $to, ?int $animalId): array
    {
        $q = MilkProduction::where('farm_id', $farmId)
            ->whereDate('production_date', '>=', $from)
            ->whereDate('production_date', '<=', $to);
        if ($animalId) {
            $q->where('animal_id', $animalId);
        }

        $daily = (clone $q)->selectRaw('production_date, SUM(quantity) as total_liters, COUNT(*) as entries')
            ->groupBy('production_date')
            ->orderByDesc('production_date')
            ->get();

        return [
            'summary' => [
                'total_liters' => round((float) (clone $q)->sum('quantity'), 3),
                'days_recorded' => $daily->count(),
            ],
            'rows' => $daily,
        ];
    }

    private function milkByAnimal(int $farmId, string $from, string $to): array
    {
        $rows = MilkProduction::where('farm_id', $farmId)
            ->whereDate('production_date', '>=', $from)
            ->whereDate('production_date', '<=', $to)
            ->with('animal:id,tag_number,name,breed')
            ->selectRaw('animal_id, SUM(quantity) as total_liters, COUNT(*) as entries')
            ->groupBy('animal_id')
            ->orderByDesc('total_liters')
            ->get();

        return [
            'summary' => [
                'animals_milked' => $rows->count(),
                'total_liters' => round((float) $rows->sum('total_liters'), 3),
            ],
            'rows' => $rows,
        ];
    }

    private function milkSalesBalances(int $farmId, string $from, string $to): array
    {
        $sales = MilkSale::where('farm_id', $farmId)
            ->whereDate('sale_date', '>=', $from)
            ->whereDate('sale_date', '<=', $to);

        $totalBilled = round((float) (clone $sales)->sum('total_amount'), 2);
        $totalPaid = round((float) (clone $sales)->sum('paid_amount'), 2);

        $customers = Customer::where('farm_id', $farmId)
            ->withSum('milkSales as total_billed', 'total_amount')
            ->withSum('milkSales as total_paid', 'paid_amount')
            ->orderBy('name')
            ->get()
            ->map(fn ($c) => [
                'id' => $c->id,
                'name' => $c->name,
                'total_billed' => round((float) ($c->total_billed ?? 0), 2),
                'total_paid' => round((float) ($c->total_paid ?? 0), 2),
                'outstanding' => round(max(0, (float) ($c->total_billed ?? 0) - (float) ($c->total_paid ?? 0)), 2),
            ]);

        return [
            'summary' => [
                'period_billed' => $totalBilled,
                'period_paid' => $totalPaid,
                'period_outstanding' => round(max(0, $totalBilled - $totalPaid), 2),
            ],
            'rows' => $customers,
        ];
    }

    private function feedSummary(int $farmId, string $from, string $to): array
    {
        $purchased = round((float) FeedPurchase::where('farm_id', $farmId)
            ->whereDate('purchase_date', '>=', $from)->whereDate('purchase_date', '<=', $to)->sum('total_cost'), 2);
        $consumed = round((float) FeedConsumption::where('farm_id', $farmId)
            ->whereDate('consumption_date', '>=', $from)->whereDate('consumption_date', '<=', $to)->sum('quantity'), 3);

        $stock = FeedType::where('farm_id', $farmId)
            ->with('inventoryItem:id,current_stock,low_stock_threshold,unit')
            ->get(['id', 'inventory_item_id', 'name', 'category', 'unit']);

        return [
            'summary' => [
                'period_purchase_cost' => $purchased,
                'period_consumed_qty' => $consumed,
                'feed_types_count' => $stock->count(),
            ],
            'rows' => $stock,
        ];
    }

    private function inventoryMovements(int $farmId, string $from, string $to): array
    {
        $items = InventoryItem::where('farm_id', $farmId)->orderBy('name')->get(['id', 'name', 'category', 'current_stock', 'low_stock_threshold', 'unit']);
        $movements = StockMovement::where('farm_id', $farmId)
            ->whereDate('occurred_at', '>=', $from)
            ->whereDate('occurred_at', '<=', $to)
            ->with('item:id,name,category,unit')
            ->orderByDesc('id')
            ->limit(100)
            ->get();

        return [
            'summary' => [
                'items_count' => $items->count(),
                'movements_count' => $movements->count(),
            ],
            'rows' => $movements,
        ];
    }

    private function medicineUsageStock(int $farmId, string $from, string $to): array
    {
        $usages = MedicineUsage::where('farm_id', $farmId)
            ->whereDate('usage_date', '>=', $from)
            ->whereDate('usage_date', '<=', $to)
            ->with(['medicine:id,name,unit', 'animal:id,tag_number,name'])
            ->orderByDesc('usage_date')
            ->get();

        $stock = Medicine::where('farm_id', $farmId)
            ->with('inventoryItem:id,current_stock,low_stock_threshold,unit')
            ->get(['id', 'inventory_item_id', 'name', 'category', 'unit']);

        return [
            'summary' => [
                'medicines_count' => $stock->count(),
                'usages_count' => $usages->count(),
                'total_usage_cost' => round((float) $usages->sum('total_cost'), 2),
            ],
            'rows' => $usages,
        ];
    }

    private function doctorVisitsTreatments(int $farmId, string $from, string $to, ?int $animalId): array
    {
        $visits = DoctorVisit::where('farm_id', $farmId)
            ->whereDate('visit_date', '>=', $from)
            ->whereDate('visit_date', '<=', $to)
            ->when($animalId, fn ($q) => $q->where('animal_id', $animalId))
            ->with(['doctor:id,name', 'animal:id,tag_number,name'])
            ->orderByDesc('visit_date')
            ->get();

        $healthCount = AnimalHealthRecord::where('farm_id', $farmId)
            ->whereDate('recorded_date', '>=', $from)
            ->whereDate('recorded_date', '<=', $to)
            ->when($animalId, fn ($q) => $q->where('animal_id', $animalId))
            ->count();

        return [
            'summary' => [
                'visits_count' => $visits->count(),
                'health_records_count' => $healthCount,
                'total_doctor_fees' => round((float) $visits->sum('service_fee'), 2),
            ],
            'rows' => $visits,
        ];
    }

    private function vaccinationsStatus(int $farmId): array
    {
        $today = now()->toDateString();
        $rows = VaccinationRecord::where('farm_id', $farmId)
            ->with('animal:id,tag_number,name')
            ->orderByDesc('vaccination_date')
            ->get();

        return [
            'summary' => [
                'total' => $rows->count(),
                'completed' => $rows->where('status', 'completed')->count(),
                'overdue' => $rows->filter(fn ($r) => $r->next_due_date && $r->next_due_date->toDateString() < $today)->count(),
                'upcoming_14d' => $rows->filter(fn ($r) => $r->next_due_date && $r->next_due_date->toDateString() >= $today && $r->next_due_date->toDateString() <= now()->addDays(14)->toDateString())->count(),
            ],
            'rows' => $rows,
        ];
    }

    private function breedingCalving(int $farmId, string $from, string $to): array
    {
        $rows = BreedingRecord::where('farm_id', $farmId)
            ->whereDate('breeding_date', '>=', $from)
            ->whereDate('breeding_date', '<=', $to)
            ->with(['animal:id,tag_number,name', 'offspring:id,tag_number,name'])
            ->orderByDesc('breeding_date')
            ->get();

        return [
            'summary' => [
                'total' => $rows->count(),
                'pregnant' => $rows->where('pregnancy_status', 'pregnant')->count(),
                'calved' => $rows->where('pregnancy_status', 'calved')->count(),
            ],
            'rows' => $rows,
        ];
    }

    private function incomeExpenses(int $farmId, string $from, string $to): array
    {
        $rows = FinancialTransaction::where('farm_id', $farmId)
            ->whereDate('transaction_date', '>=', $from)
            ->whereDate('transaction_date', '<=', $to)
            ->with('animal:id,tag_number,name')
            ->orderByDesc('transaction_date')
            ->get();

        $income = round((float) $rows->where('type', 'income')->sum('amount'), 2);
        $expenses = round((float) $rows->where('type', 'expense')->sum('amount'), 2);

        return [
            'summary' => [
                'total_income' => $income,
                'total_expenses' => $expenses,
                'net_profit' => round($income - $expenses, 2),
            ],
            'rows' => $rows,
        ];
    }

    private function animalMedicalExpenses(int $farmId, string $from, string $to): array
    {
        $rows = FinancialTransaction::where('farm_id', $farmId)
            ->where('type', 'expense')
            ->whereIn('category', ['medicines', 'vaccines', 'doctor_fees', 'animal_treatment'])
            ->whereNotNull('animal_id')
            ->whereDate('transaction_date', '>=', $from)
            ->whereDate('transaction_date', '<=', $to)
            ->with('animal:id,tag_number,name')
            ->selectRaw('animal_id, SUM(amount) as total_cost, COUNT(*) as entries')
            ->groupBy('animal_id')
            ->orderByDesc('total_cost')
            ->get();

        return [
            'summary' => [
                'animals_count' => $rows->count(),
                'total_medical_cost' => round((float) $rows->sum('total_cost'), 2),
            ],
            'rows' => $rows,
        ];
    }

    private function feedExpenses(int $farmId, string $from, string $to): array
    {
        $rows = FinancialTransaction::where('farm_id', $farmId)
            ->where('type', 'expense')
            ->where('category', 'feed')
            ->whereDate('transaction_date', '>=', $from)
            ->whereDate('transaction_date', '<=', $to)
            ->orderByDesc('transaction_date')
            ->get();

        return [
            'summary' => [
                'entries' => $rows->count(),
                'total_feed_expenses' => round((float) $rows->sum('amount'), 2),
            ],
            'rows' => $rows,
        ];
    }

    private function doctorVaccinationExpenses(int $farmId, string $from, string $to): array
    {
        $rows = FinancialTransaction::where('farm_id', $farmId)
            ->where('type', 'expense')
            ->whereIn('category', ['doctor_fees', 'vaccines'])
            ->whereDate('transaction_date', '>=', $from)
            ->whereDate('transaction_date', '<=', $to)
            ->with('animal:id,tag_number,name')
            ->orderByDesc('transaction_date')
            ->get();

        return [
            'summary' => [
                'doctor_fees' => round((float) $rows->where('category', 'doctor_fees')->sum('amount'), 2),
                'vaccination_cost' => round((float) $rows->where('category', 'vaccines')->sum('amount'), 2),
                'total' => round((float) $rows->sum('amount'), 2),
            ],
            'rows' => $rows,
        ];
    }

    private function profitLoss(int $farmId, string $from, string $to): array
    {
        $rows = FinancialTransaction::where('farm_id', $farmId)
            ->whereDate('transaction_date', '>=', $from)
            ->whereDate('transaction_date', '<=', $to)
            ->selectRaw('type, category, SUM(amount) as total')
            ->groupBy('type', 'category')
            ->orderByDesc('total')
            ->get();

        $income = round((float) $rows->where('type', 'income')->sum('total'), 2);
        $expenses = round((float) $rows->where('type', 'expense')->sum('total'), 2);

        return [
            'summary' => [
                'total_income' => $income,
                'total_expenses' => $expenses,
                'net_profit' => round($income - $expenses, 2),
            ],
            'rows' => $rows,
        ];
    }
}
