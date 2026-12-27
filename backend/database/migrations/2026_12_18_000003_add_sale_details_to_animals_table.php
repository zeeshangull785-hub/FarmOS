<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('animals', function (Blueprint $t) {
            $t->date('sale_date')->nullable()->after('purchase_price');
            $t->decimal('sale_price', 14, 2)->nullable()->after('sale_date');
            $t->string('buyer_name', 120)->nullable()->after('sale_price');
            $t->text('sale_notes')->nullable()->after('buyer_name');
        });
    }

    public function down(): void
    {
        Schema::table('animals', function (Blueprint $t) {
            $t->dropColumn(['sale_date', 'sale_price', 'buyer_name', 'sale_notes']);
        });
    }
};
