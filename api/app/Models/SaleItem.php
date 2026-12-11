<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'sale_id',
    'product_id',
    'product_variant_id',
    'product_name',
    'color_name',
    'quantity',
    'unit_price_usd',
    'unit_price_bs',
    'unit_price_cop',
    'subtotal_usd',
    'subtotal_bs',
    'subtotal_cop',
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

    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'product_variant_id');
    }

    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'unit_price_usd' => 'decimal:2',
            'unit_price_bs' => 'decimal:2',
            'unit_price_cop' => 'decimal:2',
            'subtotal_usd' => 'decimal:2',
            'subtotal_bs' => 'decimal:2',
            'subtotal_cop' => 'decimal:2',
        ];
    }
}
