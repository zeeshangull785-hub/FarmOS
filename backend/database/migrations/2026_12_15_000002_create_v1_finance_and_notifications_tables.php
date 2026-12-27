<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('financial_transactions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->string('type', 16); // income | expense
            $t->string('category', 64);
            $t->date('transaction_date');
            $t->decimal('amount', 14, 2);
            $t->decimal('paid_amount', 14, 2)->default(0);
            $t->string('payment_status', 20)->default('paid'); // paid | partial | outstanding
            $t->string('payment_method', 32)->nullable();
            $t->string('description', 255)->nullable();
            $t->foreignId('animal_id')->nullable()->constrained('animals');
            $t->string('source_type', 64)->nullable();
            $t->unsignedBigInteger('source_id')->nullable();
            $t->string('idempotency_key', 100)->nullable();
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->foreignId('updated_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->unique(['farm_id', 'source_type', 'source_id']);
            $t->unique(['farm_id', 'idempotency_key']);
            $t->index(['farm_id', 'type', 'transaction_date']);
            $t->index(['farm_id', 'category']);
            $t->index(['farm_id', 'animal_id']);
        });

        Schema::create('reminders', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->string('category', 40); // vaccination | doctor_follow_up | treatment_follow_up | pregnancy_check | calving | low_stock | withdrawal | custom
            $t->string('title', 180);
            $t->text('message')->nullable();
            $t->date('due_date');
            $t->string('status', 20)->default('pending'); // pending | completed | dismissed
            $t->foreignId('animal_id')->nullable()->constrained('animals');
            $t->string('source_type', 64)->nullable();
            $t->unsignedBigInteger('source_id')->nullable();
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->unique(['farm_id', 'source_type', 'source_id']);
            $t->index(['farm_id', 'status', 'due_date']);
        });

        Schema::create('farm_notifications', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('user_id')->nullable()->constrained('users');
            $t->string('category', 40);
            $t->string('title', 180);
            $t->text('body')->nullable();
            $t->foreignId('animal_id')->nullable()->constrained('animals');
            $t->string('source_type', 64)->nullable();
            $t->unsignedBigInteger('source_id')->nullable();
            $t->timestamp('read_at')->nullable();
            $t->timestamps();
            $t->index(['farm_id', 'user_id', 'read_at']);
            $t->index(['farm_id', 'created_at']);
        });

        Schema::create('device_tokens', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('user_id')->constrained('users');
            $t->string('token', 255);
            $t->string('platform', 20)->default('android');
            $t->timestamp('last_seen_at')->nullable();
            $t->timestamps();
            $t->unique(['user_id', 'token']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('device_tokens');
        Schema::dropIfExists('farm_notifications');
        Schema::dropIfExists('reminders');
        Schema::dropIfExists('financial_transactions');
    }
};
