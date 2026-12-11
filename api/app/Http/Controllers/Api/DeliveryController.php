<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Delivery;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Role;
use App\Models\Stand;
use App\Models\User;
use App\Services\BcvRateService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class DeliveryController extends Controller
{
    public function __construct(private readonly BcvRateService $bcvRateService) {}

    /**
     * List deliveries (organizador sees all, emprendedor sees own stands).
     */
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $query = Delivery::with(['stand:id,name,slug', 'user:id,name', 'items'])
            ->latest('id');

        if (! $user->hasRole(Role::ORGANIZADOR)) {
            $query->whereIn('stand_id', $user->stands()->pluck('id'));
        } elseif ($request->filled('stand_id')) {
            $query->where('stand_id', $request->integer('stand_id'));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status')->toString());
        }

        $perPage = max(1, min(100, $request->integer('per_page', 15)));

        return response()->json($query->paginate($perPage)->withQueryString());
    }

    /**
     * Public delivery request from a stand's QR catalog.
     */
    public function storePublic(Request $request, Stand $stand): JsonResponse
    {
        if (! $stand->is_active) {
            return response()->json(['message' => 'Stand no disponible.'], 404);
        }

        $validated = $this->validateDeliveryPayload($request, false);

        return $this->createDelivery($stand, $validated, null, Delivery::SOURCE_CATALOG);
    }

    /**
     * Manual delivery registration by emprendedor/organizador (e.g. WhatsApp/Instagram order).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $this->validateDeliveryPayload($request, true);
        $stand = Stand::findOrFail($validated['stand_id']);
        /** @var User $user */
        $user = $request->user();

        if (! $this->canAccessStand($user, $stand)) {
            return response()->json(['message' => 'No autorizado para registrar delivery en este stand.'], 403);
        }

        return $this->createDelivery($stand, $validated, $user->id, Delivery::SOURCE_MANUAL);
    }

    /**
     * Update delivery status (por_enviar | enviado).
     */
    public function updateStatus(Request $request, Delivery $delivery): JsonResponse
    {
        if (! $this->canAccessStand($request->user(), $delivery->stand)) {
            return response()->json(['message' => 'No autorizado para actualizar este delivery.'], 403);
        }

        $validated = $request->validate([
            'status' => ['required', 'string', Rule::in([
                Delivery::STATUS_POR_ENVIAR,
                Delivery::STATUS_ENVIADO,
            ])],
        ]);

        $delivery->update([
            'status' => $validated['status'],
            'sent_at' => $validated['status'] === Delivery::STATUS_ENVIADO ? now() : null,
        ]);

        return response()->json($delivery->load(['stand:id,name,slug', 'user:id,name', 'items']));
    }

    /**
     * Delete a delivery record.
     */
    public function destroy(Request $request, Delivery $delivery): JsonResponse
    {
        if (! $this->canAccessStand($request->user(), $delivery->stand)) {
            return response()->json(['message' => 'No autorizado para eliminar este delivery.'], 403);
        }

        $delivery->delete();

        return response()->json(null, 204);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateDeliveryPayload(Request $request, bool $includeStandAndStatus): array
    {
        $rules = [
            'customer_name' => ['required', 'string', 'max:255'],
            'customer_phone' => ['required', 'string', 'max:50'],
            'address_text' => ['required', 'string', 'max:1000'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer', 'exists:products,id'],
            'items.*.product_variant_id' => ['nullable', 'integer', 'exists:product_variants,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
        ];

        if ($includeStandAndStatus) {
            $rules['stand_id'] = ['required', 'integer', 'exists:stands,id'];
            $rules['status'] = ['sometimes', 'string', Rule::in([
                Delivery::STATUS_POR_ENVIAR,
                Delivery::STATUS_ENVIADO,
            ])];
        }

        return $request->validate($rules);
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function createDelivery(Stand $stand, array $validated, ?int $userId, string $source): JsonResponse
    {
        $exchangeRateModel = $this->bcvRateService->getOrFetchTodayRate();
        if (! $exchangeRateModel) {
            return response()->json(['message' => 'No hay tasa BCV configurada.'], 422);
        }

        $rate = (float) $exchangeRateModel->rate;
        $rateCop = $exchangeRateModel->rate_cop ? (float) $exchangeRateModel->rate_cop : 0.0;
        $status = $validated['status'] ?? Delivery::STATUS_POR_ENVIAR;

        try {
            $delivery = DB::transaction(function () use ($stand, $validated, $userId, $source, $rate, $rateCop, $status): Delivery {
                $totalUsd = 0.0;
                $preparedItems = [];

                foreach ($validated['items'] as $itemData) {
                    /** @var Product $product */
                    $product = Product::findOrFail($itemData['product_id']);

                    if ($product->stand_id !== $stand->id) {
                        throw new InvalidArgumentException("El producto '{$product->name}' no pertenece a este stand.");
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
                            throw new InvalidArgumentException("La variación seleccionada no pertenece a '{$product->name}'.");
                        }
                        $variant->decrementStockForSale($qty, $userId, "Delivery ({$variant->color_name})");
                        $colorName = $variant->color_name;
                        if ($variant->price_usd !== null) {
                            $unitUsd = (float) $variant->price_usd;
                        }
                    } else {
                        if ($product->variants()->where('is_active', true)->exists()) {
                            throw new InvalidArgumentException("Debe seleccionar un color para '{$product->name}'.");
                        }
                        $product->decrementStockForSale($qty, $userId, 'Delivery');
                    }

                    $subtotalUsd = round($unitUsd * $qty, 2);
                    $totalUsd = round($totalUsd + $subtotalUsd, 2);

                    $preparedItems[] = [
                        'product_id' => $product->id,
                        'product_variant_id' => $variantId,
                        'product_name' => $product->name,
                        'color_name' => $colorName,
                        'quantity' => $qty,
                        'unit_price_usd' => $unitUsd,
                        'subtotal_usd' => $subtotalUsd,
                    ];
                }

                $delivery = Delivery::create([
                    'stand_id' => $stand->id,
                    'user_id' => $userId,
                    'source' => $source,
                    'customer_name' => $validated['customer_name'],
                    'customer_phone' => $validated['customer_phone'],
                    'address_text' => $validated['address_text'],
                    'latitude' => $validated['latitude'] ?? null,
                    'longitude' => $validated['longitude'] ?? null,
                    'notes' => $validated['notes'] ?? null,
                    'status' => $status,
                    'exchange_rate' => $rate,
                    'exchange_rate_cop' => $rateCop > 0 ? $rateCop : null,
                    'total_usd' => $totalUsd,
                    'total_bs' => round($totalUsd * $rate, 2),
                    'total_cop' => $rateCop > 0 ? round($totalUsd * $rateCop, 2) : 0.0,
                    'sent_at' => $status === Delivery::STATUS_ENVIADO ? now() : null,
                ]);

                $delivery->items()->createMany($preparedItems);

                return $delivery->load(['stand:id,name,slug', 'user:id,name', 'items']);
            });
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json($delivery, 201);
    }

    private function canAccessStand(User $user, Stand $stand): bool
    {
        return $user->hasRole(Role::ORGANIZADOR) || $stand->user_id === $user->id;
    }
}
