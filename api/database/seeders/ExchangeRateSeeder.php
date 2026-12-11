<?php

namespace Database\Seeders;

use App\Models\ExchangeRate;
use App\Models\User;
use Illuminate\Database\Seeder;

class ExchangeRateSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $organizador = User::where('email', 'organizador@example.com')->first();

        ExchangeRate::firstOrCreate(
            ['effective_date' => now()->toDateString()],
            [
                'rate' => 50.0000,
                'rate_cop' => 4200.0000,
                'source' => 'bcv',
                'user_id' => $organizador?->id,
            ]
        );
    }
}
