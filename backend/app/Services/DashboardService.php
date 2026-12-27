<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\BreedingRecord;
use App\Models\DoctorVisit;
use App\Models\InventoryItem;
use App\Models\MedicineUsage;
use App\Models\MilkProduction;
use App\Models\VaccinationRecord;
use Illuminate\Support\Facades\DB;

class DashboardService
{
    public function overview(int $farmId): array
    {
        $today = now()->toDateString();
        $monthStart = now()->startOfMonth()->toDateString();
        $in14Days = now()->addDays(14)->toDateString();
        $in30Days = now()->addDays(30)->toDateString();

        $stats = DB::selectOne(
            'SELECT
                (SELECT COUNT(*) FROM animals WHERE farm_id = ?) AS total_animals,
                (SELECT COUNT(*) FROM animals WHERE farm_id = ? AND status = ?) AS active_animals,
                (SELECT COUNT(*) FROM animals WHERE farm_id = ? AND status = ?) AS sold_animals,
                (SELECT COUNT(*) FROM animals WHERE farm_id = ? AND status = ?) AS deceased_animals,
                (SELECT COUNT(*) FROM animals WHERE farm_id = ? AND status = ?) AS inactive_animals,
                (SELECT COALESCE(SUM(quantity), 0) FROM milk_productions WHERE farm_id = ? AND production_date = ?) AS today_milk_liters,
                (SELECT COALESCE(SUM(quantity), 0) FROM milk_productions WHERE farm_id = ? AND production_date >= ?) AS month_milk_liters,
                (SELECT COALESCE(SUM(total_amount), 0) FROM milk_sales WHERE farm_id = ? AND sale_date = ?) AS today_sales_amount,
                (SELECT COALESCE(SUM(paid_amount), 0) FROM milk_sales WHERE farm_id = ? AND sale_date = ?) AS today_cash_received,
                (SELECT COALESCE(SUM(total_amount), 0) FROM milk_sales WHERE farm_id = ? AND sale_date >= ?) AS month_sales_amount,
                (SELECT COALESCE(SUM(paid_amount), 0) FROM milk_sales WHERE farm_id = ? AND sale_date >= ?) AS month_cash_received,
                (SELECT COALESCE(SUM(amount), 0) FROM financial_transactions WHERE farm_id = ? AND type = ? AND transaction_date = ?) AS today_expenses_amount,
                (SELECT COALESCE(SUM(amount), 0) FROM financial_transactions WHERE farm_id = ? AND type = ? AND transaction_date >= ?) AS month_expenses_amount,
                (SELECT COALESCE(SUM(amount), 0) FROM financial_transactions WHERE farm_id = ? AND type = ? AND transaction_date = ?) AS today_income_amount,
                (SELECT COALESCE(SUM(amount), 0) FROM financial_transactions WHERE farm_id = ? AND type = ? AND transaction_date >= ?) AS month_income_amount,
                (SELECT COUNT(*) FROM farm_notifications WHERE farm_id = ? AND read_at IS NULL) AS unread_notifications_count,
                (SELECT COALESCE(SUM(quantity), 0) FROM feed_consumptions WHERE farm_id = ? AND consumption_date = ?) AS today_feed_consumed_kg,
                (SELECT COALESCE(SUM(current_stock), 0) FROM inventory_items WHERE farm_id = ? AND category = ?) AS total_feed_stock_kg,
                (SELECT COUNT(*) FROM inventory_items WHERE farm_id = ? AND low_stock_threshold IS NOT NULL AND current_stock <= low_stock_threshold) AS low_stock_count,
                (SELECT COALESCE(SUM(total_amount - paid_amount), 0) FROM milk_sales WHERE farm_id = ?) AS outstanding_sales_amount,
                (SELECT COUNT(*) FROM customers WHERE farm_id = ? AND is_active = ?) AS total_customers,
                (SELECT COUNT(*) FROM medicine_usages WHERE farm_id = ? AND withdrawal_ends_at IS NOT NULL AND withdrawal_ends_at >= ?) AS active_withdrawal_count,
                (SELECT COUNT(*) FROM animal_health_records WHERE farm_id = ? AND status IN (?, ?)) AS active_health_issues_count,
                (SELECT COUNT(*) FROM vaccination_records WHERE farm_id = ? AND next_due_date IS NOT NULL AND next_due_date < ?) AS overdue_vaccinations_count,
                (SELECT COUNT(*) FROM vaccination_records WHERE farm_id = ? AND next_due_date IS NOT NULL AND next_due_date >= ? AND next_due_date <= ?) AS upcoming_vaccinations_count,
                (SELECT COUNT(*) FROM doctor_visits WHERE farm_id = ? AND follow_up_date IS NOT NULL AND follow_up_date >= ? AND follow_up_date <= ?) AS upcoming_follow_ups_count,
                (SELECT COUNT(*) FROM breeding_records WHERE farm_id = ? AND pregnancy_status = ?) AS pregnant_animals_count,
                (SELECT COUNT(*) FROM breeding_records WHERE farm_id = ? AND pregnancy_status = ? AND expected_calving_date IS NOT NULL AND expected_calving_date >= ? AND expected_calving_date <= ?) AS upcoming_calvings_count',
            [
                $farmId,
                $farmId, 'active',
                $farmId, 'sold',
                $farmId, 'deceased',
                $farmId, 'inactive',
                $farmId, $today,
                $farmId, $monthStart,
                $farmId, $today,
                $farmId, $today,
                $farmId, $monthStart,
                $farmId, $monthStart,
                $farmId, 'expense', $today,
                $farmId, 'expense', $monthStart,
                $farmId, 'income', $today,
                $farmId, 'income', $monthStart,
                $farmId,
                $farmId, $today,
                $farmId, 'feed',
                $farmId,
                $farmId,
                $farmId, true,
                $farmId, $today,
                $farmId, 'active', 'recovering',
                $farmId, $today,
                $farmId, $today, $in14Days,
                $farmId, $today, $in14Days,
                $farmId, 'pregnant',
                $farmId, 'pregnant', $today, $in30Days,
            ]
        );

        $monthIncome = round(max((float) $stats->month_sales_amount, (float) $stats->month_income_amount), 2);
        $monthSales = round((float) $stats->month_sales_amount, 2);
        $monthExpenses = round((float) $stats->month_expenses_amount, 2);

        $start = now()->subDays(6)->toDateString();
        $rows = MilkProduction::where('farm_id', $farmId)
            ->whereDate('production_date', '>=', $start)
            ->selectRaw('production_date, SUM(quantity) as total')
            ->groupBy('production_date')
            ->pluck('total', 'production_date');

        $trend = [];
        for ($i = 6; $i >= 0; $i--) {
            $d = now()->subDays($i)->toDateString();
            $trend[] = [
                'date' => $d,
                'label' => now()->subDays($i)->format('D'),
                'liters' => round((float) ($rows[$d] ?? 0), 3),
            ];
        }

        $lowStockItems = InventoryItem::where('farm_id', $farmId)
            ->whereNotNull('low_stock_threshold')
            ->whereColumn('current_stock', '<=', 'low_stock_threshold')
            ->orderBy('current_stock')
            ->limit(5)
            ->get(['id', 'name', 'category', 'current_stock', 'low_stock_threshold', 'unit']);

        $recentActivities = ActivityLog::where('farm_id', $farmId)
            ->with('user:id,name,username')
            ->orderByDesc('id')
            ->limit(6)
            ->get(['id', 'user_id', 'action', 'module', 'subject_id', 'created_at'])
            ->map(fn ($log) => [
                'id' => $log->id,
                'action' => $log->action,
                'module' => $log->module,
                'subject_id' => $log->subject_id,
                'actor' => $log->user?->name ?? 'System',
                'created_at' => $log->created_at?->toIso8601String(),
            ]);

        $activeWithdrawals = MedicineUsage::where('farm_id', $farmId)
            ->whereNotNull('withdrawal_ends_at')
            ->whereDate('withdrawal_ends_at', '>=', $today)
            ->with(['animal:id,tag_number,name', 'medicine:id,name'])
            ->orderBy('withdrawal_ends_at')
            ->limit(5)
            ->get(['id', 'animal_id', 'medicine_id', 'withdrawal_days', 'withdrawal_ends_at', 'withdrawal_notes']);

        $recentDoctorVisits = DoctorVisit::where('farm_id', $farmId)
            ->with(['doctor:id,name,specialty', 'animal:id,tag_number,name'])
            ->orderByDesc('visit_date')
            ->orderByDesc('id')
            ->limit(5)
            ->get(['id', 'doctor_id', 'animal_id', 'visit_date', 'reason', 'diagnosis', 'follow_up_date', 'status']);

        $upcomingVaccinations = VaccinationRecord::where('farm_id', $farmId)
            ->whereNotNull('next_due_date')
            ->whereDate('next_due_date', '<=', $in14Days)
            ->with('animal:id,tag_number,name')
            ->orderBy('next_due_date')
            ->limit(5)
            ->get(['id', 'animal_id', 'vaccine_name', 'next_due_date', 'status']);

        $upcomingCalvings = BreedingRecord::where('farm_id', $farmId)
            ->where('pregnancy_status', 'pregnant')
            ->whereNotNull('expected_calving_date')
            ->with('animal:id,tag_number,name')
            ->orderBy('expected_calving_date')
            ->limit(5)
            ->get(['id', 'animal_id', 'breeding_date', 'expected_calving_date', 'sire_details']);

        return [
            'total_animals' => (int) $stats->total_animals,
            'active_animals' => (int) $stats->active_animals,
            'animal_breakdown' => [
                'active' => (int) $stats->active_animals,
                'sold' => (int) $stats->sold_animals,
                'deceased' => (int) $stats->deceased_animals,
                'inactive' => (int) $stats->inactive_animals,
            ],
            'today_milk_liters' => round((float) $stats->today_milk_liters, 3),
            'month_milk_liters' => round((float) $stats->month_milk_liters, 3),
            'today_sales_amount' => round((float) $stats->today_sales_amount, 2),
            'today_cash_received' => round((float) $stats->today_cash_received, 2),
            'month_sales_amount' => $monthSales,
            'month_cash_received' => round((float) $stats->month_cash_received, 2),
            'today_income_amount' => round((float) $stats->today_income_amount, 2),
            'month_income_amount' => $monthIncome,
            'today_expenses_amount' => round((float) $stats->today_expenses_amount, 2),
            'month_expenses_amount' => $monthExpenses,
            'month_net_profit' => round($monthIncome - $monthExpenses, 2),
            'unread_notifications_count' => (int) $stats->unread_notifications_count,
            'today_feed_consumed_kg' => round((float) $stats->today_feed_consumed_kg, 3),
            'total_feed_stock_kg' => round((float) $stats->total_feed_stock_kg, 3),
            'low_stock_count' => (int) $stats->low_stock_count,
            'low_stock_items' => $lowStockItems,
            'outstanding_sales_amount' => round(max(0, (float) $stats->outstanding_sales_amount), 2),
            'total_customers' => (int) $stats->total_customers,
            'active_withdrawal_count' => (int) $stats->active_withdrawal_count,
            'active_withdrawals' => $activeWithdrawals,
            'active_health_issues_count' => (int) $stats->active_health_issues_count,
            'overdue_vaccinations_count' => (int) $stats->overdue_vaccinations_count,
            'upcoming_vaccinations_count' => (int) $stats->upcoming_vaccinations_count,
            'upcoming_follow_ups_count' => (int) $stats->upcoming_follow_ups_count,
            'pregnant_animals_count' => (int) $stats->pregnant_animals_count,
            'upcoming_calvings_count' => (int) $stats->upcoming_calvings_count,
            'recent_doctor_visits' => $recentDoctorVisits,
            'upcoming_vaccinations' => $upcomingVaccinations,
            'upcoming_calvings' => $upcomingCalvings,
            'milk_trend_7d' => $trend,
            'recent_activities' => $recentActivities,
        ];
    }
}
