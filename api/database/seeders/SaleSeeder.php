<?php

namespace Database\Seeders;

use App\Models\ExchangeRate;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SalePayment;
use App\Models\Stand;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

class SaleSeeder extends Seeder
{
    /**
     * Number of days (back from today) that will receive demo sales.
     */
    private int $days = 30;

    /**
     * Average number of sales generated per day and per stand.
     */
    private int $salesPerDay = 3;

    private int $sequence = 0;

    /**
     * Generate demo sales with items and payments for every active stand.
     */
    public function run(): void
    {
        $stands = Stand::query()
            ->where('is_active', true)
            ->whereHas('products', fn($query) => $query->where('is_active', true))
            ->with([
                'user',
                'products' => fn($query) => $query->where('is_active', true)
                    ->with(['variants' => fn($variants) => $variants->where('is_active', true)]),
            ])
            ->get();

        if ($stands->isEmpty()) {
            $this->command?->warn('SaleSeeder: no hay stands activos con productos.');

            return;
        }

        Sale::where('client_sale_id', 'like', 'seed-sale-%')->delete();

        $rateModel = ExchangeRate::currentRate() ?? ExchangeRate::query()->latest('effective_date')->first();

        if (! $rateModel) {
            $this->command?->warn('SaleSeeder: no hay tasa de cambio. Ejecuta ExchangeRateSeeder primero.');

            return;
        }

        $rate = (float) $rateModel->rate;
        $rateCop = $rateModel->rate_cop !== null ? (float) $rateModel->rate_cop : 0.0;
        $created = 0;

        foreach ($stands as $stand) {
            /** @var Collection<int, Product> $products */
            $products = $stand->products;

            if ($products->isEmpty()) {
                continue;
            }

            $seller = $stand->user ?? User::query()->first();

            if (! $seller) {
                $this->command?->warn('SaleSeeder: no hay usuarios para asignar las ventas.');

                return;
            }

            for ($day = 0; $day < $this->days; $day++) {
                $salesToday = rand(max(1, $this->salesPerDay - 1), $this->salesPerDay + 1);

                for ($i = 0; $i < $salesToday; $i++) {
                    $this->createSale($stand, $seller, $products, $rate, $rateCop, $day);
                    $created++;
                }
            }
        }

        $this->command?->info("SaleSeeder: {$created} ventas de prueba generadas.");
    }

    /**
     * Build and persist one sale with its items and payments.
     *
     * @param  Collection<int, Product>  $products
     */
    private function createSale(
        Stand $stand,
        User $seller,
        Collection $products,
        float $rate,
        float $rateCop,
        int $daysAgo
    ): void {
        $soldAt = $this->randomSaleDate($daysAgo);
        $items = [];
        $totalUsd = 0.0;

        for ($line = 0, $lineCount = rand(1, 3); $line < $lineCount; $line++) {
            /** @var Product $product */
            $product = $products->random();
            $variant = $product->variants->isNotEmpty() ? $product->variants->random() : null;

            $unitUsd = $variant && $variant->price_usd !== null
                ? (float) $variant->price_usd
                : (float) $product->price_usd;
            $quantity = rand(1, 3);
            $subtotalUsd = round($unitUsd * $quantity, 2);
            $totalUsd = round($totalUsd + $subtotalUsd, 2);

            $items[] = [
                'product_id' => $product->id,
                'product_variant_id' => $variant?->id,
                'product_name' => $product->name,
                'color_name' => $variant?->color_name,
                'quantity' => $quantity,
                'unit_price_usd' => $unitUsd,
                'unit_price_bs' => round($unitUsd * $rate, 2),
                'unit_price_cop' => $rateCop > 0 ? round($unitUsd * $rateCop, 2) : 0,
                'subtotal_usd' => $subtotalUsd,
                'subtotal_bs' => round($subtotalUsd * $rate, 2),
                'subtotal_cop' => $rateCop > 0 ? round($subtotalUsd * $rateCop, 2) : 0,
            ];
        }

        $totalBs = round($totalUsd * $rate, 2);
        $totalCop = $rateCop > 0 ? round($totalUsd * $rateCop, 2) : 0.0;

        [$payments, $paidUsd, $paidBs, $paidCop, $changeUsd, $changeBs, $changeCop] =
            $this->buildPayments($totalUsd, $totalBs, $totalCop, $rate, $rateCop);

        $sale = Sale::create([
            'client_sale_id' => $this->nextClientSaleId($soldAt),
            'receipt_token' => (string) Str::uuid(),
            'stand_id' => $stand->id,
            'user_id' => $seller->id,
            'exchange_rate' => $rate,
            'exchange_rate_cop' => $rateCop > 0 ? $rateCop : null,
            'total_usd' => $totalUsd,
            'total_bs' => $totalBs,
            'total_cop' => $totalCop,
            'paid_usd' => $paidUsd,
            'paid_bs' => $paidBs,
            'paid_cop' => $paidCop,
            'change_usd' => $changeUsd,
            'change_bs' => $changeBs,
            'change_cop' => $changeCop,
            'status' => rand(1, 100) <= 6 ? Sale::STATUS_CANCELLED : Sale::STATUS_COMPLETED,
            'sold_at' => $soldAt,
        ]);

        $sale->items()->createMany($items);
        $sale->payments()->createMany($payments);
    }

