<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'sale_id',
    'product_id',
    'product_name',
    'quantity',
    'unit_price_usd',
    'unit_price_bs',
    'subtotal_usd',
    'subtotal_bs',
])]
class SaleItem extends Model
{
    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'unit_price_usd' => 'decimal:2',
            'unit_price_bs' => 'decimal:2',
            'subtotal_usd' => 'decimal:2',
            'subtotal_bs' => 'decimal:2',
        ];
    }
}
