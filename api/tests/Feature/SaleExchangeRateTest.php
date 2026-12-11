<?php

namespace Tests\Feature;

use App\Models\ExchangeRate;
use App\Models\Product;
use App\Models\Stand;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SaleExchangeRateTest extends TestCase
{
    use RefreshDatabase;

    public function test_organizador_can_set_daily_bcv_rate_and_public_can_read_it(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->getJson('/api/exchange-rate/today')
            ->assertOk()
            ->assertJsonPath('rate', '50.0000');

        $emprendedor = User::where('email', 'emprendedor@example.com')->firstOrFail();
        $emprendedorToken = auth('api')->login($emprendedor);

        $this->withToken($emprendedorToken)->postJson('/api/exchange-rates', [
            'rate' => 52.50,
        ])->assertForbidden();

        $organizador = User::where('email', 'organizador@example.com')->firstOrFail();
        $organizadorToken = auth('api')->login($organizador);

        $this->withToken($organizadorToken)->postJson('/api/exchange-rates', [
            'rate' => 52.50,
        ])->assertCreated()->assertJsonPath('rate', '52.5000');

        $this->getJson('/api/exchange-rate/today')
            ->assertOk()
            ->assertJsonPath('rate', '52.5000');
    }

    public function test_sale_calculates_usd_and_bs_with_mixed_change_and_decrements_stock(): void
    {
        $this->seed(DatabaseSeeder::class);

        $emprendedor = User::where('email', 'emprendedor@example.com')->firstOrFail();
        $token = auth('api')->login($emprendedor);
        $stand = Stand::where('slug', 'stand-demo-iw')->firstOrFail();

        // Café Cold Brew: $3.50 x 2 = $7.00 (Bs 350.00 at rate 50.00)
        $cafe = Product::where('sku', 'CAF-001')->firstOrFail();
        $initialStock = $cafe->stock;

        // Customer pays $10.00 USD in divisas + Bs 100.00 ($2.00) in efectivo = $12.00 total paid
        // Total due = $7.00 -> Total change = $5.00 (Bs 250.00)
        // Mixed change: $2.00 in USD + remaining $3.00 = Bs 150.00
        $response = $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'client_sale_id' => 'offline-uuid-001',
            'items' => [
                ['product_id' => $cafe->id, 'quantity' => 2],
            ],
            'payments' => [
                ['method' => 'divisas', 'currency' => 'USD', 'amount' => 10.00],
                ['method' => 'efectivo', 'currency' => 'BS', 'amount' => 100.00],
            ],
            'change_usd' => 2.00,
        ]);

        $response->assertCreated()
            ->assertJsonPath('sale.total_usd', '7.00')
            ->assertJsonPath('sale.total_bs', '350.00')
            ->assertJsonPath('sale.paid_usd', '12.00')
            ->assertJsonPath('sale.paid_bs', '600.00')
            ->assertJsonPath('sale.change_usd', '2.00')
            ->assertJsonPath('sale.change_bs', '150.00')
            ->assertJsonPath('change_summary.total_change_usd', '5.00')
            ->assertJsonPath('change_summary.total_change_bs', '250.00');

        $this->assertSame($initialStock - 2, $cafe->fresh()->stock);

        // Re-sending same client_sale_id is idempotent and does not decrement stock again
        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'client_sale_id' => 'offline-uuid-001',
            'items' => [
                ['product_id' => $cafe->id, 'quantity' => 2],
            ],
            'payments' => [
                ['method' => 'divisas', 'currency' => 'USD', 'amount' => 10.00],
            ],
        ])->assertOk()->assertJsonPath('already_synced', true);

        $this->assertSame($initialStock - 2, $cafe->fresh()->stock);
    }

    public function test_sale_can_give_full_change_in_usd_or_bs(): void
    {
        $this->seed(DatabaseSeeder::class);

        $emprendedor = User::where('email', 'emprendedor@example.com')->firstOrFail();
        $token = auth('api')->login($emprendedor);
        $stand = Stand::where('slug', 'stand-demo-iw')->firstOrFail();
        $brownie = Product::where('sku', 'BRW-002')->firstOrFail(); // $2.00

        // Pay $5.00 USD, ask for full change in USD ($3.00)
        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'items' => [['product_id' => $brownie->id, 'quantity' => 1]],
            'payments' => [['method' => 'divisas', 'currency' => 'USD', 'amount' => 5.00]],
            'change_currency' => 'USD',
        ])->assertCreated()
            ->assertJsonPath('sale.change_usd', '3.00')
            ->assertJsonPath('sale.change_bs', '0.00');

        // Pay $5.00 USD, ask for full change in BS (Bs 150.00)
        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'items' => [['product_id' => $brownie->id, 'quantity' => 1]],
            'payments' => [['method' => 'divisas', 'currency' => 'USD', 'amount' => 5.00]],
            'change_currency' => 'BS',
        ])->assertCreated()
            ->assertJsonPath('sale.change_usd', '0.00')
            ->assertJsonPath('sale.change_bs', '150.00');
    }

    public function test_sale_rejects_duplicate_pago_movil_reference_and_insufficient_stock(): void
    {
        $this->seed(DatabaseSeeder::class);

        $emprendedor = User::where('email', 'emprendedor@example.com')->firstOrFail();
        $token = auth('api')->login($emprendedor);
        $stand = Stand::where('slug', 'stand-demo-iw')->firstOrFail();
        $sticker = Product::where('sku', 'STK-003')->firstOrFail(); // $1.50 -> Bs 75.00

        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'items' => [['product_id' => $sticker->id, 'quantity' => 1]],
            'payments' => [[
                'method' => 'pago_movil',
                'currency' => 'BS',
                'amount' => 75.00,
                'reference' => 'PM-123456',
            ]],
        ])->assertCreated();

        // Check reference endpoint (duplicate vs available)
        $this->withToken($token)->getJson('/api/payments/check-pago-movil?reference=PM-123456')
            ->assertOk()
            ->assertJsonPath('is_duplicate', true);

        $this->withToken($token)->getJson('/api/payments/check-pago-movil?reference=PM-999999')
            ->assertOk()
            ->assertJsonPath('is_duplicate', false);

        // Missing reference on pago_movil -> 422
        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'items' => [['product_id' => $sticker->id, 'quantity' => 1]],
            'payments' => [[
                'method' => 'pago_movil',
                'currency' => 'BS',
                'amount' => 75.00,
            ]],
        ])->assertUnprocessable();

        // Duplicate pago_movil reference -> 422
        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'items' => [['product_id' => $sticker->id, 'quantity' => 1]],
            'payments' => [[
                'method' => 'pago_movil',
                'currency' => 'BS',
                'amount' => 75.00,
                'reference' => 'PM-123456',
            ]],
        ])->assertUnprocessable();

        // Insufficient stock -> 422
        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'items' => [['product_id' => $sticker->id, 'quantity' => 999]],
            'payments' => [[
                'method' => 'divisas',
                'currency' => 'USD',
                'amount' => 2000.00,
            ]],
        ])->assertUnprocessable();
    }

    public function test_auto_detects_rate_from_bcv_or_dolarapi_fallback(): void
    {
        $this->seed(DatabaseSeeder::class);
        ExchangeRate::query()->delete();

        Http::fake([
            'https://www.bcv.org.ve/*' => Http::sequence()
                ->push('<div id="dolar"><div><span>USD</span><strong> 939,3233 </strong></div></div>', 200)
                ->push('Error', 500)
                ->push('Error', 500),
            'https://ve.dolarapi.com/v1/dolares/oficial' => Http::response([
                'moneda' => 'USD',
                'fuente' => 'oficial',
                'promedio' => 941.15,
            ], 200),
        ]);

        $this->getJson('/api/exchange-rate/today')
            ->assertOk()
            ->assertJsonPath('rate', '939.3233')
            ->assertJsonPath('source', 'bcv');

        // Test fallback to DolarAPI when BCV fails on ?refresh=1
        $this->getJson('/api/exchange-rate/today?refresh=1')
            ->assertOk()
            ->assertJsonPath('rate', '941.1500');

        // Test organizador manual sync endpoint
        $organizador = User::where('email', 'organizador@example.com')->firstOrFail();
        $organizadorToken = auth('api')->login($organizador);

        $this->withToken($organizadorToken)->postJson('/api/exchange-rates/sync')
            ->assertOk()
            ->assertJsonPath('rate', '941.1500');
    }

    public function test_catalog_and_sales_support_colombian_pesos_cop(): void
    {
        $this->seed(DatabaseSeeder::class);

        // Seeded rate: Bs 50.00, COP 4200.00
        // Café Cold Brew: $3.50 -> Bs 175.00, COP 14700.00
        $this->getJson('/api/stands/stand-demo-iw/catalog')
            ->assertOk()
            ->assertJsonPath('exchange_rate.rate_cop', '4200.0000')
            ->assertJsonFragment([
                'sku' => 'CAF-001',
                'price_usd' => '3.50',
                'price_bs' => '175.00',
                'price_cop' => '14700.00',
            ]);

        $emprendedor = User::where('email', 'emprendedor@example.com')->firstOrFail();
        $token = auth('api')->login($emprendedor);
        $stand = Stand::where('slug', 'stand-demo-iw')->firstOrFail();
        $cafe = Product::where('sku', 'CAF-001')->firstOrFail(); // $3.50

        // Pay COP 21,000.00 ($5.00 USD) -> Total due $3.50 -> Change $1.50 (COP 6,300.00 or Bs 75.00)
        // Request mixed change: $1.00 USD + remaining $0.50 in Bs (Bs 25.00), or full change in COP
        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'items' => [['product_id' => $cafe->id, 'quantity' => 1]],
            'payments' => [[
                'method' => 'efectivo',
                'currency' => 'COP',
                'amount' => 21000.00,
            ]],
            'change_currency' => 'COP',
        ])->assertCreated()
            ->assertJsonPath('sale.total_usd', '3.50')
            ->assertJsonPath('sale.total_cop', '14700.00')
            ->assertJsonPath('sale.paid_usd', '5.00')
            ->assertJsonPath('sale.paid_cop', '21000.00')
            ->assertJsonPath('sale.change_cop', '6300.00')
            ->assertJsonPath('sale.change_usd', '0.00')
            ->assertJsonPath('sale.change_bs', '0.00');

        // Register a second sale and verify paginated sales listing and public receipt link
        $secondSale = $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'items' => [['product_id' => $cafe->id, 'quantity' => 1]],
            'payments' => [[
                'method' => 'divisas',
                'currency' => 'USD',
                'amount' => 3.50,
            ]],
        ])->assertCreated();

        $receiptToken = $secondSale->json('sale.receipt_token');
        $this->assertNotEmpty($receiptToken);

        $this->getJson("/api/receipts/{$receiptToken}")
            ->assertOk()
            ->assertJsonPath('receipt_token', $receiptToken)
            ->assertJsonPath('total_usd', '3.50');

        $this->withToken($token)->getJson('/api/sales?per_page=1&page=1')
            ->assertOk()
            ->assertJsonPath('per_page', 1)
            ->assertJsonPath('total', 2)
            ->assertJsonCount(1, 'data');
    }
}
