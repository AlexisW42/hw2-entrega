<?php

namespace App\Services;

use App\Models\ExchangeRate;
use Illuminate\Support\Facades\Http;
use Throwable;

class BcvRateService
{
    private const BCV_URL = 'https://www.bcv.org.ve/';
    private const DOLAR_API_URL = 'https://ve.dolarapi.com/v1/dolares/oficial';
    private const COP_API_URL = 'https://open.er-api.com/v6/latest/USD';

    /**
     * Get today's rate, automatically fetching from BCV/DolarAPI if not yet stored for today.
     */
    public function getOrFetchTodayRate(bool $forceRefresh = false): ?ExchangeRate
    {
        $today = now()->toDateString();

        if (! $forceRefresh) {
            $existingToday = ExchangeRate::whereDate('effective_date', $today)->first();
            if ($existingToday) {
                return $existingToday;
            }
        }

        $synced = $this->syncTodayRate();

        return $synced ?? ExchangeRate::currentRate($today);
    }

    /**
     * Fetch the official BCV USD rate (and COP/USD rate) and store them for today.
     */
    public function syncTodayRate(?int $userId = null): ?ExchangeRate
    {
        $rate = $this->fetchFromBcv() ?? $this->fetchFromDolarApi();

        if ($rate === null || $rate <= 0) {
            return null;
        }

        $copRate = $this->fetchCopFromApi()
            ?? ExchangeRate::whereNotNull('rate_cop')->orderByDesc('effective_date')->value('rate_cop');

        return ExchangeRate::updateOrCreate(
            ['effective_date' => now()->toDateString()],
            [
                'rate' => round($rate, 4),
                'rate_cop' => $copRate !== null ? round((float) $copRate, 4) : null,
                'source' => 'bcv',
                'user_id' => $userId,
            ]
        );
    }

    /**
     * Attempt to scrape the USD rate directly from bcv.org.ve.
     */
    private function fetchFromBcv(): ?float
    {
        try {
            $response = Http::timeout(4)
                ->withOptions(['verify' => false])
                ->get(self::BCV_URL);

            if (! $response->successful()) {
                return null;
            }

            $html = $response->body();

            if (preg_match('/id=["\']dolar["\'][\s\S]*?<strong>\s*([0-9.,]+)\s*<\/strong>/i', $html, $matches)) {
                return $this->parseLocalizedNumber($matches[1]);
            }
        } catch (Throwable) {
            return null;
        }

        return null;
    }

    /**
     * Fallback to DolarAPI official BCV endpoint.
     */
    private function fetchFromDolarApi(): ?float
    {
        try {
            $response = Http::timeout(5)->get(self::DOLAR_API_URL);

            if (! $response->successful()) {
                return null;
            }

            $promedio = $response->json('promedio');

            if (is_numeric($promedio) && (float) $promedio > 0) {
                return (float) $promedio;
            }
        } catch (Throwable) {
            return null;
        }

        return null;
    }

    private function fetchCopFromApi(): ?float
    {
        try {
            $response = Http::timeout(5)->get(self::COP_API_URL);

            if (! $response->successful()) {
                return null;
            }

            $cop = $response->json('rates.COP');

            if (is_numeric($cop) && (float) $cop > 0) {
                return (float) $cop;
            }
        } catch (Throwable) {
            return null;
        }

        return null;
    }

    private function parseLocalizedNumber(string $raw): ?float
    {
        $normalized = str_replace('.', '', trim($raw));
        $normalized = str_replace(',', '.', $normalized);

        return is_numeric($normalized) ? (float) $normalized : null;
    }
}
