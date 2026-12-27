<?php

namespace Database\Seeders;

use App\Models\Farm;
use App\Models\User;
use App\Models\UserPermission;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * Local development / demo data seeder only.
 * Never hardcode real credentials here — set FARMOS_DEMO_* env vars or let random passwords be generated.
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        if (app()->isProduction()) {
            throw new \RuntimeException('Refusing to run demo seeder in production.');
        }

        $farm = Farm::firstOrCreate(['name' => 'Demo Farm']);
        $adminPassword = (string) (env('FARMOS_DEMO_ADMIN_PASSWORD') ?: Str::password(16));
        $staffPassword = (string) (env('FARMOS_DEMO_STAFF_PASSWORD') ?: Str::password(16));

        $admin = User::updateOrCreate(['username' => 'admin'], [
            'name' => 'Farm Owner',
            'email' => 'admin@example.test',
            'password' => $adminPassword,
            'role' => 'admin',
            'farm_id' => $farm->id,
            'must_change_password' => false,
            'is_active' => true,
        ]);
        $admin->email_verified_at = now();
        $admin->save();

        $staff = User::updateOrCreate(['username' => 'staff1'], [
            'name' => 'Staff One',
            'email' => 'staff1@example.test',
            'password' => $staffPassword,
            'role' => 'staff',
            'farm_id' => $farm->id,
            'must_change_password' => false,
            'is_active' => true,
        ]);
        $staff->email_verified_at = now();
        $staff->save();

        foreach (['animals.read', 'milk.read', 'milk.write', 'feed.read', 'sales.read', 'sales.write'] as $perm) {
            UserPermission::firstOrCreate(
                ['user_id' => $staff->id, 'permission' => $perm],
                ['granted_by' => $admin->id]
            );
        }

        if ($this->command && ! env('FARMOS_DEMO_ADMIN_PASSWORD')) {
            $this->command->warn('Generated local demo passwords (not stored in source control):');
            $this->command->line("  admin  : {$adminPassword}");
            $this->command->line("  staff1 : {$staffPassword}");
        }

        $this->call([
            FarmDemoSeeder::class,
            DoctorDemoSeeder::class,
        ]);
    }
}
