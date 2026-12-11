<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

#[Fillable([
    'client_sale_id',
    'receipt_token',
    'stand_id',
    'user_id',
    'exchange_rate',
    'exchange_rate_cop',
    'total_usd',
    'total_bs',
    'total_cop',
    'paid_usd',
    'paid_bs',
    'paid_cop',
    'change_usd',
    'change_bs',
    'change_cop',
    'status',
    'sold_at',
])]
class Sale extends Model
{
    public const STATUS_COMPLETED = 'completed';
    public const STATUS_CANCELLED = 'cancelled';

    protected static function booted(): void
    {
        static::creating(function (self $sale): void {
            if (empty($sale->receipt_token)) {
                $sale->receipt_token = (string) Str::uuid();
            }
        });
    }

    public function stand(): BelongsTo
    {
        return $this->belongsTo(Stand::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(SaleItem::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(SalePayment::class);
    }

    protected function casts(): array
    {
        return [
            'exchange_rate' => 'decimal:4',
            'exchange_rate_cop' => 'decimal:4',
            'total_usd' => 'decimal:2',
            'total_bs' => 'decimal:2',
            'total_cop' => 'decimal:2',
            'paid_usd' => 'decimal:2',
            'paid_bs' => 'decimal:2',
            'paid_cop' => 'decimal:2',
            'change_usd' => 'decimal:2',
            'change_bs' => 'decimal:2',
            'change_cop' => 'decimal:2',
            'sold_at' => 'datetime',
        ];
    }
}
