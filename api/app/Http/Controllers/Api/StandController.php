<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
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

        return response()->json($query->get());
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
            ->where('is_active', true)
            ->orderBy('name');

        if ($request->boolean('only_available')) {
            $productsQuery->where('stock', '>', 0);
        }

        return response()->json([
            'stand' => $stand->load('user:id,name'),
            'products' => $productsQuery->get(),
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
