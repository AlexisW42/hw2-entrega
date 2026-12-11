<?php

use App\Models\Sale;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sales', function (Blueprint $table) {
            $table->string('receipt_token', 64)->nullable()->unique()->after('client_sale_id');
        });

        Sale::whereNull('receipt_token')->each(function (Sale $sale): void {
            $sale->update(['receipt_token' => (string) Str::uuid()]);
        });
    }

    public function down(): void
    {
        Schema::table('sales', function (Blueprint $table) {
            $table->dropColumn('receipt_token');
        });
    }
};
