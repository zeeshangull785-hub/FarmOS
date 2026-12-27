<?php

namespace Tests\Feature;

use App\Models\Farm;
use App\Models\FinancialTransaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class V1FinanceAndReportsTest extends TestCase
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

    private function makeFarmAndUser(string $role = 'admin', ?string $username = null, ?Farm $farm = null): array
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

    public function test_auto_linked_finance_entries_duplicate_prevention_and_pnl(): void
    {
        [$farm, $admin] = $this->makeFarmAndUser('admin', 'fin_adm');
        $h = $this->authHeaders($admin);
        $today = now()->toDateString();

        $animalId = $this->postJson('/api/v1/animals', [
            'tag_number' => 'F001',
            'breed' => 'Sahiwal',
            'gender' => 'female',
        ], $h)->assertStatus(201)->json('data.id');

        // 1. Milk sale auto-creates income = 2000
        $saleId = $this->postJson('/api/v1/milk-sales', [
            'sale_date' => $today,
            'quantity' => 10,
            'unit_price' => 200,
            'paid_amount' => 1000,
        ], $h)->assertStatus(201)->json('data.id');

        // Updating payment on milk sale updates existing transaction, NEVER creates a duplicate
        $this->putJson("/api/v1/milk-sales/{$saleId}", ['paid_amount' => 2000, 'edit_reason' => 'Partial payment collected'], $h)->assertOk();
        $this->assertEquals(1, FinancialTransaction::where('source_type', 'milk_sale')->where('source_id', $saleId)->count());
        $this->assertEquals('paid', FinancialTransaction::where('source_type', 'milk_sale')->where('source_id', $saleId)->first()->payment_status);

        // 2. Feed purchase auto-creates expense = 500
        $ftId = $this->postJson('/api/v1/feed-types', [
            'name' => 'Wanda',
            'category' => 'wanda',
            'unit' => 'kg',
            'low_stock_threshold' => 10,
            'initial_quantity' => 0,
            'initial_unit_cost' => 50,
        ], $h)->assertStatus(201)->json('data.id');

        $this->postJson('/api/v1/feed-purchases', [
            'feed_type_id' => $ftId,
            'purchase_date' => $today,
            'quantity' => 10,
            'unit_cost' => 50,
        ], $h)->assertStatus(201);

        // 3. Doctor visit fee auto-creates expense = 300
        $this->postJson('/api/v1/doctor-visits', [
            'animal_id' => $animalId,
            'visit_date' => $today,
            'reason' => 'Checkup',
            'service_fee' => 300,
        ], $h)->assertStatus(201);

        // 4. Vaccination auto-creates expense = 200
        $this->postJson('/api/v1/vaccinations', [
            'animal_id' => $animalId,
            'vaccine_name' => 'FMD',
            'vaccination_date' => $today,
            'cost' => 200,
            'next_due_date' => now()->addDays(5)->toDateString(),
        ], $h)->assertStatus(201);

        // 5. Manual transaction with idempotency key does not duplicate on retry
        $this->postJson('/api/v1/finance/transactions', [
            'type' => 'expense',
            'category' => 'operating',
            'transaction_date' => $today,
            'amount' => 100,
            'description' => 'Electricity',
            'idempotency_key' => 'elec-1',
        ], $h)->assertStatus(201);

        $this->postJson('/api/v1/finance/transactions', [
            'type' => 'expense',
            'category' => 'operating',
            'transaction_date' => $today,
            'amount' => 100,
            'idempotency_key' => 'elec-1',
        ], $h)->assertOk();

        // Income = 2000, Expenses = 500 + 300 + 200 + 100 = 1100, Net = 900
        $this->getJson('/api/v1/finance/summary', $h)
            ->assertOk()
            ->assertJsonPath('data.total_income', 2000)
            ->assertJsonPath('data.total_expenses', 1100)
            ->assertJsonPath('data.net_profit', 900);
    }

    public function test_all_16_v1_reports_and_reminders_notifications(): void
    {
        [$farm, $admin] = $this->makeFarmAndUser('admin', 'rep_adm');
        $h = $this->authHeaders($admin);

        $animalId = $this->postJson('/api/v1/animals', [
            'tag_number' => 'R001',
            'breed' => 'Holstein',
            'gender' => 'female',
        ], $h)->assertStatus(201)->json('data.id');

        $this->postJson('/api/v1/vaccinations', [
            'animal_id' => $animalId,
            'vaccine_name' => 'HS',
            'vaccination_date' => now()->toDateString(),
            'next_due_date' => now()->addDays(3)->toDateString(),
            'cost' => 150,
        ], $h)->assertStatus(201);

        // Verify catalog lists all 16 V1 reports and every single report responds 200
        $catalog = $this->getJson('/api/v1/reports', $h)->assertOk()->json('data');
        $this->assertCount(16, $catalog);

        foreach ($catalog as $rep) {
            $this->getJson("/api/v1/reports/{$rep['key']}", $h)
                ->assertOk()
                ->assertJsonPath('data.key', $rep['key']);
        }

        // Reminders & notifications auto-sync without duplicates
        $this->getJson('/api/v1/reminders', $h)
            ->assertOk()
            ->assertJsonPath('data.meta.total', 1);

        $notifs = $this->getJson('/api/v1/notifications', $h)->assertOk();
        $this->assertEquals(1, $notifs->json('data.summary.unread_count'));

        $this->postJson('/api/v1/notifications/read-all', [], $h)->assertOk();
        $this->getJson('/api/v1/notifications', $h)
            ->assertOk()
            ->assertJsonPath('data.summary.unread_count', 0);

        $this->postJson('/api/v1/device-tokens', ['token' => 'fcm-test-token-123', 'platform' => 'android'], $h)
            ->assertStatus(201);
    }

    public function test_admin_user_management_permissions_and_revocation(): void
    {
        [$farm, $admin] = $this->makeFarmAndUser('admin', 'usr_adm');
        $adminH = $this->authHeaders($admin);

        // Create a Staff account with finance.read
        $staffId = $this->postJson('/api/v1/admin/users', [
            'name' => 'Bilal Staff',
            'username' => 'bilal_staff',
            'email' => 'bilal@t.test',
            'password' => 'secret-pass',
            'role' => 'staff',
            'permissions' => ['finance.read'],
        ], $adminH)->assertStatus(201)->json('data.id');

        $staff = User::find($staffId);
        $staffH = $this->authHeaders($staff);

        // Staff can read finance, CANNOT access /admin/users
        $this->getJson('/api/v1/finance/summary', $staffH)->assertOk();
        $this->getJson('/api/v1/admin/users', $staffH)->assertStatus(403);

        // Admin revokes finance.read -> Staff gets 403
        $this->putJson("/api/v1/admin/users/{$staffId}/permissions", ['permissions' => []], $adminH)->assertOk();
        $this->getJson('/api/v1/finance/summary', $staffH)->assertStatus(403);

        // Admin disables Staff -> existing token immediately revoked (401)
        $this->putJson("/api/v1/admin/users/{$staffId}/status", ['is_active' => false], $adminH)->assertOk();
        $this->getJson('/api/v1/auth/me', $staffH)->assertStatus(401);

        // Activity logs accessible to Admin
        $this->getJson('/api/v1/admin/activity-logs', $adminH)->assertOk();
    }
}
