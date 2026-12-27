<?php

namespace Database\Seeders;

use App\Models\Animal;
use App\Models\Customer;
use App\Models\Farm;
use App\Models\FeedConsumption;
use App\Models\FeedPurchase;
use App\Models\FeedType;
use App\Models\FinancialTransaction;
use App\Models\InventoryItem;
use App\Models\MilkProduction;
use App\Models\MilkSale;
use Illuminate\Database\Seeder;

class FarmDemoSeeder extends Seeder
{
    public function run(): void
    {
        $farm = Farm::first() ?? Farm::create(['name' => 'Green Valley Dairy Farm']);
        $today = now()->toDateString();

        // 1. Active + Sold Animals with Purchase & Sale pricing
        $a1 = Animal::firstOrCreate(
            ['farm_id' => $farm->id, 'tag_number' => 'C001'],
            [
                'name' => 'Gauri',
                'breed' => 'Sahiwal',
                'gender' => 'female',
                'purchase_date' => now()->subMonths(10)->toDateString(),
                'purchase_price' => 240000,
                'status' => 'active',
            ]
        );
        $a2 = Animal::firstOrCreate(
            ['farm_id' => $farm->id, 'tag_number' => 'C002'],
            [
                'name' => 'Laila',
                'breed' => 'Holstein Friesian',
                'gender' => 'female',
                'purchase_date' => now()->subMonths(8)->toDateString(),
                'purchase_price' => 320000,
                'status' => 'active',
            ]
        );
        $a3 = Animal::firstOrCreate(
            ['farm_id' => $farm->id, 'tag_number' => 'C003'],
            [
                'name' => 'Moti',
                'breed' => 'Jersey',
                'gender' => 'female',
                'purchase_date' => now()->subMonths(6)->toDateString(),
                'purchase_price' => 210000,
                'status' => 'active',
            ]
        );
        $soldAnimal = Animal::updateOrCreate(
            ['farm_id' => $farm->id, 'tag_number' => 'S105'],
            [
                'name' => 'Sultan',
                'breed' => 'Sahiwal Bull',
                'gender' => 'male',
                'purchase_date' => now()->subMonths(12)->toDateString(),
                'purchase_price' => 180000,
                'sale_date' => now()->subDays(2)->toDateString(),
                'sale_price' => 265000,
                'buyer_name' => 'Chaudhary Livestock Traders',
                'sale_notes' => 'Sold in healthy condition, full payment received.',
                'status' => 'sold',
            ]
        );

        // Link animal sale income idempotently
        FinancialTransaction::firstOrCreate(
            ['farm_id' => $farm->id, 'source_type' => 'animal_sale', 'source_id' => $soldAnimal->id],
            [
                'type' => 'income',
                'category' => 'animal_sales',
                'transaction_date' => $soldAnimal->sale_date,
                'amount' => 265000,
                'paid_amount' => 265000,
                'payment_status' => 'paid',
                'payment_method' => 'bank',
                'description' => 'Animal sale: #S105 to Chaudhary Livestock Traders',
                'animal_id' => $soldAnimal->id,
            ]
        );

        // 2. 7 Days of Milk Production
        if (MilkProduction::where('farm_id', $farm->id)->count() < 6) {
            foreach (range(6, 0) as $daysAgo) {
                $d = now()->subDays($daysAgo)->toDateString();
                MilkProduction::firstOrCreate(
                    ['farm_id' => $farm->id, 'animal_id' => $a1->id, 'production_date' => $d, 'period' => 'morning'],
                    ['quantity' => 9.5 + ($daysAgo % 3), 'unit' => 'L']
                );
                MilkProduction::firstOrCreate(
                    ['farm_id' => $farm->id, 'animal_id' => $a2->id, 'production_date' => $d, 'period' => 'morning'],
                    ['quantity' => 13.0 + ($daysAgo % 2), 'unit' => 'L']
                );
                MilkProduction::firstOrCreate(
                    ['farm_id' => $farm->id, 'animal_id' => $a3->id, 'production_date' => $d, 'period' => 'evening'],
                    ['quantity' => 8.0, 'unit' => 'L']
                );
            }
        }

        // 3. Customers & Milk Sales
        $cust1 = Customer::firstOrCreate(
            ['farm_id' => $farm->id, 'name' => 'Bismillah Dairy Shop'],
            ['phone' => '0300-0000002', 'address' => 'Main Market', 'is_active' => true]
        );
        $cust2 = Customer::firstOrCreate(
            ['farm_id' => $farm->id, 'name' => 'Royal Hotel & Cafe'],
            ['phone' => '0300-0000003', 'address' => 'GT Road', 'is_active' => true]
        );

        if (MilkSale::where('farm_id', $farm->id)->count() === 0) {
            $s1 = MilkSale::create([
                'farm_id' => $farm->id,
                'customer_id' => $cust1->id,
                'sale_date' => $today,
                'quantity' => 25,
                'unit' => 'L',
                'unit_price' => 220,
                'total_amount' => 5500,
                'paid_amount' => 5500,
                'payment_status' => 'paid',
                'payment_method' => 'cash',
                'payment_date' => $today,
            ]);
            FinancialTransaction::firstOrCreate(
                ['farm_id' => $farm->id, 'source_type' => 'milk_sale', 'source_id' => $s1->id],
                ['type' => 'income', 'category' => 'milk_sales', 'transaction_date' => $today, 'amount' => 5500, 'paid_amount' => 5500, 'payment_status' => 'paid', 'description' => 'Milk sale (25 L)']
            );

            $s2 = MilkSale::create([
                'farm_id' => $farm->id,
                'customer_id' => $cust2->id,
                'sale_date' => $today,
                'quantity' => 15,
                'unit' => 'L',
                'unit_price' => 220,
                'total_amount' => 3300,
                'paid_amount' => 2000,
                'payment_status' => 'partial',
                'payment_method' => 'easypaisa',
                'payment_date' => $today,
            ]);
            FinancialTransaction::firstOrCreate(
                ['farm_id' => $farm->id, 'source_type' => 'milk_sale', 'source_id' => $s2->id],
                ['type' => 'income', 'category' => 'milk_sales', 'transaction_date' => $today, 'amount' => 3300, 'paid_amount' => 2000, 'payment_status' => 'partial', 'description' => 'Milk sale (15 L)']
            );
        }

        // 4. Feed Types, Stock & Consumption
        $wandaInv = InventoryItem::firstOrCreate(
            ['farm_id' => $farm->id, 'name' => 'Premium Wanda', 'category' => 'feed'],
            ['unit' => 'kg', 'current_stock' => 250, 'low_stock_threshold' => 50]
        );
        $wanda = FeedType::firstOrCreate(
            ['farm_id' => $farm->id, 'name' => 'Premium Wanda'],
            ['inventory_item_id' => $wandaInv->id, 'category' => 'wanda', 'unit' => 'kg']
        );
        $fodderInv = InventoryItem::firstOrCreate(
            ['farm_id' => $farm->id, 'name' => 'Green Chara', 'category' => 'feed'],
            ['unit' => 'kg', 'current_stock' => 420, 'low_stock_threshold' => 80]
        );
        $fodder = FeedType::firstOrCreate(
            ['farm_id' => $farm->id, 'name' => 'Green Chara'],
            ['inventory_item_id' => $fodderInv->id, 'category' => 'green_fodder', 'unit' => 'kg']
        );

        if (FeedPurchase::where('farm_id', $farm->id)->count() === 0) {
            $fp = FeedPurchase::create([
                'farm_id' => $farm->id,
                'feed_type_id' => $wanda->id,
                'supplier_name' => 'Kisan Agro Mills',
                'purchase_date' => $today,
                'quantity' => 100,
                'unit' => 'kg',
                'unit_cost' => 95,
                'total_cost' => 9500,
            ]);
            FinancialTransaction::firstOrCreate(
                ['farm_id' => $farm->id, 'source_type' => 'feed_purchase', 'source_id' => $fp->id],
                ['type' => 'expense', 'category' => 'feed', 'transaction_date' => $today, 'amount' => 9500, 'paid_amount' => 9500, 'payment_status' => 'paid', 'description' => 'Feed purchase: Premium Wanda (100 kg)']
            );
        }

        if (FeedConsumption::where('farm_id', $farm->id)->count() === 0) {
            FeedConsumption::create([
                'farm_id' => $farm->id,
                'feed_type_id' => $fodder->id,
                'animal_id' => $a1->id,
                'consumption_date' => $today,
                'quantity' => 35,
                'unit' => 'kg',
            ]);
        }
    }
}
