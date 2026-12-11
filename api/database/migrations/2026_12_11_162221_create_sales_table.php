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
        Schema::create('sales', function (Blueprint $table) {
            $table->id();
            $table->string('client_sale_id')->nullable()->unique();
            $table->foreignId('stand_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->decimal('exchange_rate', 12, 4);
            $table->decimal('total_usd', 10, 2);
            $table->decimal('total_bs', 14, 2);
            $table->decimal('paid_usd', 10, 2);
            $table->decimal('paid_bs', 14, 2);
            $table->decimal('change_usd', 10, 2)->default(0);
            $table->decimal('change_bs', 14, 2)->default(0);
            $table->string('status')->default('completed');
            $table->timestamp('sold_at')->useCurrent();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('sales');
    }
};
