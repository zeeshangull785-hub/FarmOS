<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\Animal;
use App\Models\Farm;
use App\Models\InventoryItem;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class V1OperationsTest extends TestCase
{
    use RefreshDatabase;

    private function authHeaders(User $user): array
    {
        $res = $this->postJson('/api/v1/auth/login', [
            'login' => $user->username,
            'password' => 'secret-pass',
        ])->assertOk();

        return ['Authorization' => 'Bearer '.$res->json('data.token')];
    }

    private function makeFarmAndUser(string $role = 'admin', string $username = null, ?Farm $farm = null): array
    {
        $farm ??= Farm::create(['name' => 'Farm '.uniqid()]);
        $username ??= $role.uniqid();
        $user = User::create([
            'name' => $username,
            'username' => $username,
            'email' => "$username@t.test",
            'password' => 'secret-pass',
            'role' => $role,
            'is_active' => true,
            'farm_id' => $farm->id,
        ]);

        return [$farm, $user];
    }

    public function test_animals_crud_unique_tag_history_and_farm_isolation(): void
    {
        [$farm1, $admin] = $this->makeFarmAndUser('admin', 'a1');
        $h1 = $this->authHeaders($admin);

        // Create animal
        $created = $this->postJson('/api/v1/animals', [
            'tag_number' => 'C001',
            'name' => 'Gauri',
            'breed' => 'Sahiwal',
            'gender' => 'female',
            'purchase_price' => 250000,
        ], $h1)->assertStatus(201);

        $animalId = $created->json('data.id');

        // Duplicate tag in same farm rejected
        $this->postJson('/api/v1/animals', [
            'tag_number' => 'C001',
            'breed' => 'Holstein',
            'gender' => 'female',
        ], $h1)->assertStatus(422);

        // Update status preserves record and writes audit log
        $this->putJson("/api/v1/animals/{$animalId}", ['status' => 'sold'], $h1)
            ->assertOk()
            ->assertJsonPath('data.status', 'sold');

        $this->assertTrue(ActivityLog::where('module', 'animals')->where('action', 'update')->exists());

        // Search and filter
        $this->getJson('/api/v1/animals?search=Sahiwal&status=sold', $h1)
            ->assertOk()
            ->assertJsonPath('data.meta.total', 1);

        // History endpoint works
        $this->getJson("/api/v1/animals/{$animalId}/history", $h1)
            ->assertOk()
            ->assertJsonPath('data.animal.tag_number', 'C001');

        // Another farm cannot access this animal
        [$farm2, $staff2] = $this->makeFarmAndUser('staff', 's2');
        $staff2->permissions()->create(['permission' => 'animals.read']);
        $h2 = $this->authHeaders($staff2);

        $this->getJson("/api/v1/animals/{$animalId}", $h2)->assertStatus(404);
        $this->getJson('/api/v1/animals', $h2)->assertOk()->assertJsonPath('data.meta.total', 0);
    }

    public function test_milk_production_totals_and_audited_edit(): void
    {
        [, $admin] = $this->makeFarmAndUser('admin', 'a1');
        $h = $this->authHeaders($admin);

        $animalId = $this->postJson('/api/v1/animals', [
            'tag_number' => 'C002',
            'breed' => 'Holstein',
            'gender' => 'female',
        ], $h)->json('data.id');

        $today = now()->toDateString();

        $m1 = $this->postJson('/api/v1/milk-productions', [
            'animal_id' => $animalId,
            'production_date' => $today,
            'period' => 'morning',
            'quantity' => 14.5,
        ], $h)->assertStatus(201);

        $this->postJson('/api/v1/milk-productions', [
            'animal_id' => $animalId,
            'production_date' => $today,
            'period' => 'evening',
            'quantity' => 11.25,
        ], $h)->assertStatus(201);

        $this->getJson("/api/v1/milk-productions?from={$today}&to={$today}", $h)
            ->assertOk()
            ->assertJsonPath('data.summary.total_quantity', 25.75);

        // Edit with audit
        $id = $m1->json('data.id');
        $this->putJson("/api/v1/milk-productions/{$id}", ['quantity' => 15], $h)
            ->assertOk()
            ->assertJsonPath('data.quantity', '15.000');

        $this->assertTrue(ActivityLog::where('module', 'milk_productions')->where('action', 'update')->exists());
    }

    public function test_customers_and_milk_sales_payment_states(): void
    {
        [, $admin] = $this->makeFarmAndUser('admin', 'a1');
        $h = $this->authHeaders($admin);

        $custId = $this->postJson('/api/v1/customers', [
            'name' => 'Dairy Shop',
            'phone' => '03001234567',
        ], $h)->assertStatus(201)->json('data.id');

        $today = now()->toDateString();

        // Outstanding sale
        $sale = $this->postJson('/api/v1/milk-sales', [
            'customer_id' => $custId,
            'sale_date' => $today,
            'quantity' => 20,
            'unit_price' => 220,
            'paid_amount' => 0,
        ], $h)->assertStatus(201);

        $saleId = $sale->json('data.id');
        $this->assertSame('outstanding', $sale->json('data.payment_status'));
        $this->assertSame('4400.00', $sale->json('data.total_amount'));

        // Partial payment
        $this->putJson("/api/v1/milk-sales/{$saleId}", ['paid_amount' => 2000, 'payment_method' => 'cash', 'edit_reason' => 'Cash payment collected'], $h)
            ->assertOk()
            ->assertJsonPath('data.payment_status', 'partial');

        // Overpayment rejected
        $this->putJson("/api/v1/milk-sales/{$saleId}", ['paid_amount' => 5000, 'edit_reason' => 'Overpayment test'], $h)->assertStatus(422);

        // Customer list reflects outstanding balance (4400 - 2000 = 2400)
        $this->getJson('/api/v1/customers', $h)
            ->assertOk()
            ->assertJsonPath('data.items.0.outstanding_balance', 2400);

        // Full payment
        $this->putJson("/api/v1/milk-sales/{$saleId}", ['paid_amount' => 4400, 'edit_reason' => 'Remaining balance paid'], $h)
            ->assertOk()
            ->assertJsonPath('data.payment_status', 'paid');
    }

    public function test_feed_purchase_consumption_idempotency_and_negative_stock_block(): void
    {
        [, $admin] = $this->makeFarmAndUser('admin', 'a1');
        $h = $this->authHeaders($admin);

        $ft = $this->postJson('/api/v1/feed-types', [
            'name' => 'Wanda Gold',
            'category' => 'wanda',
            'unit' => 'kg',
            'low_stock_threshold' => 25,
            'initial_quantity' => 0,
            'initial_unit_cost' => 80,
        ], $h)->assertStatus(201);

        $feedTypeId = $ft->json('data.id');
        $itemId = $ft->json('data.inventory_item_id');
        $today = now()->toDateString();

        // Purchase 100 kg with Idempotency-Key
        $idemHeader = $h + ['Idempotency-Key' => 'purchase-1'];
        $this->postJson('/api/v1/feed-purchases', [
            'feed_type_id' => $feedTypeId,
            'supplier_name' => 'Agri Mill',
            'purchase_date' => $today,
            'quantity' => 100,
            'unit_cost' => 120,
        ], $idemHeader)->assertStatus(201);

        // Retry same Idempotency-Key must NOT double stock
        $this->postJson('/api/v1/feed-purchases', [
            'feed_type_id' => $feedTypeId,
            'supplier_name' => 'Agri Mill',
            'purchase_date' => $today,
            'quantity' => 100,
            'unit_cost' => 120,
        ], $idemHeader)->assertOk();

        $this->assertEquals(100.0, (float) InventoryItem::find($itemId)->current_stock);
        $this->assertSame(1, StockMovement::where('inventory_item_id', $itemId)->count());

        // Consuming more than 100 kg is blocked
        $this->postJson('/api/v1/feed-consumptions', [
            'feed_type_id' => $feedTypeId,
            'consumption_date' => $today,
            'quantity' => 150,
        ], $h)->assertStatus(422)->assertJsonPath('code', 'INSUFFICIENT_STOCK');

        // Consume 80 kg -> remaining 20 kg (below threshold 25 -> shows in low_stock)
        $this->postJson('/api/v1/feed-consumptions', [
            'feed_type_id' => $feedTypeId,
            'consumption_date' => $today,
            'quantity' => 80,
        ], $h + ['Idempotency-Key' => 'consume-1'])->assertStatus(201);

        $this->assertEquals(20.0, (float) InventoryItem::find($itemId)->current_stock);

        $this->getJson('/api/v1/inventory-items?low_stock=1', $h)
            ->assertOk()
            ->assertJsonPath('data.meta.total', 1);
    }

    public function test_dashboard_aggregates_live_farm_data_and_staff_permissions_enforced(): void
    {
        [$farm, $admin] = $this->makeFarmAndUser('admin', 'a1');
        $h = $this->authHeaders($admin);
        $today = now()->toDateString();

        $animalId = $this->postJson('/api/v1/animals', [
            'tag_number' => 'C010', 'breed' => 'Jersey', 'gender' => 'female',
        ], $h)->json('data.id');

        $this->postJson('/api/v1/milk-productions', [
            'animal_id' => $animalId, 'production_date' => $today, 'period' => 'morning', 'quantity' => 12,
        ], $h)->assertStatus(201);

        $this->postJson('/api/v1/milk-sales', [
            'sale_date' => $today, 'quantity' => 10, 'unit_price' => 200, 'paid_amount' => 1500,
        ], $h)->assertStatus(201);

        $this->getJson('/api/v1/dashboard', $h)
            ->assertOk()
            ->assertJsonPath('data.total_animals', 1)
            ->assertJsonPath('data.animal_breakdown.active', 1)
            ->assertJsonPath('data.today_milk_liters', 12)
            ->assertJsonPath('data.today_sales_amount', 2000)
            ->assertJsonPath('data.today_cash_received', 1500)
            ->assertJsonPath('data.month_net_profit', 2000)
            ->assertJsonPath('data.outstanding_sales_amount', 500)
            ->assertJsonStructure(['data' => ['recent_activities', 'low_stock_items', 'milk_trend_7d']]);

        // Staff without animals.write cannot create animals
        [, $staff] = $this->makeFarmAndUser('staff', 's1', $farm);
        $staff->permissions()->create(['permission' => 'animals.read']);
        $hs = $this->authHeaders($staff);

        $this->getJson('/api/v1/animals', $hs)->assertOk();
        $this->postJson('/api/v1/animals', [
            'tag_number' => 'C011', 'breed' => 'Jersey', 'gender' => 'female',
        ], $hs)->assertStatus(403);
    }
}
