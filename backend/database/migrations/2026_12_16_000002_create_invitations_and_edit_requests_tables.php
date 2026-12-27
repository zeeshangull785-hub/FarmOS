<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('invitations', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->string('email', 255);
            $t->string('name', 120)->nullable();
            $t->string('role', 20); // staff | doctor
            $t->string('code', 24)->unique();
            $t->json('permissions')->nullable();
            $t->foreignId('invited_by')->constrained('users');
            $t->timestamp('expires_at');
            $t->timestamp('accepted_at')->nullable();
            $t->timestamps();
            $t->index(['farm_id', 'email']);
            $t->index(['code', 'accepted_at']);
        });

        Schema::create('edit_requests', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->string('module', 48); // milk_productions | milk_sales | financial_transactions
            $t->unsignedBigInteger('record_id');
            $t->foreignId('requested_by')->constrained('users');
            $t->text('reason');
            $t->json('proposed_changes')->nullable();
            $t->string('status', 20)->default('pending'); // pending | approved | rejected | used
            $t->foreignId('reviewed_by')->nullable()->constrained('users');
            $t->text('review_note')->nullable();
            $t->timestamp('reviewed_at')->nullable();
            $t->timestamp('used_at')->nullable();
            $t->timestamps();
            $t->index(['farm_id', 'status']);
            $t->index(['farm_id', 'module', 'record_id', 'requested_by']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('edit_requests');
        Schema::dropIfExists('invitations');
    }
};
