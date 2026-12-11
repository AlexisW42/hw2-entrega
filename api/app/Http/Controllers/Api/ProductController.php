<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ExchangeRate;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Role;
use App\Models\Stand;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class ProductController extends Controller
{
    /**
     * List catalog products (public, filterable by stand and category).
     */
    public function index(Request $request): JsonResponse
    {
        $query = Product::with(['stand:id,name,slug', 'category:id,name,slug', 'images', 'variants'])
            ->orderBy('name');

        if ($request->filled('stand_id')) {
            $query->where('stand_id', $request->integer('stand_id'));
        }

        if ($request->filled('stand_slug')) {
            $slug = $request->string('stand_slug')->toString();
            $query->whereHas('stand', fn ($q) => $q->where('slug', $slug));
        }

        if ($request->filled('category_id')) {
            $query->where('category_id', $request->integer('category_id'));
        }

        if ($request->filled('category_slug')) {
            $categorySlug = $request->string('category_slug')->toString();
            $query->whereHas('category', fn ($q) => $q->where('slug', $categorySlug));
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
        $products->getCollection()->transform(fn (Product $product) => $this->appendConvertedPrices($product, $rate));

        return response()->json($products);
    }

    /**
     * Create a new product in a stand (with optional category, multiple images, and color variants).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'stand_id' => ['required', 'integer', 'exists:stands,id'],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'sku' => ['nullable', 'string', 'max:100'],
            'price_usd' => ['required', 'numeric', 'min:0'],
            'stock' => ['sometimes', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
            'image_url' => ['nullable', 'url', 'max:500'],
            'images' => ['sometimes', 'array'],
            'images.*' => ['required'],
            'variants' => ['sometimes', 'array'],
            'variants.*.color_name' => ['required_with:variants', 'string', 'max:100'],
            'variants.*.color_hex' => ['nullable', 'string', 'max:20'],
            'variants.*.sku' => ['nullable', 'string', 'max:100'],
            'variants.*.price_usd' => ['nullable', 'numeric', 'min:0'],
            'variants.*.stock' => ['sometimes', 'integer', 'min:0'],
            'variants.*.is_active' => ['sometimes', 'boolean'],
        ]);

        $stand = Stand::findOrFail($validated['stand_id']);
        /** @var User $user */
        $user = $request->user();

        if (! $this->canManageStand($user, $stand)) {
            return response()->json(['message' => 'No autorizado para agregar productos a este stand.'], 403);
        }

        $product = DB::transaction(function () use ($validated, $stand, $user): Product {
            $product = Product::create([
                'stand_id' => $stand->id,
                'category_id' => $validated['category_id'] ?? null,
                'name' => $validated['name'],
                'description' => $validated['description'] ?? null,
                'sku' => $validated['sku'] ?? null,
                'price_usd' => $validated['price_usd'],
                'stock' => 0,
                'is_active' => $validated['is_active'] ?? true,
                'image_url' => $validated['image_url'] ?? null,
            ]);

            if (! empty($validated['images'])) {
                $this->syncImages($product, $validated['images']);
            }

            if (! empty($validated['variants'])) {
                $this->syncVariants($product, $validated['variants'], $user->id);
            } else {
                $initialStock = (int) ($validated['stock'] ?? 0);
                if ($initialStock > 0) {
                    $product->adjustStock($initialStock, StockMovement::TYPE_IN, $user->id, 'Stock inicial');
                }
            }

            return $product;
        });

        $rate = ExchangeRate::currentRate();
        $product->load(['stand:id,name,slug', 'category:id,name,slug', 'images', 'variants']);

        return response()->json($this->appendConvertedPrices($product, $rate), 201);
    }

    /**
     * Show a single product (public).
     */
    public function show(Product $product): JsonResponse
    {
        $rate = ExchangeRate::currentRate();
        $product->load(['stand:id,name,slug', 'category:id,name,slug', 'images', 'variants']);

        return response()->json($this->appendConvertedPrices($product, $rate));
    }

    /**
     * Update product details, category, images, or color variants.
     */
    public function update(Request $request, Product $product): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $this->canManageStand($user, $product->stand)) {
            return response()->json(['message' => 'No autorizado para modificar este producto.'], 403);
        }

        $validated = $request->validate([
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'name' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'sku' => ['nullable', 'string', 'max:100'],
            'price_usd' => ['sometimes', 'numeric', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
            'image_url' => ['nullable', 'url', 'max:500'],
            'images' => ['sometimes', 'array'],
            'images.*' => ['required'],
            'variants' => ['sometimes', 'array'],
            'variants.*.id' => ['sometimes', 'integer'],
            'variants.*.color_name' => ['required_with:variants', 'string', 'max:100'],
            'variants.*.color_hex' => ['nullable', 'string', 'max:20'],
            'variants.*.sku' => ['nullable', 'string', 'max:100'],
            'variants.*.price_usd' => ['nullable', 'numeric', 'min:0'],
            'variants.*.stock' => ['sometimes', 'integer', 'min:0'],
            'variants.*.is_active' => ['sometimes', 'boolean'],
        ]);

        DB::transaction(function () use ($product, $validated, $user): void {
            $product->update(collect($validated)->except(['images', 'variants'])->all());

            if (array_key_exists('images', $validated)) {
                $this->syncImages($product, $validated['images']);
            }

            if (array_key_exists('variants', $validated)) {
                $this->syncVariants($product, $validated['variants'], $user->id);
            }
        });

        $rate = ExchangeRate::currentRate();
        $product->load(['stand:id,name,slug', 'category:id,name,slug', 'images', 'variants']);

        return response()->json($this->appendConvertedPrices($product, $rate));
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
     * Adjust product stock (or a specific color variant's stock).
     */
    public function adjustStock(Request $request, Product $product): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $this->canManageStand($user, $product->stand)) {
            return response()->json(['message' => 'No autorizado para ajustar el stock de este producto.'], 403);
        }

        $validated = $request->validate([
            'product_variant_id' => ['nullable', 'integer', 'exists:product_variants,id'],
            'type' => ['required', 'string', Rule::in([
                StockMovement::TYPE_IN,
                StockMovement::TYPE_OUT,
                StockMovement::TYPE_ADJUSTMENT,
            ])],
            'quantity' => ['required', 'integer'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            if (! empty($validated['product_variant_id'])) {
                /** @var ProductVariant $variant */
                $variant = ProductVariant::findOrFail($validated['product_variant_id']);
                if ($variant->product_id !== $product->id) {
                    return response()->json(['message' => 'La variación de color no pertenece a este producto.'], 422);
                }

                $movement = $variant->adjustStock(
                    $validated['quantity'],
                    $validated['type'],
                    $user->id,
                    $validated['reason'] ?? null
                );
            } else {
                $movement = $product->adjustStock(
                    $validated['quantity'],
                    $validated['type'],
                    $user->id,
                    $validated['reason'] ?? null
                );
            }
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json([
            'product' => $product->fresh(['stand:id,name,slug', 'category:id,name,slug', 'images', 'variants']),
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
            ->with(['user:id,name', 'variant:id,color_name,color_hex'])
            ->latest('id')
            ->get();

        return response()->json($movements);
    }

    /**
     * Replace product gallery images from URL strings or image objects.
     *
     * @param  array<int, string|array<string, mixed>>  $images
     */
    private function syncImages(Product $product, array $images): void
    {
        $product->images()->delete();
        $primaryUrl = null;

        foreach (array_values($images) as $index => $item) {
            $url = is_string($item) ? $item : ($item['url'] ?? '');
            if ($url === '') {
                continue;
            }

            $isPrimary = is_array($item) ? (bool) ($item['is_primary'] ?? ($index === 0)) : ($index === 0);
            if ($isPrimary || $primaryUrl === null) {
                $primaryUrl = $url;
            }

            $product->images()->create([
                'url' => $url,
                'alt' => is_array($item) ? ($item['alt'] ?? null) : null,
                'sort_order' => is_array($item) ? (int) ($item['sort_order'] ?? $index) : $index,
                'is_primary' => $isPrimary,
            ]);
        }

        if ($primaryUrl !== null) {
            $product->update(['image_url' => $primaryUrl]);
        }
    }

    /**
     * Create/update/delete color variants and sync total stock.
     *
     * @param  array<int, array<string, mixed>>  $variants
     */
    private function syncVariants(Product $product, array $variants, int $userId): void
    {
        $keepIds = [];

        foreach ($variants as $variantData) {
            $variantId = $variantData['id'] ?? null;

            if ($variantId) {
                $variant = $product->variants()->whereKey($variantId)->first();
                if ($variant) {
                    $variant->update([
                        'color_name' => $variantData['color_name'],
                        'color_hex' => $variantData['color_hex'] ?? null,
                        'sku' => $variantData['sku'] ?? null,
                        'price_usd' => $variantData['price_usd'] ?? null,
                        'is_active' => $variantData['is_active'] ?? true,
                    ]);
                    if (array_key_exists('stock', $variantData)) {
                        $variant->adjustStock((int) $variantData['stock'], StockMovement::TYPE_ADJUSTMENT, $userId, 'Actualización de variación');
                    }
                    $keepIds[] = $variant->id;
                    continue;
                }
            }

            $variant = $product->variants()->create([
                'color_name' => $variantData['color_name'],
                'color_hex' => $variantData['color_hex'] ?? null,
                'sku' => $variantData['sku'] ?? null,
                'price_usd' => $variantData['price_usd'] ?? null,
                'stock' => 0,
                'is_active' => $variantData['is_active'] ?? true,
            ]);

            $initialStock = (int) ($variantData['stock'] ?? 0);
            if ($initialStock > 0) {
                $variant->adjustStock($initialStock, StockMovement::TYPE_IN, $userId, "Stock inicial ({$variant->color_name})");
            }
            $keepIds[] = $variant->id;
        }

        $product->variants()->whereNotIn('id', $keepIds)->delete();
        $product->syncStockFromVariants();
    }

    private function appendConvertedPrices(Product $product, ?ExchangeRate $rate): Product
    {
        $priceUsd = (float) $product->price_usd;
        $product->setAttribute('price_bs', $rate ? number_format(round($priceUsd * (float) $rate->rate, 2), 2, '.', '') : null);
        $product->setAttribute('price_cop', ($rate && $rate->rate_cop) ? number_format(round($priceUsd * (float) $rate->rate_cop, 2), 2, '.', '') : null);

        return $product;
    }

    /**
     * Upload one or more product images to public storage.
     */
    public function uploadImages(Request $request): JsonResponse
    {
        $request->validate([
            'images' => ['required', 'array', 'min:1'],
            'images.*' => ['required', 'image', 'max:5120'],
        ]);

        $urls = [];
        foreach ($request->file('images', []) as $file) {
            $path = $file->store('products', 'public');
            $urls[] = '/storage/' . $path;
        }

        return response()->json(['urls' => $urls], 201);
    }

    private function canManageStand(User $user, Stand $stand): bool
    {
        return $user->hasRole(Role::ORGANIZADOR) || $stand->user_id === $user->id;
    }
}
