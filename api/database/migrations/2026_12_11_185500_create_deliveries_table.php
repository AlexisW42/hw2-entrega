<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('deliveries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('stand_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('source', 20)->default('catalog');
            $table->string('customer_name');
            $table->string('customer_phone', 50);
            $table->text('address_text');
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->text('notes')->nullable();
            $table->string('status', 20)->default('por_enviar')->index();
            $table->decimal('exchange_rate', 12, 4);
            $table->decimal('exchange_rate_cop', 12, 4)->nullable();
            $table->decimal('total_usd', 10, 2);
            $table->decimal('total_bs', 14, 2);
            $table->decimal('total_cop', 14, 2)->default(0);
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('deliveries');
    }
};
