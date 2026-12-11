<?php

namespace Tests\Feature;

use App\Models\Delivery;
use App\Models\Product;
use App\Models\Stand;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DeliveryTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_buyer_can_request_delivery_from_catalog_with_map_coordinates(): void
    {
        $this->seed(DatabaseSeeder::class);

        $cafe = Product::where('sku', 'CAF-001')->firstOrFail(); // $3.50
        $initialStock = $cafe->stock;

        $response = $this->postJson('/api/stands/stand-demo-iw/deliveries', [
            'customer_name' => 'Carlos Ruiz',
            'customer_phone' => '04141234567',
            'address_text' => 'Av. Carabobo, Residencias El Parque',
            'latitude' => 7.7669,
            'longitude' => -72.2250,
            'notes' => 'Llamar al llegar',
            'items' => [
                ['product_id' => $cafe->id, 'quantity' => 2],
            ],
        ]);

        $response->assertCreated()
            ->assertJsonPath('source', Delivery::SOURCE_CATALOG)
            ->assertJsonPath('status', Delivery::STATUS_POR_ENVIAR)
            ->assertJsonPath('customer_name', 'Carlos Ruiz')
            ->assertJsonPath('total_usd', '7.00')
            ->assertJsonPath('latitude', 7.7669);

        $this->assertSame($initialStock - 2, $cafe->fresh()->stock);
    }

    public function test_emprendedor_can_register_manual_delivery_and_toggle_status(): void
    {
        $this->seed(DatabaseSeeder::class);

        $emprendedor = User::where('email', 'emprendedor@example.com')->firstOrFail();
        $token = auth('api')->login($emprendedor);
        $stand = Stand::where('slug', 'stand-demo-iw')->firstOrFail();
        $brownie = Product::where('sku', 'BRW-002')->firstOrFail();

        $createResponse = $this->withToken($token)->postJson('/api/deliveries', [
            'stand_id' => $stand->id,
            'customer_name' => 'Laura Gómez',
            'customer_phone' => '04247654321',
            'address_text' => 'Centro Comercial El Pinar, local 4',
            'items' => [
                ['product_id' => $brownie->id, 'quantity' => 3],
            ],
        ]);

        $createResponse->assertCreated()
            ->assertJsonPath('source', Delivery::SOURCE_MANUAL)
            ->assertJsonPath('status', Delivery::STATUS_POR_ENVIAR);

        $deliveryId = $createResponse->json('id');

        $this->withToken($token)->getJson('/api/deliveries?status=por_enviar')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->withToken($token)->patchJson("/api/deliveries/{$deliveryId}/status", [
            'status' => Delivery::STATUS_ENVIADO,
        ])->assertOk()
            ->assertJsonPath('status', Delivery::STATUS_ENVIADO);

        $this->withToken($token)->getJson('/api/deliveries?status=enviado')
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }
}
