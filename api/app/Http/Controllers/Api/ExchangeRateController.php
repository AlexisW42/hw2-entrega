<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ExchangeRate;
use App\Services\BcvRateService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ExchangeRateController extends Controller
{
    public function __construct(private readonly BcvRateService $bcvRateService)
    {
    }

    /**
     * List exchange rates (most recent first).
     */
    public function index(): JsonResponse
    {
        return response()->json(
            ExchangeRate::orderByDesc('effective_date')->get()
        );
    }

    /**
     * Get the active BCV rate for today (auto-fetching from BCV if not stored yet).
     */
    public function today(Request $request): JsonResponse
    {
        $rate = $this->bcvRateService->getOrFetchTodayRate($request->boolean('refresh'));

        if (! $rate) {
            return response()->json(['message' => 'No se pudo obtener la tasa BCV.'], 404);
        }

        return response()->json($rate);
    }

    /**
     * Force synchronization of today's rate(s) from BCV / COP API.
     */
    public function sync(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'target' => ['sometimes', 'string', Rule::in(['all', 'bs', 'cop'])],
        ]);

        $rate = $this->bcvRateService->syncTodayRate(
            $request->user()?->id,
            $validated['target'] ?? 'all'
        );

        if (! $rate) {
            return response()->json([
                'message' => 'No se pudo conectar con el BCV ni con el servicio de respaldo.',
            ], 503);
        }

        return response()->json($rate);
    }

    /**
     * Store or update the BCV (Bs) and COP exchange rates for a given date (default today).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'rate' => ['required', 'numeric', 'gt:0'],
            'rate_cop' => ['sometimes', 'nullable', 'numeric', 'gt:0'],
            'effective_date' => ['sometimes', 'date'],
            'source' => ['sometimes', 'string', 'max:50'],
        ]);

        $date = $validated['effective_date'] ?? now()->toDateString();
        $existing = ExchangeRate::whereDate('effective_date', $date)->first();
        $fallbackCop = ExchangeRate::whereNotNull('rate_cop')->orderByDesc('effective_date')->value('rate_cop');

        $exchangeRate = ExchangeRate::updateOrCreate(
            ['effective_date' => $date],
            [
                'rate' => $validated['rate'],
                'rate_cop' => array_key_exists('rate_cop', $validated)
                    ? $validated['rate_cop']
                    : ($existing?->rate_cop ?? $fallbackCop),
                'source' => $validated['source'] ?? 'bcv',
                'user_id' => $request->user()?->id,
            ]
        );

        return response()->json($exchangeRate, 201);
    }
}
