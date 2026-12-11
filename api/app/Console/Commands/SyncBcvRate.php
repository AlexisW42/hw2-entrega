<?php

namespace App\Console\Commands;

use App\Services\BcvRateService;
use Illuminate\Console\Command;

class SyncBcvRate extends Command
{
    protected $signature = 'bcv:sync';

    protected $description = 'Sincroniza la tasa oficial del dólar BCV para el día actual';

    public function handle(BcvRateService $bcvRateService): int
    {
        $rate = $bcvRateService->syncTodayRate();

        if (! $rate) {
            $this->error('No se pudo obtener la tasa BCV.');

            return self::FAILURE;
        }

        $this->info("Tasa BCV actualizada para {$rate->effective_date->toDateString()}: Bs {$rate->rate}");

        return self::SUCCESS;
    }
}
