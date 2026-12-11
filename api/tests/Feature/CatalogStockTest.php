<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Role;
use App\Models\Stand;
use App\Models\StockMovement;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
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
}
