<?php

namespace Database\Seeders;

use App\Models\Animal;
use App\Models\AnimalHealthRecord;
use App\Models\Doctor;
use App\Models\DoctorFarmMessage;
use App\Models\DoctorVisit;
use App\Models\Farm;
use App\Models\InventoryItem;
use App\Models\Medicine;
use App\Models\MedicineUsage;
use App\Models\User;
use App\Models\VaccinationRecord;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class DoctorDemoSeeder extends Seeder
{
    public function run(): void
    {
        if (app()->isProduction()) {
            throw new \RuntimeException('Refusing to run demo seeder in production.');
        }

        $doctorPassword = (string) (env('FARMOS_DEMO_DOCTOR_PASSWORD') ?: Str::password(16));
        $managerPassword = (string) (env('FARMOS_DEMO_STAFF_PASSWORD') ?: Str::password(16));

        // 1. Ensure 3 farms exist (reuses primary farm as Farm 1)
        $farm1 = Farm::first() ?? Farm::create(['name' => 'Green Valley Dairy Farm']);
        $farm2 = Farm::firstOrCreate(['name' => 'Al-Madina Dairy Farm']);
        $farm3 = Farm::firstOrCreate(['name' => 'Punjab Cattle Ranch']);

        // 2. Ensure demo Doctor account exists (ready to log in immediately)
        $doctorUser = User::updateOrCreate(
            ['username' => 'doctor'],
            [
                'name' => 'Dr. Ahmed Raza',
                'email' => 'doctor@example.test',
                'password' => $doctorPassword,
                'role' => 'doctor',
                'is_active' => true,
                'must_change_password' => false,
                'farm_id' => $farm1->id,
            ]
        );
        $doctorUser->forceFill(['email_verified_at' => now()])->save();

        // Find or create a farm owner actor for realistic chat messages
        $owner1 = User::where('farm_id', $farm1->id)->where('role', 'admin')->first()
            ?? User::firstOrCreate(
                ['username' => 'farm1_manager'],
                [
                    'name' => 'Tariq (Farm Manager)',
                    'email' => 'manager1@example.test',
                    'password' => $managerPassword,
                    'role' => 'staff',
                    'is_active' => true,
                    'must_change_password' => false,
                    'farm_id' => $farm1->id,
                ]
            );

        $manager2 = User::firstOrCreate(
            ['username' => 'madina_manager'],
            [
                'name' => 'Haji Akram (Al-Madina)',
                'email' => 'manager2@example.test',
                'password' => $managerPassword,
                'role' => 'staff',
                'is_active' => true,
                'must_change_password' => false,
                'farm_id' => $farm2->id,
            ]
        );

        // 3. Link Dr. Ahmed Raza to all 3 farms
        $docF1 = Doctor::firstOrCreate(
            ['farm_id' => $farm1->id, 'user_id' => $doctorUser->id],
            ['name' => 'Dr. Ahmed Raza', 'specialty' => 'Large Animal Vet', 'phone' => '0300-0000001', 'is_active' => true]
        );
        $docF2 = Doctor::firstOrCreate(
            ['farm_id' => $farm2->id, 'user_id' => $doctorUser->id],
            ['name' => 'Dr. Ahmed Raza', 'specialty' => 'Large Animal Vet', 'phone' => '0300-0000001', 'is_active' => true]
        );
        Doctor::firstOrCreate(
            ['farm_id' => $farm3->id, 'user_id' => $doctorUser->id],
            ['name' => 'Dr. Ahmed Raza', 'specialty' => 'Large Animal Vet', 'phone' => '0300-0000001', 'is_active' => true]
        );

        $today = now()->toDateString();

        // 4. Farm 1 clinical data: 2 Sick, 1 Observation, 1 Active Medicine + Withdrawal, 1 Due Vaccine, 1 Upcoming Visit
        $c1 = Animal::firstOrCreate(
            ['farm_id' => $farm1->id, 'tag_number' => 'D101'],
            ['name' => 'Heera', 'breed' => 'Sahiwal', 'gender' => 'female', 'status' => 'active']
        );
        $c2 = Animal::firstOrCreate(
            ['farm_id' => $farm1->id, 'tag_number' => 'D102'],
            ['name' => 'Noori', 'breed' => 'Holstein Friesian', 'gender' => 'female', 'status' => 'active']
        );
        $c3 = Animal::firstOrCreate(
            ['farm_id' => $farm1->id, 'tag_number' => 'D103'],
            ['name' => 'Rani', 'breed' => 'Jersey', 'gender' => 'female', 'status' => 'active']
        );

        AnimalHealthRecord::firstOrCreate(
            ['farm_id' => $farm1->id, 'animal_id' => $c1->id, 'condition_name' => 'High Fever & Mastitis'],
            [
                'doctor_id' => $docF1->id,
                'recorded_date' => $today,
                'symptoms' => 'Temp 104.5F, swollen udder, reduced milk yield',
                'diagnosis' => 'Acute clinical mastitis',
                'treatment_plan' => 'Oxytetracycline 10ml IM for 3 days + anti-inflammatory',
                'follow_up_date' => now()->addDays(2)->toDateString(),
                'status' => 'active',
            ]
        );
        AnimalHealthRecord::firstOrCreate(
            ['farm_id' => $farm1->id, 'animal_id' => $c2->id, 'condition_name' => 'Low Appetite / Milk Fever'],
            [
                'doctor_id' => $docF1->id,
                'recorded_date' => $today,
                'symptoms' => 'Weakness after calving, cold ears',
                'diagnosis' => 'Hypocalcemia (Milk Fever)',
                'treatment_plan' => 'Calcium borogluconate IV slow infusion',
                'status' => 'active',
            ]
        );
        AnimalHealthRecord::firstOrCreate(
            ['farm_id' => $farm1->id, 'animal_id' => $c3->id, 'condition_name' => 'Hoof Swelling Recovery'],
            [
                'doctor_id' => $docF1->id,
                'recorded_date' => now()->subDays(3)->toDateString(),
                'symptoms' => 'Mild limping on rear left hoof',
                'treatment_plan' => 'Footbath antiseptic daily — monitor walking',
                'follow_up_date' => now()->addDays(2)->toDateString(),
                'status' => 'recovering',
            ]
        );

        $invMed = InventoryItem::firstOrCreate(
            ['farm_id' => $farm1->id, 'name' => 'Oxytetracycline LA', 'category' => 'medicine'],
            ['unit' => 'ml', 'current_stock' => 120, 'low_stock_threshold' => 20]
        );
        $med = Medicine::firstOrCreate(
            ['farm_id' => $farm1->id, 'name' => 'Oxytetracycline LA'],
            ['inventory_item_id' => $invMed->id, 'category' => 'antibiotic', 'unit' => 'ml', 'default_unit_cost' => 45]
        );
        MedicineUsage::firstOrCreate(
            ['farm_id' => $farm1->id, 'idempotency_key' => 'demo-doc-med-1'],
            [
                'medicine_id' => $med->id,
                'animal_id' => $c1->id,
                'doctor_id' => $docF1->id,
                'usage_date' => $today,
                'quantity' => 10,
                'unit' => 'ml',
                'dosage' => '10 ml IM',
                'unit_cost' => 45,
                'total_cost' => 450,
                'withdrawal_days' => 5,
                'withdrawal_ends_at' => now()->addDays(5)->toDateString(),
                'withdrawal_notes' => 'Hold milk for 5 days per vet guidance',
            ]
        );

        VaccinationRecord::firstOrCreate(
            ['farm_id' => $farm1->id, 'animal_id' => $c3->id, 'vaccine_name' => 'FMD Booster'],
            [
                'doctor_id' => $docF1->id,
                'vaccination_date' => now()->subMonths(6)->toDateString(),
                'dose' => '2 ml',
                'cost' => 350,
                'next_due_date' => now()->addDays(3)->toDateString(),
                'status' => 'completed',
            ]
        );

        DoctorVisit::firstOrCreate(
            ['farm_id' => $farm1->id, 'animal_id' => $c1->id, 'reason' => 'Follow-up Mastitis & Calving Check'],
            [
                'doctor_id' => $docF1->id,
                'visit_date' => now()->addDay()->toDateString(),
                'follow_up_date' => now()->addDays(3)->toDateString(),
                'service_fee' => 2000,
                'status' => 'scheduled',
            ]
        );

        if (DoctorFarmMessage::where('farm_id', $farm1->id)->count() === 0) {
            DoctorFarmMessage::create([
                'farm_id' => $farm1->id,
                'sender_id' => $owner1->id,
                'animal_id' => $c1->id,
                'message' => 'Assalam o Alaikum Doctor sahab, Heera (#D101) ko subah se tez bukhar hai aur doodh kam ho gaya hai.',
                'read_at' => now(),
            ]);
            DoctorFarmMessage::create([
                'farm_id' => $farm1->id,
                'sender_id' => $doctorUser->id,
                'animal_id' => $c1->id,
                'message' => 'Walaikum Assalam! Oxytetracycline 10ml course start kar diya hai, 5 din iska doodh sale mein mix na karein. Kal subah follow-up par aata hoon.',
                'read_at' => now(),
            ]);
            DoctorFarmMessage::create([
                'farm_id' => $farm1->id,
                'sender_id' => $owner1->id,
                'animal_id' => $c2->id,
                'message' => 'Theek hai Doctor sahab. Noori (#D102) bhi thodi kamzor lag rahi hai, kal usay bhi check kar lein please.',
            ]);
        }

        // 5. Farm 2 clinical data: 1 Sick, 1 Due Vaccine, 1 Unread Message
        $m1 = Animal::firstOrCreate(
            ['farm_id' => $farm2->id, 'tag_number' => 'M201'],
            ['name' => 'Gauri', 'breed' => 'Sahiwal', 'gender' => 'female', 'status' => 'active']
        );
        AnimalHealthRecord::firstOrCreate(
            ['farm_id' => $farm2->id, 'animal_id' => $m1->id, 'condition_name' => 'Mild Cough & Nasal Discharge'],
            [
                'doctor_id' => $docF2->id,
                'recorded_date' => $today,
                'symptoms' => 'Coughing since yesterday evening',
                'treatment_plan' => 'Isolate & monitor temperature',
                'status' => 'active',
            ]
        );
        VaccinationRecord::firstOrCreate(
            ['farm_id' => $farm2->id, 'animal_id' => $m1->id, 'vaccine_name' => 'HS (Gal Ghotu) Vaccine'],
            [
                'doctor_id' => $docF2->id,
                'vaccination_date' => now()->subMonths(6)->toDateString(),
                'dose' => '3 ml',
                'cost' => 300,
                'next_due_date' => now()->addDays(5)->toDateString(),
                'status' => 'completed',
            ]
        );
        if (DoctorFarmMessage::where('farm_id', $farm2->id)->count() === 0) {
            DoctorFarmMessage::create([
                'farm_id' => $farm2->id,
                'sender_id' => $manager2->id,
                'animal_id' => $m1->id,
                'message' => 'Doctor sahab, Gauri (#M201) ko khansi ho rahi hai aur HS vaccine bhi due hai. Aap kab visit kar sakte hain?',
            ]);
        }

        // 6. Farm 3: Stable herd + upcoming routine visit
        $p1 = Animal::firstOrCreate(
            ['farm_id' => $farm3->id, 'tag_number' => 'P301'],
            ['name' => 'Tara', 'breed' => 'Cholistani', 'gender' => 'female', 'status' => 'active']
        );
        Animal::firstOrCreate(
            ['farm_id' => $farm3->id, 'tag_number' => 'P302'],
            ['name' => 'Chandni', 'breed' => 'Sahiwal', 'gender' => 'female', 'status' => 'active']
        );
        DoctorVisit::firstOrCreate(
            ['farm_id' => $farm3->id, 'animal_id' => $p1->id, 'reason' => 'Routine Pregnancy & Herd Check'],
            [
                'visit_date' => now()->addDays(4)->toDateString(),
                'service_fee' => 1500,
                'status' => 'scheduled',
            ]
        );
    }
}
