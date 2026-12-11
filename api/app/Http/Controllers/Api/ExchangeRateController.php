<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ExchangeRate;
use App\Services\BcvRateService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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
     * Force synchronization of today's rate from BCV.
     */
    public function sync(Request $request): JsonResponse
    {
        $rate = $this->bcvRateService->syncTodayRate($request->user()?->id);

        if (! $rate) {
            return response()->json([
                'message' => 'No se pudo conectar con el BCV ni con el servicio de respaldo.',
            ], 503);
        }

        return response()->json($rate);
    }

    /**
     * Store or update the BCV exchange rate for a given date (default today).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'rate' => ['required', 'numeric', 'gt:0'],
            'effective_date' => ['sometimes', 'date'],
            'source' => ['sometimes', 'string', 'max:50'],
        ]);

        $date = $validated['effective_date'] ?? now()->toDateString();

        $exchangeRate = ExchangeRate::updateOrCreate(
            ['effective_date' => $date],
            [
                'rate' => $validated['rate'],
                'source' => $validated['source'] ?? 'bcv',
                'user_id' => $request->user()?->id,
            ]
        );

        return response()->json($exchangeRate, 201);
    }
}
