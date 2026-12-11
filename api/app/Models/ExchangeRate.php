<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['rate', 'rate_cop', 'effective_date', 'source', 'user_id'])]
class ExchangeRate extends Model
{
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Get the active BCV rate for a given date (or today), falling back to the latest available rate.
     */
    public static function currentRate(?string $date = null): ?self
    {
        $targetDate = $date ?? now()->toDateString();

        return self::whereDate('effective_date', '<=', $targetDate)
            ->orderByDesc('effective_date')
            ->first();
    }

    protected function casts(): array
    {
        return [
            'rate' => 'decimal:4',
            'rate_cop' => 'decimal:4',
            'effective_date' => 'date:Y-m-d',
        ];
    }
}
