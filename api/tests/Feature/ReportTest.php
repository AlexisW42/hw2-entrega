<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Role;
use App\Models\Stand;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReportTest extends TestCase
{
    use RefreshDatabase;

    public function test_stand_report_supports_day_week_and_month_periods(): void
    {
        $this->seed(DatabaseSeeder::class);

        $emprendedor = User::where('email', 'emprendedor@example.com')->firstOrFail();
        $token = auth('api')->login($emprendedor);
        $stand = Stand::where('slug', 'stand-demo-iw')->firstOrFail();
        $cafe = Product::where('sku', 'CAF-001')->firstOrFail(); // $3.50

        // Sale 1: today (2026-12-11 Friday) -> $7.00
        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'sold_at' => '2026-12-11 10:00:00',
            'items' => [['product_id' => $cafe->id, 'quantity' => 2]],
            'payments' => [['method' => 'divisas', 'currency' => 'USD', 'amount' => 7.00]],
        ])->assertCreated();

        // Sale 2: earlier same week (2026-12-08 Tuesday) -> $3.50
        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'sold_at' => '2026-12-08 14:00:00',
            'items' => [['product_id' => $cafe->id, 'quantity' => 1]],
            'payments' => [['method' => 'efectivo', 'currency' => 'BS', 'amount' => 175.00]],
        ])->assertCreated();

        // Sale 3: earlier same month, previous week (2026-12-02) -> $3.50
        $this->withToken($token)->postJson('/api/sales', [
            'stand_id' => $stand->id,
            'sold_at' => '2026-12-02 11:00:00',
            'items' => [['product_id' => $cafe->id, 'quantity' => 1]],
            'payments' => [['method' => 'efectivo', 'currency' => 'COP', 'amount' => 14700.00]],
        ])->assertCreated();

        // Day report (2026-12-11): 1 sale, $7.00
        $this->withToken($token)
            ->getJson("/api/reports/stand/{$stand->id}?period=day&date=2026-12-11")
            ->assertOk()
            ->assertJsonPath('period', 'day')
            ->assertJsonPath('summary.sales_count', 1)
            ->assertJsonPath('summary.units_sold', 2)
            ->assertJsonPath('summary.total_usd', '7.00');

        // Week report (2026-12-07..2026-12-13): 2 sales, $10.50
        $this->withToken($token)
            ->getJson("/api/reports/stand/{$stand->id}?period=week&date=2026-12-11")
            ->assertOk()
            ->assertJsonPath('period', 'week')
            ->assertJsonPath('range.from', '2026-12-07')
            ->assertJsonPath('range.to', '2026-12-13')
            ->assertJsonPath('summary.sales_count', 2)
            ->assertJsonPath('summary.units_sold', 3)
            ->assertJsonPath('summary.total_usd', '10.50')
            ->assertJsonCount(2, 'daily_breakdown');

        // Month report (2026-12-01..2026-12-31): 3 sales, $14.00
        $this->withToken($token)
            ->getJson("/api/reports/stand/{$stand->id}?period=month&date=2026-12-11")
            ->assertOk()
            ->assertJsonPath('period', 'month')
            ->assertJsonPath('range.from', '2026-12-01')
            ->assertJsonPath('range.to', '2026-12-31')
            ->assertJsonPath('summary.sales_count', 3)
            ->assertJsonPath('summary.units_sold', 4)
            ->assertJsonPath('summary.total_usd', '14.00')
            ->assertJsonCount(3, 'by_currency');
    }

    public function test_general_report_is_organizer_only_and_aggregates_all_stands(): void
    {
        $this->seed(DatabaseSeeder::class);

        $emprendedor = User::where('email', 'emprendedor@example.com')->firstOrFail();
        $emprendedorToken = auth('api')->login($emprendedor);
        $stand1 = Stand::where('slug', 'stand-demo-iw')->firstOrFail();
        $cafe = Product::where('sku', 'CAF-001')->firstOrFail(); // $3.50

        // Another emprendedor + stand
        $otherEmprendedor = User::factory()->create();
        $otherEmprendedor->assignRole(Role::EMPRENDEDOR);
        $otherToken = auth('api')->login($otherEmprendedor);

        $stand2Id = $this->withToken($otherToken)->postJson('/api/stands', [
            'name' => 'Stand Dos',
        ])->assertCreated()->json('id');

        $prod2Id = $this->withToken($otherToken)->postJson('/api/products', [
            'stand_id' => $stand2Id,
            'name' => 'Jugo Natural',
            'price_usd' => 4.00,
            'stock' => 10,
        ])->assertCreated()->json('id');

        // Emprendedor cannot view general report or another stand's report
        $this->app['tymon.jwt']->unsetToken();
        $this->app['auth']->forgetGuards();
        $this->withToken($emprendedorToken)->getJson('/api/reports/general')->assertForbidden();
        $this->withToken($emprendedorToken)->getJson("/api/reports/stand/{$stand2Id}")->assertForbidden();

        // Register 1 sale in each stand
        $this->withToken($emprendedorToken)->postJson('/api/sales', [
            'stand_id' => $stand1->id,
            'sold_at' => '2026-12-11 12:00:00',
            'items' => [['product_id' => $cafe->id, 'quantity' => 1]],
            'payments' => [['method' => 'divisas', 'currency' => 'USD', 'amount' => 3.50]],
        ])->assertCreated();

        $this->app['tymon.jwt']->unsetToken();
        $this->app['auth']->forgetGuards();
        $this->withToken($otherToken)->postJson('/api/sales', [
            'stand_id' => $stand2Id,
            'sold_at' => '2026-12-11 12:30:00',
            'items' => [['product_id' => $prod2Id, 'quantity' => 2]],
            'payments' => [['method' => 'divisas', 'currency' => 'USD', 'amount' => 8.00]],
        ])->assertCreated();

        $organizador = User::where('email', 'organizador@example.com')->firstOrFail();
        $organizadorToken = auth('api')->login($organizador);

        $this->app['tymon.jwt']->unsetToken();
        $this->app['auth']->forgetGuards();
        $this->withToken($organizadorToken)
            ->getJson('/api/reports/general?period=day&date=2026-12-11')
            ->assertOk()
            ->assertJsonPath('summary.stands_with_sales', 2)
            ->assertJsonPath('summary.sales_count', 2)
            ->assertJsonPath('summary.units_sold', 3)
            ->assertJsonPath('summary.total_usd', '11.50')
            ->assertJsonCount(2, 'by_stand');
    }
}
