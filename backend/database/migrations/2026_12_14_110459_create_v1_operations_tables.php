<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('animals', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->string('tag_number', 64);
            $t->string('name', 120)->nullable();
            $t->string('breed', 80);
            $t->string('gender', 16)->default('female'); // female | male
            $t->date('date_of_birth')->nullable();
            $t->unsignedInteger('estimated_age_months')->nullable();
            $t->date('purchase_date')->nullable();
            $t->decimal('purchase_price', 14, 2)->nullable();
            $t->string('status', 20)->default('active'); // active | sold | deceased | inactive
            $t->text('notes')->nullable();
            $t->string('image_url')->nullable();
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->foreignId('updated_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->unique(['farm_id', 'tag_number']);
            $t->index(['farm_id', 'status']);
        });

        Schema::create('milk_productions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('animal_id')->constrained('animals');
            $t->date('production_date');
            $t->string('period', 20)->default('morning'); // morning | evening | other
            $t->decimal('quantity', 14, 3);
            $t->string('unit', 16)->default('L');
            $t->text('notes')->nullable();
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->foreignId('updated_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->index(['farm_id', 'production_date']);
            $t->index(['farm_id', 'animal_id', 'production_date']);
        });

        Schema::create('customers', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->string('name', 120);
            $t->string('phone', 40)->nullable();
            $t->string('address', 255)->nullable();
            $t->text('notes')->nullable();
            $t->boolean('is_active')->default(true);
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->index(['farm_id', 'name']);
        });

        Schema::create('milk_sales', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('customer_id')->nullable()->constrained('customers');
            $t->date('sale_date');
            $t->decimal('quantity', 14, 3);
            $t->string('unit', 16)->default('L');
            $t->decimal('unit_price', 14, 2);
            $t->decimal('total_amount', 14, 2);
            $t->decimal('paid_amount', 14, 2)->default(0);
            $t->string('payment_status', 20)->default('outstanding'); // paid | partial | outstanding
            $t->string('payment_method', 32)->nullable();
            $t->date('payment_date')->nullable();
            $t->text('notes')->nullable();
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->foreignId('updated_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->index(['farm_id', 'sale_date']);
            $t->index(['farm_id', 'customer_id']);
            $t->index(['farm_id', 'payment_status']);
        });

        Schema::create('inventory_items', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->string('name', 120);
            $t->string('category', 32)->default('supply'); // feed | medicine | supply | other
            $t->string('unit', 16)->default('kg');
            $t->decimal('current_stock', 14, 3)->default(0);
            $t->decimal('low_stock_threshold', 14, 3)->nullable();
            $t->text('notes')->nullable();
            $t->boolean('is_active')->default(true);
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->unique(['farm_id', 'name', 'category']);
            $t->index(['farm_id', 'category']);
        });

        Schema::create('stock_movements', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('inventory_item_id')->constrained('inventory_items');
            $t->string('movement_type', 20); // in | out | adjustment | disposal
            $t->decimal('quantity_delta', 14, 3); // positive adds stock, negative deducts
            $t->string('unit', 16);
            $t->decimal('unit_cost', 14, 2)->nullable();
            $t->decimal('total_cost', 14, 2)->nullable();
            $t->string('reason', 255)->nullable();
            $t->string('source_type', 64)->nullable();
            $t->unsignedBigInteger('source_id')->nullable();
            $t->string('idempotency_key', 100)->nullable();
            $t->timestamp('occurred_at')->useCurrent();
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->unique(['farm_id', 'source_type', 'source_id']);
            $t->unique(['farm_id', 'idempotency_key']);
            $t->index(['farm_id', 'inventory_item_id', 'occurred_at']);
        });

        Schema::create('feed_types', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('inventory_item_id')->constrained('inventory_items');
            $t->string('name', 120);
            $t->string('category', 32)->default('other'); // green_fodder | dry_fodder | bhoosa | wanda | silage | other
            $t->string('unit', 16)->default('kg');
            $t->boolean('is_active')->default(true);
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->unique(['farm_id', 'name']);
        });

        Schema::create('feed_purchases', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('feed_type_id')->constrained('feed_types');
            $t->string('supplier_name', 120)->nullable();
            $t->date('purchase_date');
            $t->decimal('quantity', 14, 3);
            $t->string('unit', 16);
            $t->decimal('unit_cost', 14, 2);
            $t->decimal('total_cost', 14, 2);
            $t->text('notes')->nullable();
            $t->string('idempotency_key', 100)->nullable();
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->unique(['farm_id', 'idempotency_key']);
            $t->index(['farm_id', 'purchase_date']);
        });

        Schema::create('feed_consumptions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('farm_id')->constrained('farms');
            $t->foreignId('feed_type_id')->constrained('feed_types');
            $t->foreignId('animal_id')->nullable()->constrained('animals');
            $t->date('consumption_date');
            $t->decimal('quantity', 14, 3);
            $t->string('unit', 16);
            $t->string('group_label', 80)->nullable();
            $t->text('notes')->nullable();
            $t->string('idempotency_key', 100)->nullable();
            $t->foreignId('created_by')->nullable()->constrained('users');
            $t->timestamps();
            $t->unique(['farm_id', 'idempotency_key']);
            $t->index(['farm_id', 'consumption_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('feed_consumptions');
        Schema::dropIfExists('feed_purchases');
        Schema::dropIfExists('feed_types');
        Schema::dropIfExists('stock_movements');
        Schema::dropIfExists('inventory_items');
        Schema::dropIfExists('milk_sales');
        Schema::dropIfExists('customers');
        Schema::dropIfExists('milk_productions');
        Schema::dropIfExists('animals');
    }
};
