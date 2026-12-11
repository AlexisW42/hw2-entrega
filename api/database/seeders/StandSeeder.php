<?php

namespace Database\Seeders;

use App\Models\Product;
use App\Models\Stand;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Database\Seeder;

class StandSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $emprendedor = User::where('email', 'emprendedor@example.com')->first();

        if (! $emprendedor) {
            return;
        }

        $stand = Stand::firstOrCreate(
            ['slug' => 'stand-demo-iw'],
            [
                'user_id' => $emprendedor->id,
                'name' => 'Stand Demo IW',
                'category' => 'Cafetería & Snacks',
                'description' => 'Stand inicial de demostración para la Feria de la Industrial Week.',
                'is_active' => true,
            ]
        );

        $products = [
            [
                'name' => 'Café Cold Brew',
                'description' => 'Botella de 350ml de café frío artesanal.',
                'sku' => 'CAF-001',
                'price_usd' => 3.50,
                'stock' => 25,
            ],
            [
                'name' => 'Brownie de Chocolate',
                'description' => 'Porción individual con nueces.',
                'sku' => 'BRW-002',
                'price_usd' => 2.00,
                'stock' => 40,
            ],
            [
                'name' => 'Sticker Pack IW',
                'description' => 'Set de 5 stickers coleccionables.',
                'sku' => 'STK-003',
                'price_usd' => 1.50,
                'stock' => 60,
            ],
        ];

        foreach ($products as $item) {
            $existing = Product::where('stand_id', $stand->id)
                ->where('sku', $item['sku'])
                ->first();

            if (! $existing) {
                $product = Product::create([
                    'stand_id' => $stand->id,
                    'name' => $item['name'],
                    'description' => $item['description'],
                    'sku' => $item['sku'],
                    'price_usd' => $item['price_usd'],
                    'stock' => 0,
                    'is_active' => true,
                ]);

                $product->adjustStock($item['stock'], StockMovement::TYPE_IN, $emprendedor->id, 'Stock inicial seeder');
            }
        }
    }
}