    /**
     * Pick a sold_at date inside the last N days, with a plausible business hour.
     */
    private function randomSaleDate(int $daysAgo): Carbon
    {
        if ($daysAgo === 0) {
            return Carbon::now()->subMinutes(rand(5, 240));
        }

        return Carbon::today()
            ->subDays($daysAgo)
            ->setTime(rand(8, 19), rand(0, 59));
    }

    /**
     * Build one or two payments covering the sale total.
     *
     * @return array{0: array<int, array<string, mixed>>, 1: float, 2: float, 3: float, 4: float, 5: float, 6: float}
     */
    private function buildPayments(
        float $totalUsd,
        float $totalBs,
        float $totalCop,
        float $rate,
        float $rateCop
    ): array {
        if (rand(1, 100) <= 78) {
            $method = $this->pickMethod();
            $currency = $this->pickCurrency($method, $rateCop);
            $payments = [
                $this->makeSinglePayment($method, $currency, $totalUsd, $totalBs, $totalCop, $rate, $rateCop),
            ];
        } else {
            $portionUsd = round($totalUsd * rand(30, 65) / 100, 2);
            $firstMethod = rand(0, 1) === 1 ? SalePayment::METHOD_EFECTIVO : SalePayment::METHOD_PAGO_MOVIL;
            $secondMethod = rand(0, 1) === 1 ? SalePayment::METHOD_EFECTIVO : SalePayment::METHOD_DIVISAS;

            $payments = [
                $this->makePaymentAmount(
                    $firstMethod,
                    SalePayment::CURRENCY_BS,
                    round($portionUsd * $rate, 2),
                    $rate,
                    $rateCop
                ),
                $this->makePaymentAmount(
                    $secondMethod,
                    SalePayment::CURRENCY_USD,
                    round($totalUsd - $portionUsd, 2),
                    $rate,
                    $rateCop
                ),
            ];
        }

        $paidUsd = round(array_sum(array_column($payments, 'amount_usd')), 2);
        $paidBs = round(array_sum(array_column($payments, 'amount_bs')), 2);
        $paidCop = round(array_sum(array_column($payments, 'amount_cop')), 2);

        $changeTotalUsd = max(0.0, round($paidUsd - $totalUsd, 2));
        $changeUsd = 0.0;
        $changeBs = 0.0;
        $changeCop = 0.0;

        if ($changeTotalUsd > 0) {
            $isSingleUsd = count($payments) === 1 && $payments[0]['currency'] === SalePayment::CURRENCY_USD;

            if ($isSingleUsd) {
                $changeUsd = $changeTotalUsd;
            } elseif ($rateCop > 0 && rand(1, 100) <= 10) {
                $changeCop = round($changeTotalUsd * $rateCop, 2);
            } else {
                $changeBs = round($changeTotalUsd * $rate, 2);
            }
        }

        return [$payments, $paidUsd, $paidBs, $paidCop, $changeUsd, $changeBs, $changeCop];
    }

