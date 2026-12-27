<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('doctors', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('user_id')->nullable()->constrained('users');
            $t->string('name', 120);
            $t->string('phone', 40)->nullable();
            $t->string('specialty', 120)->nullable();
            $t->string('clinic_name', 160)->nullable();
            $t->string('license_number', 80)->nullable();
            $t->text('notes')->nullable();
            $t->boolean('is_active')->default(true);
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->foreignId('updated_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->index(['farm_id', 'is_active']);
        });

        Schema::create('doctor_visits', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('doctor_id')->nullable()->constrained('doctors');
            $t->foreignId('animal_id')->nullable()->constrained('animals');
            $t->date('visit_date');
            $t->string('reason', 255);
            $t->text('findings')->nullable();
            $t->text('diagnosis')->nullable();
            $t->text('instructions')->nullable();
            $t->decimal('service_fee', 14, 2)->default(0);
            $t->date('follow_up_date')->nullable();
            $t->string('status', 20)->default('completed'); // scheduled | completed | follow_up
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->foreignId('updated_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->index(['farm_id', 'visit_date']);
            $t->index(['farm_id', 'animal_id']);
            $t->index(['farm_id', 'follow_up_date']);
        });

        Schema::create('animal_health_records', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('animal_id')->constrained('animals');
            $t->foreignId('doctor_id')->nullable()->constrained('doctors');
            $t->foreignId('doctor_visit_id')->nullable()->constrained('doctor_visits');
            $t->date('recorded_date');
            $t->string('condition_name', 160);
            $t->text('symptoms')->nullable();
            $t->text('diagnosis')->nullable();
            $t->text('treatment_plan')->nullable();
            $t->date('treatment_date')->nullable();
            $t->date('follow_up_date')->nullable();
            $t->string('status', 20)->default('active'); // active | recovering | recovered | chronic
            $t->text('notes')->nullable();
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->foreignId('updated_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->index(['farm_id', 'animal_id', 'recorded_date']);
            $t->index(['farm_id', 'status']);
        });

        Schema::create('medicines', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('inventory_item_id')->constrained('inventory_items');
            $t->string('name', 120);
            $t->string('category', 64)->default('other'); // antibiotic | anti_inflammatory | antiparasitic | vitamin | vaccine | antiseptic | other
            $t->string('unit', 16)->default('ml');
            $t->decimal('default_unit_cost', 14, 2)->nullable();
            $t->text('notes')->nullable();
            $t->boolean('is_active')->default(true);
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->unique(['farm_id', 'name']);
        });

        Schema::create('medicine_usages', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('medicine_id')->constrained('medicines');
            $t->foreignId('animal_id')->constrained('animals');
            $t->foreignId('doctor_id')->nullable()->constrained('doctors');
            $t->foreignId('doctor_visit_id')->nullable()->constrained('doctor_visits');
            $t->foreignId('health_record_id')->nullable()->constrained('animal_health_records');
            $t->date('usage_date');
            $t->decimal('quantity', 14, 3);
            $t->string('unit', 16);
            $t->string('dosage', 120)->nullable();
            $t->string('frequency', 120)->nullable();
            $t->unsignedInteger('duration_days')->nullable();
            $t->decimal('unit_cost', 14, 2)->nullable();
            $t->decimal('total_cost', 14, 2)->nullable();
            $t->unsignedInteger('withdrawal_days')->nullable();
            $t->date('withdrawal_ends_at')->nullable();
            $t->text('withdrawal_notes')->nullable();
            $t->text('notes')->nullable();
            $t->string('idempotency_key', 100)->nullable();
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->foreignId('updated_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->unique(['farm_id', 'idempotency_key']);
            $t->index(['farm_id', 'animal_id', 'usage_date']);
            $t->index(['farm_id', 'animal_id', 'withdrawal_ends_at']);
        });

        Schema::create('vaccination_records', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('animal_id')->constrained('animals');
            $t->foreignId('doctor_id')->nullable()->constrained('doctors');
            $t->foreignId('medicine_id')->nullable()->constrained('medicines');
            $t->string('vaccine_name', 140);
            $t->date('vaccination_date');
            $t->string('dose', 80)->nullable();
            $t->string('administered_by', 120)->nullable();
            $t->decimal('cost', 14, 2)->default(0);
            $t->date('next_due_date')->nullable();
            $t->string('status', 20)->default('completed'); // scheduled | completed | missed
            $t->text('notes')->nullable();
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->foreignId('updated_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->index(['farm_id', 'animal_id', 'vaccination_date']);
            $t->index(['farm_id', 'next_due_date']);
        });

        Schema::create('breeding_records', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('animal_id')->constrained('animals');
            $t->date('breeding_date');
            $t->string('method', 32)->default('ai'); // natural | ai | embryo_transfer | other
            $t->string('sire_details', 160)->nullable();
            $t->date('pregnancy_check_date')->nullable();
            $t->string('pregnancy_status', 24)->default('pending'); // pending | pregnant | not_pregnant | aborted | calved
            $t->date('expected_calving_date')->nullable();
            $t->date('actual_calving_date')->nullable();
            $t->string('calving_outcome', 32)->nullable(); // live_birth | twins | stillbirth | complication | other
            $t->foreignId('offspring_animal_id')->nullable()->constrained('animals');
            $t->text('notes')->nullable();
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->foreignId('updated_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->index(['farm_id', 'animal_id', 'breeding_date']);
            $t->index(['farm_id', 'pregnancy_status']);
            $t->index(['farm_id', 'expected_calving_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('breeding_records');
        Schema::dropIfExists('vaccination_records');
        Schema::dropIfExists('medicine_usages');
        Schema::dropIfExists('medicines');
        Schema::dropIfExists('animal_health_records');
        Schema::dropIfExists('doctor_visits');
        Schema::dropIfExists('doctors');
    }
};
