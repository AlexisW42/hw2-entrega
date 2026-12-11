<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ExchangeRate;
use App\Models\Product;
use App\Models\Role;
use App\Models\Stand;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StandController extends Controller
{
    /**
     * List stands (public).
     */
    public function index(Request $request): JsonResponse
    {
        $query = Stand::with('user:id,name')->orderBy('name');

        if ($request->boolean('only_active', true)) {
            $query->where('is_active', true);
        }

        if ($request->filled('user_id')) {
            $query->where('user_id', $request->integer('user_id'));
        }

        $perPage = max(1, min(100, $request->integer('per_page', 15)));

        return response()->json($query->paginate($perPage)->withQueryString());
    }

    /**
     * Create a new stand.
     */
    public function store(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $isOrganizador = $user->hasRole(Role::ORGANIZADOR);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['sometimes', 'string', 'max:255', 'alpha_dash', 'unique:stands,slug'],
            'category' => ['sometimes', 'nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string'],
            'is_active' => ['sometimes', 'boolean'],
            'user_id' => ['sometimes', 'integer', 'exists:users,id'],
        ]);

        $ownerId = $isOrganizador && isset($validated['user_id'])
            ? $validated['user_id']
            : $user->id;

        $slug = $validated['slug'] ?? $this->generateUniqueSlug($validated['name']);

        $stand = Stand::create([
            'user_id' => $ownerId,
            'name' => $validated['name'],
            'slug' => $slug,
            'category' => $validated['category'] ?? 'Feria IW',
            'description' => $validated['description'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        return response()->json($stand->load('user:id,name'), 201);
    }

    /**
     * Show a single stand (public).
     */
    public function show(Stand $stand): JsonResponse
    {
        return response()->json($stand->load('user:id,name'));
    }

    /**
     * Public buyer catalog by stand slug (for QR codes).
     */
    public function catalog(Request $request, Stand $stand): JsonResponse
    {
        if (! $stand->is_active) {
            return response()->json(['message' => 'Stand no disponible.'], 404);
        }

        $productsQuery = $stand->products()
            ->with(['category:id,name,slug', 'images', 'variants'])
            ->where('is_active', true)
            ->orderBy('name');

        if ($request->filled('category_id')) {
            $productsQuery->where('category_id', $request->integer('category_id'));
        }

        if ($request->filled('category_slug')) {
            $categorySlug = $request->string('category_slug')->toString();
            $productsQuery->whereHas('category', fn ($q) => $q->where('slug', $categorySlug));
        }

        if ($request->boolean('only_available')) {
            $productsQuery->where('stock', '>', 0);
        }

        $perPage = max(1, min(100, $request->integer('per_page', 15)));
        $rate = ExchangeRate::currentRate();
        $products = $productsQuery->paginate($perPage)->withQueryString();
        $products->getCollection()->transform(function (Product $product) use ($rate) {
            $priceUsd = (float) $product->price_usd;
            $product->setAttribute('price_bs', $rate ? number_format(round($priceUsd * (float) $rate->rate, 2), 2, '.', '') : null);
            $product->setAttribute('price_cop', ($rate && $rate->rate_cop) ? number_format(round($priceUsd * (float) $rate->rate_cop, 2), 2, '.', '') : null);

            return $product;
        });

        return response()->json([
            'stand' => $stand->load('user:id,name'),
            'exchange_rate' => $rate ? [
                'rate_bs' => $rate->rate,
                'rate_cop' => $rate->rate_cop,
                'effective_date' => $rate->effective_date?->toDateString(),
            ] : null,
            'products' => $products,
        ]);
    }

    /**
     * Update a stand.
     */
    public function update(Request $request, Stand $stand): JsonResponse
    {
        if (! $this->canManageStand($request->user(), $stand)) {
            return response()->json(['message' => 'No autorizado para modificar este stand.'], 403);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'slug' => ['sometimes', 'string', 'max:255', 'alpha_dash', Rule::unique('stands', 'slug')->ignore($stand->id)],
            'category' => ['sometimes', 'nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $stand->update($validated);

        return response()->json($stand->load('user:id,name'));
    }

    /**
     * Delete a stand.
     */
    public function destroy(Request $request, Stand $stand): JsonResponse
    {
        if (! $this->canManageStand($request->user(), $stand)) {
            return response()->json(['message' => 'No autorizado para eliminar este stand.'], 403);
        }

        $stand->delete();

        return response()->json(null, 204);
    }

    private function canManageStand(User $user, Stand $stand): bool
    {
        return $user->hasRole(Role::ORGANIZADOR) || $stand->user_id === $user->id;
    }

    private function generateUniqueSlug(string $name): string
    {
        $base = Str::slug($name);
        $slug = $base;
        $counter = 1;

        while (Stand::where('slug', $slug)->exists()) {
            $slug = "{$base}-{$counter}";
            $counter++;
        }

        return $slug;
    }
}
