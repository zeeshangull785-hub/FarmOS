<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('farms', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('currency', 8)->default('PKR');
            $t->string('timezone', 64)->default('Asia/Karachi');
            $t->timestamps();
        });

        Schema::table('users', function (Blueprint $t) {
            $t->string('username')->nullable()->unique()->after('name');
            // admin | staff | doctor | milkman
            $t->string('role', 20)->default('staff')->after('password');
            $t->boolean('is_active')->default(true)->after('role');
            $t->foreignId('farm_id')->nullable()->after('is_active')->constrained('farms');
            $t->index(['farm_id', 'role']);
        });

        Schema::create('user_permissions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('permission', 100);
            $t->foreignId('granted_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->unique(['user_id', 'permission']);
        });

        Schema::create('auth_tokens', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('token_hash', 64)->unique(); // SHA-256 only; raw token is never stored
            $t->string('device_name')->nullable();
            $t->string('ip_address', 45)->nullable();
            $t->timestamp('last_used_at')->nullable();
            $t->timestamp('expires_at');
            $t->timestamp('revoked_at')->nullable();
            $t->timestamps();
            $t->index(['user_id', 'revoked_at']);
        });

        Schema::create('admin_session_locks', function (Blueprint $t) {
            $t->id();
            $t->string('lock_key', 20)->unique(); // always 'admin' => at most one row globally
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('auth_token_id')->constrained('auth_tokens')->cascadeOnDelete();
            $t->string('device_id')->nullable();
            $t->timestamp('heartbeat_at');
            $t->timestamp('expires_at');
            $t->timestamps();
        });

        Schema::create('activity_logs', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->nullable()->constrained('farms');
            $t->foreignId('user_id')->nullable()->constrained('users');
            $t->string('action', 50);
            $t->string('module', 50);
            $t->string('subject_type')->nullable();
            $t->unsignedBigInteger('subject_id')->nullable();
            $t->json('before')->nullable();
            $t->json('after')->nullable();
            $t->string('request_id', 64)->nullable();
            $t->timestamp('created_at')->useCurrent();
            $t->index(['farm_id', 'module', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_logs');
        Schema::dropIfExists('admin_session_locks');
        Schema::dropIfExists('auth_tokens');
        Schema::dropIfExists('user_permissions');
        Schema::table('users', function (Blueprint $t) {
            $t->dropConstrainedForeignId('farm_id');
            $t->dropColumn(['username', 'role', 'is_active']);
        });
        Schema::dropIfExists('farms');
    }
};
