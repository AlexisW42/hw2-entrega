<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'stand_id',
    'user_id',
    'source',
    'customer_name',
    'customer_phone',
    'address_text',
    'latitude',
    'longitude',
    'notes',
    'status',
    'exchange_rate',
    'exchange_rate_cop',
    'total_usd',
    'total_bs',
    'total_cop',
    'sent_at',
])]
class Delivery extends Model
{
    public const STATUS_POR_ENVIAR = 'por_enviar';
    public const STATUS_ENVIADO = 'enviado';

    public const SOURCE_CATALOG = 'catalog';
    public const SOURCE_MANUAL = 'manual';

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
        return $this->hasMany(DeliveryItem::class);
    }

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'exchange_rate' => 'decimal:4',
            'exchange_rate_cop' => 'decimal:4',
            'total_usd' => 'decimal:2',
            'total_bs' => 'decimal:2',
            'total_cop' => 'decimal:2',
            'sent_at' => 'datetime',
        ];
    }
}
