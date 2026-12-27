<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\AdminSessionLock;
use App\Models\AuthToken;
use App\Models\Farm;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $role = 'staff', string $username = null, bool $active = true): User
    {
        $farm = Farm::first() ?? Farm::create(['name' => 'F']);
        $username ??= $role.uniqid();
        return User::create([
            'name' => $username, 'username' => $username, 'email' => "$username@t.test",
            'password' => 'secret-pass', 'role' => $role, 'is_active' => $active, 'farm_id' => $farm->id,
        ]);
    }

    private function login(string $u, string $p = 'secret-pass')
    {
        return $this->postJson('/api/v1/auth/login', ['login' => $u, 'password' => $p]);
    }

    public function test_health_is_public(): void
    {
        $this->getJson('/api/v1/health')->assertOk()->assertJsonPath('data.status', 'ok');
    }

    public function test_login_returns_token_and_only_hash_is_stored(): void
    {
        $u = $this->user('staff', 's1');
        $res = $this->login('s1')->assertOk();
        $raw = $res->json('data.token');

        $this->assertNotEmpty($raw);
        $this->assertDatabaseMissing('auth_tokens', ['token_hash' => $raw]);
        $this->assertDatabaseHas('auth_tokens', ['user_id' => $u->id, 'token_hash' => hash('sha256', $raw)]);
        $this->getJson('/api/v1/auth/me', ['Authorization' => "Bearer $raw"])->assertOk()->assertJsonPath('data.username', 's1');
    }

    public function test_wrong_password_and_unknown_user_are_identical_401(): void
    {
        $this->user('staff', 's1');
        $a = $this->login('s1', 'bad')->assertStatus(401);
        $b = $this->login('nobody', 'bad')->assertStatus(401);
        $this->assertSame($a->json('message'), $b->json('message'));
    }

    public function test_inactive_account_cannot_login(): void
    {
        $this->user('staff', 's1', false);
        $this->login('s1')->assertStatus(403)->assertJsonPath('code', 'ACCOUNT_DISABLED');
    }

    public function test_protected_route_requires_valid_token(): void
    {
        $this->getJson('/api/v1/auth/me')->assertStatus(401);
        $this->getJson('/api/v1/auth/me', ['Authorization' => 'Bearer nope'])->assertStatus(401);
    }

    public function test_logout_revokes_token(): void
    {
        $this->user('staff', 's1');
        $raw = $this->login('s1')->json('data.token');
        $h = ['Authorization' => "Bearer $raw"];
        $this->postJson('/api/v1/auth/logout', [], $h)->assertOk();
        $this->getJson('/api/v1/auth/me', $h)->assertStatus(401);
    }

    public function test_expired_token_is_rejected(): void
    {
        $this->user('staff', 's1');
        $raw = $this->login('s1')->json('data.token');
        AuthToken::query()->update(['expires_at' => now()->subMinute()]);
        $this->getJson('/api/v1/auth/me', ['Authorization' => "Bearer $raw"])->assertStatus(401);
    }

    public function test_disabling_user_blocks_existing_token(): void
    {
        $u = $this->user('staff', 's1');
        $raw = $this->login('s1')->json('data.token');
        $u->update(['is_active' => false]);
        $this->getJson('/api/v1/auth/me', ['Authorization' => "Bearer $raw"])->assertStatus(403);
    }

    public function test_second_admin_session_is_rejected_until_logout(): void
    {
        $this->user('admin', 'a1');
        $this->user('admin', 'a2');

        $t1 = $this->login('a1')->assertOk()->json('data.token');
        $this->login('a2')->assertStatus(409)->assertJsonPath('code', 'ADMIN_SESSION_ACTIVE');
        $this->assertSame(1, AdminSessionLock::count());
        $this->assertSame(1, AuthToken::count(), 'failed login must not leave a token behind');

        $this->postJson('/api/v1/auth/logout', [], ['Authorization' => "Bearer $t1"])->assertOk();
        $this->login('a2')->assertOk();
    }

    public function test_same_admin_on_second_device_is_also_rejected(): void
    {
        $this->user('admin', 'a1');
        $this->login('a1')->assertOk();
        $this->login('a1')->assertStatus(409);
    }

    public function test_stale_admin_lock_can_be_taken_over(): void
    {
        $this->user('admin', 'a1');
        $this->user('admin', 'a2');
        $this->login('a1')->assertOk();
        AdminSessionLock::query()->update(['expires_at' => now()->subSecond()]);
        $this->login('a2')->assertOk();
    }

    public function test_admin_with_lost_lock_gets_401_and_heartbeat_extends(): void
    {
        $this->user('admin', 'a1');
        $raw = $this->login('a1')->json('data.token');
        $h = ['Authorization' => "Bearer $raw"];

        $this->postJson('/api/v1/auth/heartbeat', [], $h)->assertOk();
        AdminSessionLock::query()->update(['expires_at' => now()->subSecond()]);
        $this->getJson('/api/v1/auth/me', $h)->assertStatus(401)->assertJsonPath('code', 'ADMIN_SESSION_EXPIRED');
    }

    public function test_staff_sessions_are_not_limited_by_admin_lock(): void
    {
        $this->user('admin', 'a1');
        $this->user('staff', 's1');
        $this->login('a1')->assertOk();
        $this->login('s1')->assertOk();
        $this->login('s1')->assertOk();
    }

    public function test_cannot_create_more_than_two_admins(): void
    {
        $this->user('admin', 'a1');
        $this->user('admin', 'a2');
        $this->expectException(\DomainException::class);
        $this->user('admin', 'a3');
    }

    public function test_permission_middleware_enforced_server_side(): void
    {
        \Illuminate\Support\Facades\Route::middleware(['auth.token', 'permission:animals.read'])
            ->get('/api/v1/_test/animals', fn () => response()->json(['ok' => true]));

        $staff = $this->user('staff', 's1');
        $raw = $this->login('s1')->json('data.token');
        $h = ['Authorization' => "Bearer $raw"];

        $this->getJson('/api/v1/_test/animals', $h)->assertStatus(403);
        $staff->permissions()->create(['permission' => 'animals.read']);
        $this->getJson('/api/v1/_test/animals', $h)->assertOk();
    }

    public function test_audit_logs_are_immutable(): void
    {
        $log = ActivityLog::record($this->user(), 'x', 'test');
        $this->expectException(\LogicException::class);
        $log->update(['action' => 'y']);
    }

    public function test_user_can_register_as_staff_and_receives_custom_token(): void
    {
        config(['app.debug' => true]);
        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Ali Raza',
            'username' => 'aliraza',
            'email' => 'ali@farmos.test',
            'password' => 'StrongPass1',
            'password_confirmation' => 'StrongPass1',
        ])->assertStatus(201);

        $this->assertTrue($reg->json('data.requires_verification'));
        $vToken = $reg->json('data.verification_token');
        $vCode = $reg->json('data.dev_verification_code');
        $this->assertNotEmpty($vToken);
        $this->assertSame(6, strlen((string) $vCode));

        // Unverified user cannot log in yet
        $this->postJson('/api/v1/auth/login', [
            'login' => 'aliraza',
            'password' => 'StrongPass1',
        ])->assertStatus(403)->assertJsonPath('code', 'EMAIL_NOT_VERIFIED');

        // Wrong code is rejected
        $this->postJson('/api/v1/auth/verify-email', [
            'email' => 'ali@farmos.test',
            'code' => '000000',
            'verification_token' => $vToken,
        ])->assertStatus(422);

        // Resend issues a fresh code & token
        $resend = $this->postJson('/api/v1/auth/resend-verification', [
            'email' => 'ali@farmos.test',
        ])->assertOk();
        $vToken = $resend->json('data.verification_token');
        $vCode = $resend->json('data.dev_verification_code');

        // Valid code + token verifies email and returns custom bearer token
        $verified = $this->postJson('/api/v1/auth/verify-email', [
            'email' => 'ali@farmos.test',
            'code' => $vCode,
            'verification_token' => $vToken,
        ])->assertOk();

        $this->assertSame('admin', $verified->json('data.user.role'));
        $raw = $verified->json('data.token');
        $this->assertNotEmpty($raw);
        $this->assertNotNull(User::where('username', 'aliraza')->first()->email_verified_at);

        $this->getJson('/api/v1/auth/me', ['Authorization' => "Bearer $raw"])
            ->assertOk()
            ->assertJsonPath('data.username', 'aliraza');
    }

    public function test_remember_me_extends_token_ttl(): void
    {
        $this->user('staff', 's1');
        $res = $this->postJson('/api/v1/auth/login', [
            'login' => 's1',
            'password' => 'secret-pass',
            'remember_me' => true,
        ])->assertOk();

        $expires = \Carbon\Carbon::parse($res->json('data.expires_at'));
        $this->assertTrue($expires->greaterThan(now()->addDays(20)));
    }

    public function test_forgot_and_reset_password_flow_revokes_old_tokens(): void
    {
        $this->user('staff', 's1');
        $oldToken = $this->login('s1')->json('data.token');

        config(['app.debug' => true]);
        $forgot = $this->postJson('/api/v1/auth/forgot-password', ['login' => 's1'])->assertOk();
        $code = $forgot->json('data.dev_reset_code');
        $this->assertSame(6, strlen((string) $code));

        $this->postJson('/api/v1/auth/reset-password', [
            'login' => 's1',
            'code' => $code,
            'password' => 'NewSecret99',
            'password_confirmation' => 'NewSecret99',
        ])->assertOk();

        // Old token revoked, old password fails, new password succeeds
        $this->getJson('/api/v1/auth/me', ['Authorization' => "Bearer $oldToken"])->assertStatus(401);
        $this->login('s1', 'secret-pass')->assertStatus(401);
        $this->login('s1', 'NewSecret99')->assertOk();
    }

    public function test_admins_of_different_farms_can_be_logged_in_simultaneously(): void
    {
        $farm1 = Farm::create(['name' => 'Farm One']);
        $farm2 = Farm::create(['name' => 'Farm Two']);
        $farm3 = Farm::create(['name' => 'Farm Three']);

        $a1 = User::create(['name' => 'Owner 1', 'username' => 'owner1', 'email' => 'o1@farm.test', 'password' => 'secret-pass', 'role' => 'admin', 'farm_id' => $farm1->id]);
        $a2 = User::create(['name' => 'Owner 2', 'username' => 'owner2', 'email' => 'o2@farm.test', 'password' => 'secret-pass', 'role' => 'admin', 'farm_id' => $farm2->id]);
        $a3 = User::create(['name' => 'Owner 3', 'username' => 'owner3', 'email' => 'o3@farm.test', 'password' => 'secret-pass', 'role' => 'admin', 'farm_id' => $farm3->id]);
        foreach ([$a1, $a2, $a3] as $u) {
            $u->forceFill(['email_verified_at' => now()])->save();
        }

        // All 3 different farms' admins can log in and stay active simultaneously
        $t1 = $this->login('owner1')->assertOk()->json('data.token');
        $t2 = $this->login('owner2')->assertOk()->json('data.token');
        $t3 = $this->login('owner3')->assertOk()->json('data.token');

        $this->getJson('/api/v1/auth/me', ['Authorization' => "Bearer $t1"])->assertOk();
        $this->getJson('/api/v1/auth/me', ['Authorization' => "Bearer $t2"])->assertOk();
        $this->getJson('/api/v1/auth/me', ['Authorization' => "Bearer $t3"])->assertOk();

        // Second login on the SAME farm is still blocked
        $this->login('owner1')->assertStatus(409)->assertJsonPath('code', 'ADMIN_SESSION_ACTIVE');
    }
}
