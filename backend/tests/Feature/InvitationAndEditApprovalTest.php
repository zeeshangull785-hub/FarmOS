<?php

namespace Tests\Feature;

use App\Models\Farm;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InvitationAndEditApprovalTest extends TestCase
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

    private function makeFarmAndAdmin(): array
    {
        $farm = Farm::create(['name' => 'Farm '.uniqid()]);
        $admin = User::create([
            'name' => 'Owner Admin',
            'username' => 'owner_'.uniqid(),
            'email' => 'owner_'.uniqid().'@t.test',
            'password' => 'secret-pass',
            'role' => 'admin',
            'is_active' => true,
            'farm_id' => $farm->id,
        ]);

        return [$farm, $admin];
    }

    public function test_owner_creates_staff_and_doctor_with_temp_password_and_first_login_change(): void
    {
        [$farm, $admin] = $this->makeFarmAndAdmin();
        $adminH = $this->authHeaders($admin);

        // Staff/Doctor cannot self-register publicly
        $this->postJson('/api/v1/auth/register', [
            'name' => 'Self Staff',
            'username' => 'self_staff',
            'email' => 'staff@farm.test',
            'password' => 'StrongPass1',
            'password_confirmation' => 'StrongPass1',
            'role' => 'staff',
        ])->assertStatus(403)->assertJsonPath('code', 'OWNER_PROVISIONED_ONLY');

        // Owner creates a Doctor without typing a password -> auto-generated temporary_password
        $created = $this->postJson('/api/v1/admin/users', [
            'name' => 'Dr. Sana',
            'username' => 'drsana',
            'email' => 'doc@farm.test',
            'role' => 'doctor',
        ], $adminH)->assertStatus(201);

        $tempPass = $created->json('data.temporary_password');
        $this->assertNotEmpty($tempPass);
        $this->assertTrue($created->json('data.must_change_password'));

        // Doctor logs in with temporary password -> prompted to set own password
        $login = $this->postJson('/api/v1/auth/login', [
            'login' => 'drsana',
            'password' => $tempPass,
        ])->assertOk();

        $this->assertTrue($login->json('data.user.must_change_password'));
        $docH = ['Authorization' => 'Bearer '.$login->json('data.token')];

        // Doctor sets their own private password
        $this->postJson('/api/v1/auth/change-password', [
            'password' => 'MyPrivatePass99',
            'password_confirmation' => 'MyPrivatePass99',
        ], $docH)->assertOk()->assertJsonPath('data.user.must_change_password', false);

        // Doctor can now log in with their own new password
        $this->postJson('/api/v1/auth/login', [
            'login' => 'drsana',
            'password' => 'MyPrivatePass99',
        ])->assertOk()->assertJsonPath('data.user.must_change_password', false);
    }

    public function test_staff_must_request_admin_approval_and_provide_reason_to_edit_milk_entry(): void
    {
        [$farm, $admin] = $this->makeFarmAndAdmin();
        $adminH = $this->authHeaders($admin);

        $animalId = $this->postJson('/api/v1/animals', [
            'tag_number' => 'E001',
            'breed' => 'Sahiwal',
            'gender' => 'female',
        ], $adminH)->assertStatus(201)->json('data.id');

        $staff = User::create([
            'name' => 'Kamran Staff',
            'username' => 'kamran_s',
            'email' => 'kamran@t.test',
            'password' => 'secret-pass',
            'role' => 'staff',
            'is_active' => true,
            'farm_id' => $farm->id,
        ]);
        $staff->permissions()->create(['permission' => 'milk.read']);
        $staff->permissions()->create(['permission' => 'milk.write']);
        $staffH = $this->authHeaders($staff);

        // Staff enters milk record (mistakenly enters 18 instead of 14)
        $milkId = $this->postJson('/api/v1/milk-productions', [
            'animal_id' => $animalId,
            'production_date' => now()->toDateString(),
            'period' => 'morning',
            'quantity' => 18,
        ], $staffH)->assertStatus(201)->json('data.id');

        // Direct edit by Staff is blocked without Admin approval
        $this->putJson("/api/v1/milk-productions/{$milkId}", [
            'quantity' => 14,
            'edit_reason' => 'Typed 18 instead of 14 by mistake',
        ], $staffH)->assertStatus(403)->assertJsonPath('code', 'EDIT_APPROVAL_REQUIRED');

        // Staff submits edit approval request with reason
        $reqId = $this->postJson('/api/v1/edit-requests', [
            'module' => 'milk_productions',
            'record_id' => $milkId,
            'reason' => 'Typed 18L instead of 14L by mistake during morning shift',
        ], $staffH)->assertStatus(201)->json('data.id');

        // Admin approves the edit request
        $this->postJson("/api/v1/edit-requests/{$reqId}/approve", [
            'review_note' => 'Approved, please fix carefully.',
        ], $adminH)->assertOk()->assertJsonPath('data.status', 'approved');

        // Editing without edit_reason is still rejected (422)
        $this->putJson("/api/v1/milk-productions/{$milkId}", [
            'quantity' => 14,
        ], $staffH)->assertStatus(422)->assertJsonPath('code', 'EDIT_REASON_REQUIRED');

        // Editing WITH edit_reason succeeds, records reason in notes, and consumes approval
        $updated = $this->putJson("/api/v1/milk-productions/{$milkId}", [
            'quantity' => 14,
            'edit_reason' => 'Corrected typo from 18L to 14L per bucket measurement',
        ], $staffH)->assertOk();

        $this->assertEquals(14.0, (float) $updated->json('data.quantity'));
        $this->assertStringContainsString('Edit reason: Corrected typo', (string) $updated->json('data.notes'));

        // Approval was single-use: a second unapproved edit is blocked again
        $this->putJson("/api/v1/milk-productions/{$milkId}", [
            'quantity' => 15,
            'edit_reason' => 'Trying another edit without approval',
        ], $staffH)->assertStatus(403)->assertJsonPath('code', 'EDIT_APPROVAL_REQUIRED');
    }
}
