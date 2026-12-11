<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ExchangeRate;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Role;
use App\Models\Sale;
use App\Models\SalePayment;
use App\Models\Stand;
use App\Models\User;
use App\Services\BcvRateService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class SaleController extends Controller
{
    public function __construct(private readonly BcvRateService $bcvRateService) {}
    /**
     * List sales (organizador sees all, emprendedor sees own stands).
     */
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $query = Sale::with(['stand:id,name,slug,category', 'user:id,name', 'items', 'payments'])
            ->latest('sold_at')
            ->latest('id');

        if (! $user->hasRole(Role::ORGANIZADOR)) {
            $standIds = $user->stands()->pluck('id');
            $query->whereIn('stand_id', $standIds);
        } elseif ($request->filled('stand_id')) {
            $query->where('stand_id', $request->integer('stand_id'));
        }

        if ($request->filled('date')) {
            $query->whereDate('sold_at', $request->string('date')->toString());
        }

        $perPage = max(1, min(100, $request->integer('per_page', 15)));

        return response()->json($query->paginate($perPage)->withQueryString());
    }

    /**
     * Show a single sale.
     */
    public function show(Request $request, Sale $sale): JsonResponse
    {
        if (! $this->canAccessStand($request->user(), $sale->stand)) {
            return response()->json(['message' => 'No autorizado para ver esta venta.'], 403);
        }

        return response()->json($sale->load(['stand:id,name,slug,category', 'user:id,name', 'items', 'payments']));
    }

    /**
     * Public receipt endpoint accessible via shareable receipt_token link.
     */
    public function receipt(string $receiptToken): JsonResponse
    {
        $sale = Sale::where('receipt_token', $receiptToken)
            ->with(['stand:id,name,slug,category', 'user:id,name', 'items', 'payments'])
            ->firstOrFail();

        return response()->json($sale);
    }

    /**
     * Register a sale: prices in USD, converted to Bs via BCV daily rate,
     * supports multiple payment methods, duplicate pago_movil detection,
     * mixed change in USD/Bs, and atomic stock decrement.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'stand_id' => ['required', 'integer', 'exists:stands,id'],
            'client_sale_id' => ['nullable', 'string', 'max:100'],
            'sold_at' => ['nullable', 'date'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer', 'exists:products,id'],
            'items.*.product_variant_id' => ['nullable', 'integer', 'exists:product_variants,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'payments' => ['required', 'array', 'min:1'],
            'payments.*.method' => ['required', 'string', Rule::in([
                SalePayment::METHOD_EFECTIVO,
                SalePayment::METHOD_PAGO_MOVIL,
                SalePayment::METHOD_DIVISAS,
            ])],
            'payments.*.currency' => ['required', 'string', Rule::in([
                SalePayment::CURRENCY_USD,
                SalePayment::CURRENCY_BS,
                SalePayment::CURRENCY_COP,
            ])],
            'payments.*.amount' => ['required', 'numeric', 'gt:0'],
            'payments.*.reference' => ['nullable', 'string', 'max:100'],
            'change_currency' => ['sometimes', 'string', Rule::in(['USD', 'BS', 'COP', 'MIXTO'])],
            'change_usd' => ['sometimes', 'numeric', 'min:0'],
            'change_cop' => ['sometimes', 'numeric', 'min:0'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $stand = Stand::findOrFail($validated['stand_id']);

        if (! $this->canAccessStand($user, $stand)) {
            return response()->json(['message' => 'No autorizado para registrar ventas en este stand.'], 403);
        }

        if (! empty($validated['client_sale_id'])) {
            $existing = Sale::where('client_sale_id', $validated['client_sale_id'])->first();
            if ($existing) {
                return response()->json([
                    'already_synced' => true,
                    'sale' => $existing->load(['stand:id,name,slug', 'items', 'payments']),
                ], 200);
            }
        }

        $exchangeRateModel = $this->bcvRateService->getOrFetchTodayRate();
        if (! $exchangeRateModel) {
            return response()->json(['message' => 'No hay tasa BCV configurada para calcular la venta.'], 422);
        }
        $rate = (float) $exchangeRateModel->rate;
        $rateCop = $exchangeRateModel->rate_cop ? (float) $exchangeRateModel->rate_cop : 0.0;

        foreach ($validated['payments'] as $payment) {
            if ($payment['currency'] === SalePayment::CURRENCY_COP && $rateCop <= 0) {
                return response()->json(['message' => 'No hay tasa de pesos colombianos (COP) configurada.'], 422);
            }
        }
        if (($validated['change_currency'] ?? null) === 'COP' || ! empty($validated['change_cop'])) {
            if ($rateCop <= 0) {
                return response()->json(['message' => 'No hay tasa de pesos colombianos (COP) configurada para el vuelto.'], 422);
            }
        }

        if ($duplicateMessage = $this->checkDuplicatePagoMovil($validated['payments'])) {
            return response()->json(['message' => $duplicateMessage], 422);
        }

        try {
            $result = DB::transaction(function () use ($validated, $stand, $user, $rate, $rateCop) {
                $totalUsd = 0.0;
                $preparedItems = [];

                foreach ($validated['items'] as $itemData) {
                    /** @var Product $product */
                    $product = Product::findOrFail($itemData['product_id']);

                    if ($product->stand_id !== $stand->id) {
                        throw new InvalidArgumentException("El producto '{$product->name}' no pertenece al stand seleccionado.");
                    }

                    if (! $product->is_active) {
                        throw new InvalidArgumentException("El producto '{$product->name}' no está activo.");
                    }

                    $qty = (int) $itemData['quantity'];
                    $variantId = $itemData['product_variant_id'] ?? null;
                    $colorName = null;
                    $unitUsd = (float) $product->price_usd;

                    if ($variantId) {
                        /** @var ProductVariant $variant */
                        $variant = ProductVariant::findOrFail($variantId);
                        if ($variant->product_id !== $product->id) {
                            throw new InvalidArgumentException("La variación de color seleccionada no pertenece a '{$product->name}'.");
                        }
                        if (! $variant->is_active) {
                            throw new InvalidArgumentException("La variación '{$variant->color_name}' no está activa.");
                        }

                        $variant->decrementStockForSale($qty, $user->id, "Venta ({$variant->color_name})");
                        $colorName = $variant->color_name;
                        if ($variant->price_usd !== null) {
                            $unitUsd = (float) $variant->price_usd;
                        }
                    } else {
                        if ($product->variants()->where('is_active', true)->exists()) {
                            throw new InvalidArgumentException("Debe seleccionar una variación de color (product_variant_id) para '{$product->name}'.");
                        }
                        $product->decrementStockForSale($qty, $user->id, 'Venta');
                    }

                    $unitBs = round($unitUsd * $rate, 2);
                    $unitCop = $rateCop > 0 ? round($unitUsd * $rateCop, 2) : 0.0;
                    $subtotalUsd = round($unitUsd * $qty, 2);
                    $subtotalBs = round($subtotalUsd * $rate, 2);
                    $subtotalCop = $rateCop > 0 ? round($subtotalUsd * $rateCop, 2) : 0.0;

                    $totalUsd = round($totalUsd + $subtotalUsd, 2);

                    $preparedItems[] = [
                        'product_id' => $product->id,
                        'product_variant_id' => $variantId,
                        'product_name' => $product->name,
                        'color_name' => $colorName,
                        'quantity' => $qty,
                        'unit_price_usd' => $unitUsd,
                        'unit_price_bs' => $unitBs,
                        'unit_price_cop' => $unitCop,
                        'subtotal_usd' => $subtotalUsd,
                        'subtotal_bs' => $subtotalBs,
                        'subtotal_cop' => $subtotalCop,
                    ];
                }

                $totalBs = round($totalUsd * $rate, 2);
                $totalCop = $rateCop > 0 ? round($totalUsd * $rateCop, 2) : 0.0;

                $paidUsd = 0.0;
                $paidBs = 0.0;
                $paidCop = 0.0;
                $preparedPayments = [];

                foreach ($validated['payments'] as $payment) {
                    $amount = round((float) $payment['amount'], 2);
                    if ($payment['currency'] === SalePayment::CURRENCY_USD) {
                        $amountUsd = $amount;
                        $amountBs = round($amount * $rate, 2);
                        $amountCop = $rateCop > 0 ? round($amount * $rateCop, 2) : 0.0;
                    } elseif ($payment['currency'] === SalePayment::CURRENCY_COP) {
                        $amountCop = $amount;
                        $amountUsd = round($amount / $rateCop, 2);
                        $amountBs = round($amountUsd * $rate, 2);
                    } else {
                        $amountBs = $amount;
                        $amountUsd = round($amount / $rate, 2);
                        $amountCop = $rateCop > 0 ? round($amountUsd * $rateCop, 2) : 0.0;
                    }

                    $paidUsd = round($paidUsd + $amountUsd, 2);
                    $paidBs = round($paidBs + $amountBs, 2);
                    $paidCop = round($paidCop + $amountCop, 2);

                    $preparedPayments[] = [
                        'method' => $payment['method'],
                        'currency' => $payment['currency'],
                        'amount' => $amount,
                        'amount_usd' => $amountUsd,
                        'amount_bs' => $amountBs,
                        'amount_cop' => $amountCop,
                        'reference' => $payment['reference'] ?? null,
                    ];
                }

                if ($paidUsd + 0.01 < $totalUsd) {
                    throw new InvalidArgumentException(
                        sprintf('Monto pagado insuficiente. Total: $%.2f (Bs %.2f), Pagado: $%.2f.', $totalUsd, $totalBs, $paidUsd)
                    );
                }

                $changeTotalUsd = max(0.0, round($paidUsd - $totalUsd, 2));
                $changeTotalBs = round($changeTotalUsd * $rate, 2);
                $changeTotalCop = $rateCop > 0 ? round($changeTotalUsd * $rateCop, 2) : 0.0;

                [$changeUsd, $changeBs, $changeCop] = $this->resolveChangeDistribution(
                    $changeTotalUsd,
                    $changeTotalBs,
                    $changeTotalCop,
                    $rate,
                    $rateCop,
                    $validated
                );

                $sale = Sale::create([
                    'client_sale_id' => $validated['client_sale_id'] ?? null,
                    'stand_id' => $stand->id,
                    'user_id' => $user->id,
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
                    'status' => Sale::STATUS_COMPLETED,
                    'sold_at' => $validated['sold_at'] ?? now(),
                ]);

                $sale->items()->createMany($preparedItems);
                $sale->payments()->createMany($preparedPayments);

                return [
                    'sale' => $sale->load(['stand:id,name,slug', 'items', 'payments']),
                    'change_summary' => [
                        'total_change_usd' => number_format($changeTotalUsd, 2, '.', ''),
                        'total_change_bs' => number_format($changeTotalBs, 2, '.', ''),
                        'total_change_cop' => number_format($changeTotalCop, 2, '.', ''),
                        'change_usd' => number_format($changeUsd, 2, '.', ''),
                        'change_bs' => number_format($changeBs, 2, '.', ''),
                        'change_cop' => number_format($changeCop, 2, '.', ''),
                    ],
                ];
            });
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json($result, 201);
    }

    /**
     * Resolve how change is distributed between USD, Bs, and COP.
     *
     * @param  array<string, mixed>  $validated
     * @return array{0: float, 1: float, 2: float}
     */
    private function resolveChangeDistribution(
        float $changeTotalUsd,
        float $changeTotalBs,
        float $changeTotalCop,
        float $rate,
        float $rateCop,
        array $validated
    ): array {
        if ($changeTotalUsd <= 0.0) {
            return [0.0, 0.0, 0.0];
        }

        if (array_key_exists('change_usd', $validated) || array_key_exists('change_cop', $validated)) {
            $requestedChangeUsd = round((float) ($validated['change_usd'] ?? 0), 2);
            $requestedChangeCop = round((float) ($validated['change_cop'] ?? 0), 2);
            $copInUsd = ($rateCop > 0 && $requestedChangeCop > 0) ? ($requestedChangeCop / $rateCop) : 0.0;
            $usedUsd = round($requestedChangeUsd + $copInUsd, 2);

            if ($usedUsd > $changeTotalUsd + 0.01) {
                throw new InvalidArgumentException(
                    sprintf('El vuelto solicitado ($%.2f eq.) supera el vuelto total ($%.2f).', $usedUsd, $changeTotalUsd)
                );
            }

            $remainingUsd = max(0.0, round($changeTotalUsd - $usedUsd, 2));
            $changeBs = round($remainingUsd * $rate, 2);

            return [$requestedChangeUsd, $changeBs, $requestedChangeCop];
        }

        $currency = $validated['change_currency'] ?? 'BS';

        if ($currency === 'USD') {
            return [$changeTotalUsd, 0.0, 0.0];
        }

        if ($currency === 'COP') {
            return [0.0, 0.0, $changeTotalCop];
        }

        return [0.0, $changeTotalBs, 0.0];
    }

    /**
     * Detect duplicate pago_movil references in the request or database.
     *
     * @param  array<int, array<string, mixed>>  $payments
     */
    private function checkDuplicatePagoMovil(array $payments): ?string
    {
        $seen = [];

        foreach ($payments as $payment) {
            if ($payment['method'] !== SalePayment::METHOD_PAGO_MOVIL) {
                continue;
            }

            $ref = trim((string) ($payment['reference'] ?? ''));
            if ($ref === '') {
                return 'La referencia es obligatoria para pagos por pago móvil.';
            }

            if (isset($seen[$ref])) {
                return "La referencia de pago móvil '{$ref}' está duplicada en la solicitud.";
            }
            $seen[$ref] = true;

            $exists = SalePayment::where('method', SalePayment::METHOD_PAGO_MOVIL)
                ->where('reference', $ref)
                ->exists();

            if ($exists) {
                return "La referencia de pago móvil '{$ref}' ya fue registrada en otra venta.";
            }
        }

        return null;
    }

    /**
     * Check if a pago_movil reference has already been used.
     */
    public function checkPagoMovilReference(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'reference' => ['required', 'string', 'max:100'],
        ]);

        $ref = trim($validated['reference']);

        $exists = SalePayment::where('method', SalePayment::METHOD_PAGO_MOVIL)
            ->where('reference', $ref)
            ->exists();

        return response()->json([
            'reference' => $ref,
            'is_duplicate' => $exists,
            'message' => $exists
                ? "La referencia de pago móvil '{$ref}' ya fue registrada en otra venta."
                : 'Referencia disponible.',
        ]);
    }

    private function canAccessStand(User $user, Stand $stand): bool
    {
        return $user->hasRole(Role::ORGANIZADOR) || $stand->user_id === $user->id;
    }
}
