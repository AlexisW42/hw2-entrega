<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Role;
use App\Models\Stand;
use App\Models\StockMovement;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use InvalidArgumentException;
use Tests\TestCase;

class CatalogStockTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_qr_catalog_returns_stand_and_products(): void
    {
        $this->seed(DatabaseSeeder::class);

        $response = $this->getJson('/api/stands/stand-demo-iw/catalog');

        $response->assertOk()
            ->assertJsonPath('stand.slug', 'stand-demo-iw')
            ->assertJsonCount(3, 'products.data');

        // Selectable per_page pagination
        $this->getJson('/api/stands/stand-demo-iw/catalog?per_page=2&page=1')
            ->assertOk()
            ->assertJsonPath('products.per_page', 2)
            ->assertJsonPath('products.total', 3)
            ->assertJsonCount(2, 'products.data');

        $this->getJson('/api/products?per_page=2&page=2')
            ->assertOk()
            ->assertJsonPath('per_page', 2)
            ->assertJsonPath('current_page', 2)
            ->assertJsonCount(1, 'data');

        $product = Product::where('sku', 'STK-003')->firstOrFail();
        $product->adjustStock(0, StockMovement::TYPE_ADJUSTMENT, null, 'Agotado');

        $availableResponse = $this->getJson('/api/stands/stand-demo-iw/catalog?only_available=1');
        $availableResponse->assertOk()
            ->assertJsonCount(2, 'products.data');
    }

    public function test_emprendedor_can_manage_own_stand_products_and_stock(): void
    {
        $this->seed(DatabaseSeeder::class);

        $emprendedor = User::where('email', 'emprendedor@example.com')->firstOrFail();
        $token = auth('api')->login($emprendedor);

        $standResponse = $this->withToken($token)->postJson('/api/stands', [
            'name' => 'Mi Nuevo Stand',
            'description' => 'Accesorios tech',
        ]);

        $standResponse->assertCreated()
            ->assertJsonPath('slug', 'mi-nuevo-stand');

        $standId = $standResponse->json('id');

        $productResponse = $this->withToken($token)->postJson('/api/products', [
            'stand_id' => $standId,
            'name' => 'Cable USB-C',
            'price_usd' => 5.00,
            'stock' => 10,
        ]);

        $productResponse->assertCreated()
            ->assertJsonPath('stock', 10)
            ->assertJsonPath('price_usd', '5.00');

        $productId = $productResponse->json('id');

        // Stock in (+5 -> 15)
        $this->withToken($token)->postJson("/api/products/{$productId}/stock", [
            'type' => 'in',
            'quantity' => 5,
            'reason' => 'Reposición',
        ])->assertOk()->assertJsonPath('product.stock', 15);

        // Stock out (-3 -> 12)
        $this->withToken($token)->postJson("/api/products/{$productId}/stock", [
            'type' => 'out',
            'quantity' => 3,
            'reason' => 'Muestra',
        ])->assertOk()->assertJsonPath('product.stock', 12);

        // Insufficient stock -> 422
        $this->withToken($token)->postJson("/api/products/{$productId}/stock", [
            'type' => 'out',
            'quantity' => 50,
        ])->assertUnprocessable();

        // Check stock movements history
        $this->withToken($token)->getJson("/api/products/{$productId}/stock-movements")
            ->assertOk()
            ->assertJsonCount(3);
    }

    public function test_emprendedor_cannot_modify_another_emprendedor_stand_or_product(): void
    {
        $this->seed(DatabaseSeeder::class);

        $otherEmprendedor = User::factory()->create();
        $otherEmprendedor->assignRole(Role::EMPRENDEDOR);
        $otherToken = auth('api')->login($otherEmprendedor);

        $stand = Stand::where('slug', 'stand-demo-iw')->firstOrFail();
        $product = $stand->products()->firstOrFail();

        $this->withToken($otherToken)->putJson("/api/stands/{$stand->id}", [
            'name' => 'Hackeado',
        ])->assertForbidden();

        $this->withToken($otherToken)->postJson("/api/products/{$product->id}/stock", [
            'type' => 'out',
            'quantity' => 1,
        ])->assertForbidden();
    }

    public function test_decrement_stock_for_sale_prevents_overselling(): void
    {
        $this->seed(DatabaseSeeder::class);

        $product = Product::where('sku', 'CAF-001')->firstOrFail();
        $product->adjustStock(1, StockMovement::TYPE_ADJUSTMENT, null, 'Última unidad');

        $movement = $product->decrementStockForSale(1);
        $this->assertSame(0, $movement->new_stock);
        $this->assertSame(StockMovement::TYPE_SALE, $movement->type);

        $this->expectException(InvalidArgumentException::class);
        $product->decrementStockForSale(1);
    }

    public function test_product_supports_categories_multiple_images_and_color_variants_with_sales(): void
    {
        $this->seed(DatabaseSeeder::class);

        $emprendedor = User::where('email', 'emprendedor@example.com')->firstOrFail();
        $token = auth('api')->login($emprendedor);
        $stand = Stand::where('slug', 'stand-demo-iw')->firstOrFail();

        // List seeded categories and create a new one
        $this->getJson('/api/categories')->assertOk()->assertJsonCount(5);

        $categoryId = $this->withToken($token)->postJson('/api/categories', [
            'name' => 'Edición Limitada',
        ])->assertCreated()->json('id');

        // Create product with category, 2 images, and 2 color variants
        $productResponse = $this->withToken($token)->postJson('/api/products', [
            'stand_id' => $stand->id,
            'category_id' => $categoryId,
            'name' => 'Franela IW 2026',
            'price_usd' => 10.00,
            'images' => [
                'https://example.com/franela-frente.jpg',
                ['url' => 'https://example.com/franela-espalda.jpg', 'alt' => 'Espalda', 'is_primary' => false],
            ],
            'variants' => [
                ['color_name' => 'Negro', 'color_hex' => '#000000', 'stock' => 4],
                ['color_name' => 'Blanco', 'color_hex' => '#FFFFFF', 'stock' => 6, 'price_usd' => 12.00],
            ],
        ]);

        $productResponse->assertCreated()
            ->assertJsonPath('category.id', $categoryId)
            ->assertJsonPath('stock', 10)
            ->assertJsonCount(2, 'images')
            ->assertJsonCount(2, 'variants');

        $productId = $productResponse->json('id');
        $blancoVariantId = $productResponse->json('variants.1.id');

        // Filter products by category
        $this->getJson("/api/products?category_id={$categoryId}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $productId);

        // Adjust stock of a specific color variant (+2 -> Blanco=8, total=12)
        $this->withToken($token)->postJson("/api/products/{$productId}/stock", [
            'product_variant_id' => $blancoVariantId,
            'type' => 'in',
            'quantity' => 2,
            'reason' => 'Reposición blanco',
        ])->assertOk()
            ->assertJsonPath('product.stock', 12)
            ->assertJsonPath('movement.product_variant_id', $blancoVariantId);

        // Selling without product_variant_id on a product with variants -> 422
        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'items' => [['product_id' => $productId, 'quantity' => 1]],
            'payments' => [['method' => 'divisas', 'currency' => 'USD', 'amount' => 12.00]],
        ])->assertUnprocessable();

        // Selling Blanco variant (price_usd override 12.00 x 2 = $24.00)
        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'items' => [['product_id' => $productId, 'product_variant_id' => $blancoVariantId, 'quantity' => 2]],
            'payments' => [['method' => 'divisas', 'currency' => 'USD', 'amount' => 24.00]],
        ])->assertCreated()
            ->assertJsonPath('sale.total_usd', '24.00')
            ->assertJsonPath('sale.items.0.color_name', 'Blanco');

        $this->getJson("/api/products/{$productId}")
            ->assertOk()
            ->assertJsonPath('stock', 10)
            ->assertJsonPath('variants.1.stock', 6);
    }

    public function test_emprendedor_can_upload_multiple_product_images(): void
    {
        $this->seed(DatabaseSeeder::class);
        Storage::fake('public');

        $emprendedor = User::where('email', 'emprendedor@example.com')->firstOrFail();
        $token = auth('api')->login($emprendedor);

        $response = $this->withToken($token)->post('/api/uploads/images', [
            'images' => [
                UploadedFile::fake()->image('foto1.jpg', 400, 400),
                UploadedFile::fake()->image('foto2.png', 400, 400),
            ],
        ]);

        $response->assertCreated()
            ->assertJsonCount(2, 'urls');

        foreach ($response->json('urls') as $url) {
            $relativePath = str_replace('/storage/', '', $url);
            Storage::disk('public')->assertExists($relativePath);
        }
    }
}
