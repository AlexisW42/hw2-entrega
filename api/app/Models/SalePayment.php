<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'sale_id',
    'method',
    'currency',
    'amount',
    'amount_usd',
    'amount_bs',
    'amount_cop',
    'reference',
])]
class SalePayment extends Model
{
    public const METHOD_EFECTIVO = 'efectivo';
    public const METHOD_PAGO_MOVIL = 'pago_movil';
    public const METHOD_DIVISAS = 'divisas';

    public const CURRENCY_USD = 'USD';
    public const CURRENCY_BS = 'BS';
    public const CURRENCY_COP = 'COP';

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'amount_usd' => 'decimal:2',
            'amount_bs' => 'decimal:2',
            'amount_cop' => 'decimal:2',
        ];
    }
}