    /**
     * Create a single payment, rounding cash amounts up to produce change.
     */
    private function makeSinglePayment(
        string $method,
        string $currency,
        float $totalUsd,
        float $totalBs,
        float $totalCop,
        float $rate,
        float $rateCop
    ): array {
        $amount = match ($currency) {
            SalePayment::CURRENCY_USD => $method === SalePayment::METHOD_EFECTIVO && rand(0, 1) === 1
                ? ceil($totalUsd)
                : $totalUsd,
            SalePayment::CURRENCY_COP => $method === SalePayment::METHOD_EFECTIVO && rand(0, 1) === 1
                ? ceil($totalCop / 10) * 10
                : $totalCop,
            default => $method === SalePayment::METHOD_EFECTIVO && rand(0, 1) === 1
                ? ceil($totalBs / 5) * 5
                : $totalBs,
        };

        return $this->makePaymentAmount($method, $currency, round($amount, 2), $rate, $rateCop);
    }

    /**
     * Convert an amount expressed in the given currency to all three currencies.
     *
     * @return array<string, mixed>
     */
    private function makePaymentAmount(
        string $method,
        string $currency,
        float $amount,
        float $rate,
        float $rateCop
    ): array {
        $amountUsd = match ($currency) {
            SalePayment::CURRENCY_USD => $amount,
            SalePayment::CURRENCY_COP => $rateCop > 0 ? round($amount / $rateCop, 2) : 0.0,
            default => round($amount / $rate, 2),
        };

        return [
            'method' => $method,
            'currency' => $currency,
            'amount' => $amount,
            'amount_usd' => $amountUsd,
            'amount_bs' => match ($currency) {
                SalePayment::CURRENCY_BS => $amount,
                default => round($amountUsd * $rate, 2),
            },
            'amount_cop' => match ($currency) {
                SalePayment::CURRENCY_COP => $amount,
                default => $rateCop > 0 ? round($amountUsd * $rateCop, 2) : 0.0,
            },
            'reference' => $method === SalePayment::METHOD_PAGO_MOVIL ? $this->nextPagoMovilReference() : null,
        ];
    }

    private function pickMethod(): string
    {
        return match (rand(1, 100)) {
            1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
            21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40,
            41, 42, 43, 44, 45 => SalePayment::METHOD_EFECTIVO,
            46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65,
            66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80 => SalePayment::METHOD_PAGO_MOVIL,
            default => SalePayment::METHOD_DIVISAS,
        };
    }

    private function pickCurrency(string $method, float $rateCop): string
    {
        if ($method === SalePayment::METHOD_DIVISAS) {
            return SalePayment::CURRENCY_USD;
        }

        if ($method === SalePayment::METHOD_PAGO_MOVIL) {
            return SalePayment::CURRENCY_BS;
        }

        $roll = rand(1, 100);

        if ($roll <= 55) {
            return SalePayment::CURRENCY_USD;
        }

        if ($roll <= 90 || $rateCop <= 0) {
            return SalePayment::CURRENCY_BS;
        }

        return SalePayment::CURRENCY_COP;
    }

    private function nextPagoMovilReference(): string
    {
        return 'PM-' . str_pad((string) ++$this->sequence, 5, '0', STR_PAD_LEFT) . '-' . Str::upper(Str::random(6));
    }

    private function nextClientSaleId(Carbon $soldAt): string
    {
        return 'seed-sale-' . $soldAt->format('Ymd') . '-' . str_pad((string) ++$this->sequence, 6, '0', STR_PAD_LEFT);
    }
}
