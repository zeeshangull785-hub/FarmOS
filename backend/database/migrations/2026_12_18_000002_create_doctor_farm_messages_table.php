<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('doctor_farm_messages', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms')->cascadeOnDelete();
            $t->foreignId('sender_id')->constrained('users');
            $t->foreignId('animal_id')->nullable()->constrained('animals')->nullOnDelete();
            $t->string('message_type', 24)->default('text'); // text | alert | visit_note | call_request
            $t->text('message');
            $t->timestamp('read_at')->nullable();
            $t->timestamps();
            $t->index(['farm_id', 'id']);
            $t->index(['farm_id', 'read_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('doctor_farm_messages');
    }
};
