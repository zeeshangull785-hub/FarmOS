<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\Farm;
use App\Models\InventoryItem;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class V1VeterinaryTest extends TestCase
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

    public function test_doctor_role_permissions_and_isolation(): void
    {
        [$farm, $admin] = $this->makeFarmAndUser('admin', 'adm1');
        [, $doctor] = $this->makeFarmAndUser('doctor', 'doc1', $farm);

        $adminH = $this->authHeaders($admin);
        $docH = $this->authHeaders($doctor);

        // Create animal as Admin
        $animalId = $this->postJson('/api/v1/animals', [
            'tag_number' => 'V001',
            'name' => 'Heera',
            'breed' => 'Sahiwal',
            'gender' => 'female',
        ], $adminH)->assertStatus(201)->json('data.id');

        // Doctor can read animals and record medical visits
        $this->getJson('/api/v1/animals', $docH)->assertOk()->assertJsonPath('data.meta.total', 1);
        $this->postJson('/api/v1/doctor-visits', [
            'animal_id' => $animalId,
            'visit_date' => now()->toDateString(),
            'reason' => 'Fever checkup',
            'diagnosis' => 'Mild infection',
            'service_fee' => 1500,
        ], $docH)->assertStatus(201);

        // Doctor CANNOT write animals, access milk sales, or access feed
        $this->postJson('/api/v1/animals', [
            'tag_number' => 'V002',
            'breed' => 'Jersey',
            'gender' => 'female',
        ], $docH)->assertStatus(403);
        $this->getJson('/api/v1/milk-sales', $docH)->assertStatus(403);
        $this->getJson('/api/v1/feed-types', $docH)->assertStatus(403);
    }

    public function test_medicine_stock_deduction_idempotency_and_milk_withdrawal_warning(): void
    {
        [$farm, $admin] = $this->makeFarmAndUser('admin', 'adm2');
        $h = $this->authHeaders($admin);

        $animalId = $this->postJson('/api/v1/animals', [
            'tag_number' => 'W001',
            'breed' => 'Holstein',
            'gender' => 'female',
        ], $h)->assertStatus(201)->json('data.id');

        // Create medicine with 50 ml opening stock
        $med = $this->postJson('/api/v1/medicines', [
            'name' => 'Oxytetracycline',
            'category' => 'antibiotic',
            'unit' => 'ml',
            'initial_quantity' => 50,
            'default_unit_cost' => 100,
        ], $h)->assertStatus(201)->json('data');

        $medId = $med['id'];
        $invId = $med['inventory_item_id'];
        $this->assertEquals(50.0, (float) InventoryItem::find($invId)->current_stock);

        // Record medicine usage with 5-day vet-prescribed withdrawal and idempotency key
        $today = now()->toDateString();
        $expectedEnd = now()->addDays(5)->toDateString();

        $u1 = $this->postJson('/api/v1/medicine-usages', [
            'medicine_id' => $medId,
            'animal_id' => $animalId,
            'usage_date' => $today,
            'quantity' => 10,
            'dosage' => '10 ml IM',
            'withdrawal_days' => 5,
            'withdrawal_notes' => 'Hold milk per veterinarian instructions',
            'idempotency_key' => 'med-key-1',
        ], $h)->assertStatus(201);

        $u1->assertJsonPath('data.withdrawal_ends_at', $expectedEnd);
        $u1->assertJsonPath('data.total_cost', '1000.00');
        $this->assertEquals(40.0, (float) InventoryItem::find($invId)->current_stock);

        // Retrying with same idempotency key does NOT deduct stock twice
        $this->postJson('/api/v1/medicine-usages', [
            'medicine_id' => $medId,
            'animal_id' => $animalId,
            'usage_date' => $today,
            'quantity' => 10,
            'withdrawal_days' => 5,
            'idempotency_key' => 'med-key-1',
        ], $h)->assertOk();

        $this->assertEquals(40.0, (float) InventoryItem::find($invId)->current_stock);
        $this->assertEquals(2, StockMovement::where('inventory_item_id', $invId)->count());

        // Insufficient stock rejected
        $this->postJson('/api/v1/medicine-usages', [
            'medicine_id' => $medId,
            'animal_id' => $animalId,
            'usage_date' => $today,
            'quantity' => 999,
        ], $h)->assertStatus(422);

        // Active withdrawal surfaces on /milk-withdrawals, animal history, milk production, and dashboard
        $this->getJson('/api/v1/milk-withdrawals', $h)->assertOk()->assertJsonCount(1, 'data');

        $this->getJson("/api/v1/animals/{$animalId}/history", $h)
            ->assertOk()
            ->assertJsonCount(1, 'data.active_withdrawals');

        $this->postJson('/api/v1/milk-productions', [
            'animal_id' => $animalId,
            'production_date' => $today,
            'period' => 'morning',
            'quantity' => 12.5,
        ], $h)->assertStatus(201)->assertJsonPath('data.withdrawal_warning.withdrawal_ends_at', $expectedEnd);

        $this->getJson('/api/v1/dashboard', $h)
            ->assertOk()
            ->assertJsonPath('data.active_withdrawal_count', 1);
    }

    public function test_vaccinations_health_records_and_breeding_calving_flow(): void
    {
        [$farm, $admin] = $this->makeFarmAndUser('admin', 'adm3');
        $h = $this->authHeaders($admin);

        $motherId = $this->postJson('/api/v1/animals', [
            'tag_number' => 'B001',
            'breed' => 'Sahiwal',
            'gender' => 'female',
        ], $h)->assertStatus(201)->json('data.id');

        $calfId = $this->postJson('/api/v1/animals', [
            'tag_number' => 'B002',
            'breed' => 'Sahiwal',
            'gender' => 'female',
        ], $h)->assertStatus(201)->json('data.id');

        // Health record
        $hrId = $this->postJson('/api/v1/health-records', [
            'animal_id' => $motherId,
            'recorded_date' => now()->toDateString(),
            'condition_name' => 'Mastitis',
            'symptoms' => 'Udder swelling',
            'treatment_plan' => 'Vet-prescribed course',
        ], $h)->assertStatus(201)->json('data.id');

        $this->putJson("/api/v1/health-records/{$hrId}", ['status' => 'recovered'], $h)
            ->assertOk()
            ->assertJsonPath('data.status', 'recovered');

        // Vaccination with overdue next_due_date
        $this->postJson('/api/v1/vaccinations', [
            'animal_id' => $motherId,
            'vaccine_name' => 'FMD',
            'vaccination_date' => now()->subMonths(6)->toDateString(),
            'next_due_date' => now()->subDays(2)->toDateString(),
            'cost' => 500,
        ], $h)->assertStatus(201);

        $this->getJson('/api/v1/vaccinations?due=overdue', $h)
            ->assertOk()
            ->assertJsonPath('data.meta.total', 1);

        // Breeding -> pregnancy -> calving with offspring linkage
        $brId = $this->postJson('/api/v1/breeding-records', [
            'animal_id' => $motherId,
            'breeding_date' => now()->subMonths(9)->toDateString(),
            'method' => 'ai',
            'sire_details' => 'Bull-S12',
            'pregnancy_status' => 'pregnant',
            'expected_calving_date' => now()->addDays(5)->toDateString(),
        ], $h)->assertStatus(201)->json('data.id');

        $this->getJson('/api/v1/dashboard', $h)
            ->assertOk()
            ->assertJsonPath('data.pregnant_animals_count', 1)
            ->assertJsonPath('data.overdue_vaccinations_count', 1);

        $this->putJson("/api/v1/breeding-records/{$brId}", [
            'actual_calving_date' => now()->toDateString(),
            'calving_outcome' => 'live_birth',
            'offspring_animal_id' => $calfId,
        ], $h)->assertOk()
            ->assertJsonPath('data.pregnancy_status', 'calved')
            ->assertJsonPath('data.offspring.tag_number', 'B002');

        $this->assertTrue(ActivityLog::where('module', 'breeding')->where('action', 'update')->exists());
    }
}
