<?php

namespace Database\Seeders;

use App\Models\Category;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class CategorySeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $categories = [
            ['name' => 'Bebidas', 'description' => 'Café, jugos y bebidas artesanales'],
            ['name' => 'Postres', 'description' => 'Repostería, brownies y dulces'],
            ['name' => 'Accesorios', 'description' => 'Stickers, llaveros y accesorios'],
            ['name' => 'Ropa', 'description' => 'Camisas, gorras y textiles'],
            ['name' => 'Tecnología', 'description' => 'Gadgets, cables y accesorios tech'],
        ];

        foreach ($categories as $item) {
            Category::firstOrCreate(
                ['slug' => Str::slug($item['name'])],
                [
                    'name' => $item['name'],
                    'description' => $item['description'],
                ]
            );
        }
    }
}
