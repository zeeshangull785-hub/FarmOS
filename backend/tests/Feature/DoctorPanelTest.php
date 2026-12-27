<?php

namespace Tests\Feature;

use App\Models\Animal;
use App\Models\AnimalHealthRecord;
use App\Models\Doctor;
use App\Models\Farm;
use App\Models\User;
use App\Models\VaccinationRecord;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DoctorPanelTest extends TestCase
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

    public function test_doctor_multi_farm_whatsapp_inbox_brief_and_chat(): void
    {
        $farm1 = Farm::create(['name' => 'Green Valley Dairy']);
        $farm2 = Farm::create(['name' => 'Sunrise Cattle Farm']);
        $farm3 = Farm::create(['name' => 'Unassigned Farm']);

        $owner1 = User::create([
            'name' => 'Owner 1',
            'username' => 'owner_dp1',
            'email' => 'owner1@dp.test',
            'password' => 'secret-pass',
            'role' => 'admin',
            'is_active' => true,
            'farm_id' => $farm1->id,
        ]);

        $doctor = User::create([
            'name' => 'Dr. Bilal',
            'username' => 'dr_bilal',
            'email' => 'bilal@dp.test',
            'password' => 'secret-pass',
            'role' => 'doctor',
            'is_active' => true,
            'farm_id' => $farm1->id,
        ]);

        // Link the same Doctor to Farm 2 as well
        Doctor::create([
            'farm_id' => $farm2->id,
            'user_id' => $doctor->id,
            'name' => 'Dr. Bilal',
            'is_active' => true,
        ]);

        // Seed clinical status on Farm 1: 2 sick, 1 observation, 1 due vaccination
        $cow1 = Animal::create(['farm_id' => $farm1->id, 'tag_number' => 'D001', 'name' => 'Heera', 'breed' => 'Sahiwal', 'gender' => 'female', 'status' => 'active']);
        $cow2 = Animal::create(['farm_id' => $farm1->id, 'tag_number' => 'D002', 'name' => 'Noori', 'breed' => 'Holstein', 'gender' => 'female', 'status' => 'active']);

        AnimalHealthRecord::create(['farm_id' => $farm1->id, 'animal_id' => $cow1->id, 'recorded_date' => now()->toDateString(), 'condition_name' => 'Fever', 'status' => 'active']);
        AnimalHealthRecord::create(['farm_id' => $farm1->id, 'animal_id' => $cow2->id, 'recorded_date' => now()->toDateString(), 'condition_name' => 'Mastitis', 'status' => 'active']);
        AnimalHealthRecord::create(['farm_id' => $farm1->id, 'animal_id' => $cow1->id, 'recorded_date' => now()->toDateString(), 'condition_name' => 'Hoof check', 'status' => 'recovering']);
        VaccinationRecord::create(['farm_id' => $farm1->id, 'animal_id' => $cow1->id, 'vaccine_name' => 'FMD', 'vaccination_date' => now()->subMonths(6)->toDateString(), 'next_due_date' => now()->addDays(3)->toDateString(), 'status' => 'completed']);

        $ownerH = $this->authHeaders($owner1);
        $docH = $this->authHeaders($doctor);

        // Owner sends message tagging cow1
        $this->postJson("/api/v1/doctor-panel/farms/{$farm1->id}/messages", [
            'message' => 'Doctor sahab Heera ko bukhar hai, please check karein.',
            'animal_id' => $cow1->id,
        ], $ownerH)->assertStatus(201);

        // Doctor inbox shows BOTH assigned farms (not Farm 3), with exact clinical badges & 1 unread
        $inbox = $this->getJson('/api/v1/doctor-panel/farms', $docH)->assertOk()->json('data');
        $this->assertCount(2, $inbox);
        $this->assertSame($farm1->id, $inbox[0]['farm_id']);
        $this->assertSame(2, $inbox[0]['sick_count']);
        $this->assertSame(1, $inbox[0]['observation_count']);
        $this->assertSame(1, $inbox[0]['due_vaccinations_count']);
        $this->assertSame(1, $inbox[0]['unread_count']);

        // Doctor CANNOT access unassigned Farm 3
        $this->getJson("/api/v1/doctor-panel/farms/{$farm3->id}/brief", $docH)->assertStatus(403);

        // Doctor opens Farm 1 brief & replies in chat
        $this->getJson("/api/v1/doctor-panel/farms/{$farm1->id}/brief", $docH)
            ->assertOk()
            ->assertJsonCount(2, 'data.sick_animals')
            ->assertJsonCount(1, 'data.observation_animals')
            ->assertJsonCount(1, 'data.due_vaccinations');

        $this->postJson("/api/v1/doctor-panel/farms/{$farm1->id}/read", [], $docH)->assertOk();

        $this->postJson("/api/v1/doctor-panel/farms/{$farm1->id}/messages", [
            'message' => 'Main shaam 5 baje visit par aa raha hoon.',
            'animal_id' => $cow1->id,
        ], $docH)->assertStatus(201);

        $this->getJson("/api/v1/doctor-panel/farms/{$farm1->id}/messages", $docH)
            ->assertOk()
            ->assertJsonCount(2, 'data');

        // Dedicated farm-specific alerts feed works & filters by farm_id
        $this->getJson('/api/v1/doctor-panel/alerts', $docH)
            ->assertOk()
            ->assertJsonCount(4, 'data');

        $this->getJson("/api/v1/doctor-panel/alerts?farm_id={$farm2->id}", $docH)
            ->assertOk()
            ->assertJsonCount(0, 'data');

        // Doctor session is WhatsApp-style long-lived (365 days)
        $docLogin = $this->postJson('/api/v1/auth/login', [
            'login' => $doctor->username,
            'password' => 'secret-pass',
        ])->assertOk();
        $this->assertTrue(\Carbon\Carbon::parse($docLogin->json('data.expires_at'))->greaterThan(now()->addDays(300)));
    }
}
