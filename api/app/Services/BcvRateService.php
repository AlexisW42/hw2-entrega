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
     * Fetch the official BCV USD rate (and/or COP/USD rate) and store them for today.
     *
     * @param  'all'|'bs'|'cop'  $target
     */
    public function syncTodayRate(?int $userId = null, string $target = 'all'): ?ExchangeRate
    {
        $today = now()->toDateString();
        $existing = ExchangeRate::whereDate('effective_date', $today)->first();
        $latest = ExchangeRate::currentRate($today);

        $rateBs = $existing?->rate ?? $latest?->rate;
        if (in_array($target, ['all', 'bs'], true)) {
            $fetchedBs = $this->fetchFromBcv() ?? $this->fetchFromDolarApi();
            if ($fetchedBs !== null && $fetchedBs > 0) {
                $rateBs = round($fetchedBs, 4);
            }
        }

        if ($rateBs === null || (float) $rateBs <= 0) {
            return null;
        }

        $rateCop = $existing?->rate_cop ?? ExchangeRate::whereNotNull('rate_cop')->orderByDesc('effective_date')->value('rate_cop');
        if (in_array($target, ['all', 'cop'], true)) {
            $fetchedCop = $this->fetchCopFromApi();
            if ($fetchedCop !== null && $fetchedCop > 0) {
                $rateCop = round($fetchedCop, 4);
            }
        }

        return ExchangeRate::updateOrCreate(
            ['effective_date' => $today],
            [
                'rate' => round((float) $rateBs, 4),
                'rate_cop' => $rateCop !== null ? round((float) $rateCop, 4) : null,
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
