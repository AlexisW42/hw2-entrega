<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ExchangeRate;
use App\Models\Product;
use App\Models\Role;
use App\Models\Stand;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class ProductController extends Controller
{
    /**
     * List catalog products (public, filterable by stand).
     */
    public function index(Request $request): JsonResponse
    {
        $query = Product::with('stand:id,name,slug')->orderBy('name');

        if ($request->filled('stand_id')) {
            $query->where('stand_id', $request->integer('stand_id'));
        }

        if ($request->filled('stand_slug')) {
            $slug = $request->string('stand_slug')->toString();
            $query->whereHas('stand', fn($q) => $q->where('slug', $slug));
        }

        if ($request->boolean('only_active', true)) {
            $query->where('is_active', true);
        }

        if ($request->boolean('only_available')) {
            $query->where('stock', '>', 0);
        }

        $perPage = max(1, min(100, $request->integer('per_page', 15)));
        $rate = ExchangeRate::currentRate();
        $products = $query->paginate($perPage)->withQueryString();
        $products->getCollection()->transform(fn(Product $product) => $this->appendConvertedPrices($product, $rate));

        return response()->json($products);
    }

    /**
     * Create a new product in a stand.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'stand_id' => ['required', 'integer', 'exists:stands,id'],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'sku' => ['nullable', 'string', 'max:100'],
            'price_usd' => ['required', 'numeric', 'min:0'],
            'stock' => ['sometimes', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
            'image_url' => ['nullable', 'url', 'max:500'],
        ]);

        $stand = Stand::findOrFail($validated['stand_id']);
        /** @var User $user */
        $user = $request->user();

        if (! $this->canManageStand($user, $stand)) {
            return response()->json(['message' => 'No autorizado para agregar productos a este stand.'], 403);
        }

        $initialStock = (int) ($validated['stock'] ?? 0);

        $product = Product::create([
            'stand_id' => $stand->id,
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'sku' => $validated['sku'] ?? null,
            'price_usd' => $validated['price_usd'],
            'stock' => 0,
            'is_active' => $validated['is_active'] ?? true,
            'image_url' => $validated['image_url'] ?? null,
        ]);

        if ($initialStock > 0) {
            $product->adjustStock($initialStock, StockMovement::TYPE_IN, $user->id, 'Stock inicial');
        }

        return response()->json($product->fresh('stand:id,name,slug'), 201);
    }

    /**
     * Show a single product (public).
     */
    public function show(Product $product): JsonResponse
    {
        $rate = ExchangeRate::currentRate();

        return response()->json(
            $this->appendConvertedPrices($product->load('stand:id,name,slug'), $rate)
        );
    }

    /**
     * Update product details (stock is managed via adjustStock endpoint).
     */
    public function update(Request $request, Product $product): JsonResponse
    {
        if (! $this->canManageStand($request->user(), $product->stand)) {
            return response()->json(['message' => 'No autorizado para modificar este producto.'], 403);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'sku' => ['nullable', 'string', 'max:100'],
            'price_usd' => ['sometimes', 'numeric', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
            'image_url' => ['nullable', 'url', 'max:500'],
        ]);

        $product->update($validated);

        return response()->json($product->load('stand:id,name,slug'));
    }

    /**
     * Delete a product.
     */
    public function destroy(Request $request, Product $product): JsonResponse
    {
        if (! $this->canManageStand($request->user(), $product->stand)) {
            return response()->json(['message' => 'No autorizado para eliminar este producto.'], 403);
        }

        $product->delete();

        return response()->json(null, 204);
    }

    /**
     * Adjust product stock (in, out, or direct adjustment).
     */
    public function adjustStock(Request $request, Product $product): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $this->canManageStand($user, $product->stand)) {
            return response()->json(['message' => 'No autorizado para ajustar el stock de este producto.'], 403);
        }

        $validated = $request->validate([
            'type' => ['required', 'string', Rule::in([
                StockMovement::TYPE_IN,
                StockMovement::TYPE_OUT,
                StockMovement::TYPE_ADJUSTMENT,
            ])],
            'quantity' => ['required', 'integer'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $movement = $product->adjustStock(
                $validated['quantity'],
                $validated['type'],
                $user->id,
                $validated['reason'] ?? null
            );
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json([
            'product' => $product->fresh('stand:id,name,slug'),
            'movement' => $movement,
        ]);
    }

    /**
     * List stock movements for a product.
     */
    public function stockMovements(Request $request, Product $product): JsonResponse
    {
        if (! $this->canManageStand($request->user(), $product->stand)) {
            return response()->json(['message' => 'No autorizado para ver movimientos de este producto.'], 403);
        }

        $movements = $product->stockMovements()
            ->with('user:id,name')
            ->latest('id')
            ->get();

        return response()->json($movements);
    }

    private function appendConvertedPrices(Product $product, ?ExchangeRate $rate): Product
    {
        $priceUsd = (float) $product->price_usd;
        $product->setAttribute('price_bs', $rate ? number_format(round($priceUsd * (float) $rate->rate, 2), 2, '.', '') : null);
        $product->setAttribute('price_cop', ($rate && $rate->rate_cop) ? number_format(round($priceUsd * (float) $rate->rate_cop, 2), 2, '.', '') : null);

        return $product;
    }

    private function canManageStand(User $user, Stand $stand): bool
    {
        return $user->hasRole(Role::ORGANIZADOR) || $stand->user_id === $user->id;
    }
}
