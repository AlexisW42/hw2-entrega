<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('exchange_rates', function (Blueprint $table) {
            $table->decimal('rate_cop', 12, 4)->nullable()->after('rate');
        });

        Schema::table('sales', function (Blueprint $table) {
            $table->decimal('exchange_rate_cop', 12, 4)->nullable()->after('exchange_rate');
            $table->decimal('total_cop', 14, 2)->default(0)->after('total_bs');
            $table->decimal('paid_cop', 14, 2)->default(0)->after('paid_bs');
            $table->decimal('change_cop', 14, 2)->default(0)->after('change_bs');
        });

        Schema::table('sale_items', function (Blueprint $table) {
            $table->decimal('unit_price_cop', 14, 2)->default(0)->after('unit_price_bs');
            $table->decimal('subtotal_cop', 14, 2)->default(0)->after('subtotal_bs');
        });

        Schema::table('sale_payments', function (Blueprint $table) {
            $table->decimal('amount_cop', 14, 2)->default(0)->after('amount_bs');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('exchange_rates', function (Blueprint $table) {
            $table->dropColumn('rate_cop');
        });

        Schema::table('sales', function (Blueprint $table) {
            $table->dropColumn(['exchange_rate_cop', 'total_cop', 'paid_cop', 'change_cop']);
        });

        Schema::table('sale_items', function (Blueprint $table) {
            $table->dropColumn(['unit_price_cop', 'subtotal_cop']);
        });

        Schema::table('sale_payments', function (Blueprint $table) {
            $table->dropColumn('amount_cop');
        });
    }
};
