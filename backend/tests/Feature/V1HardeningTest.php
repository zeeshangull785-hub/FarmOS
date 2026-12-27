<?php

namespace Tests\Feature;

use App\Models\Farm;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class V1HardeningTest extends TestCase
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

    public function test_cross_farm_isolation_across_v1_modules(): void
    {
        [$farm1, $admin1] = $this->makeFarmAndUser('admin', 'iso_a1');
        $h1 = $this->authHeaders($admin1);

        // Seed records in Farm 1
        $animalId = $this->postJson('/api/v1/animals', [
            'tag_number' => 'ISO-1',
            'breed' => 'Sahiwal',
            'gender' => 'female',
        ], $h1)->assertStatus(201)->json('data.id');

        $docId = $this->postJson('/api/v1/doctors', ['name' => 'Dr. Farm1', 'phone' => '0300-1112233'], $h1)->assertStatus(201)->json('data.id');
        $visitId = $this->postJson('/api/v1/doctor-visits', [
            'doctor_id' => $docId,
            'animal_id' => $animalId,
            'visit_date' => now()->toDateString(),
            'reason' => 'Checkup',
            'service_fee' => 500,
        ], $h1)->assertStatus(201)->json('data.id');

        $txId = $this->postJson('/api/v1/finance/transactions', [
            'type' => 'expense',
            'category' => 'operating',
            'transaction_date' => now()->toDateString(),
            'amount' => 1000,
        ], $h1)->assertStatus(201)->json('data.id');

        $remId = $this->postJson('/api/v1/reminders', [
            'title' => 'Farm 1 Reminder',
            'due_date' => now()->addDay()->toDateString(),
        ], $h1)->assertStatus(201)->json('data.id');

        // Farm 2 user (with full grants via staff role so Admin lock doesn't conflict with Admin 1)
        [$farm2, $staff2] = $this->makeFarmAndUser('staff', 'iso_s2');
        foreach (['animals.read', 'vet.read', 'vet.write', 'finance.read', 'finance.write', 'reports.read'] as $p) {
            $staff2->permissions()->create(['permission' => $p]);
        }
        $h2 = $this->authHeaders($staff2);

        // Farm 2 sees 0 records in list endpoints
        $this->getJson('/api/v1/animals', $h2)->assertOk()->assertJsonPath('data.meta.total', 0);
        $this->getJson('/api/v1/doctors', $h2)->assertOk()->assertJsonPath('data.meta.total', 0);
        $this->getJson('/api/v1/doctor-visits', $h2)->assertOk()->assertJsonPath('data.meta.total', 0);
        $this->getJson('/api/v1/finance/transactions', $h2)->assertOk()->assertJsonPath('data.meta.total', 0);
        $this->getJson('/api/v1/reminders', $h2)->assertOk()->assertJsonPath('data.meta.total', 0);

        // Farm 2 gets 404 when trying to mutate Farm 1 records by ID
        $this->putJson("/api/v1/doctors/{$docId}", ['name' => 'Hacked'], $h2)->assertStatus(404);
        $this->putJson("/api/v1/doctor-visits/{$visitId}", ['reason' => 'Hacked'], $h2)->assertStatus(404);
        $this->putJson("/api/v1/finance/transactions/{$txId}", ['description' => 'Hacked'], $h2)->assertStatus(404);
        $this->putJson("/api/v1/reminders/{$remId}", ['status' => 'dismissed'], $h2)->assertStatus(404);
    }

    public function test_unprivileged_staff_blocked_from_all_protected_modules(): void
    {
        [, $staff] = $this->makeFarmAndUser('staff', 'noperm_s');
        $h = $this->authHeaders($staff);

        foreach ([
            '/api/v1/animals',
            '/api/v1/milk-productions',
            '/api/v1/milk-sales',
            '/api/v1/feed-types',
            '/api/v1/inventory-items',
            '/api/v1/doctors',
            '/api/v1/doctor-visits',
            '/api/v1/medicines',
            '/api/v1/vaccinations',
            '/api/v1/breeding-records',
            '/api/v1/finance/transactions',
            '/api/v1/reports',
            '/api/v1/admin/users',
            '/api/v1/admin/activity-logs',
        ] as $endpoint) {
            $this->getJson($endpoint, $h)->assertStatus(403);
        }
    }

    public function test_response_envelope_and_request_id_present(): void
    {
        $res = $this->getJson('/api/v1/health')->assertOk();
        $res->assertJsonPath('success', true);
        $this->assertNotEmpty($res->headers->get('X-Request-Id'));
    }
}
