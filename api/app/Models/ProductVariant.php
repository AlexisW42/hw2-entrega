<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

#[Fillable(['product_id', 'color_name', 'color_hex', 'sku', 'price_usd', 'stock', 'is_active'])]
class ProductVariant extends Model
{
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    /**
     * Atomically adjust variant stock, record a StockMovement, and sync parent product stock.
     *
     * @throws InvalidArgumentException
     */
    public function adjustStock(int $quantity, string $type, ?int $userId = null, ?string $reason = null): StockMovement
    {
        return DB::transaction(function () use ($quantity, $type, $userId, $reason): StockMovement {
            /** @var self $variant */
            $variant = self::whereKey($this->id)->lockForUpdate()->firstOrFail();
            $previousStock = $variant->stock;

            if (in_array($type, [StockMovement::TYPE_IN, StockMovement::TYPE_OUT, StockMovement::TYPE_SALE], true) && $quantity <= 0) {
                throw new InvalidArgumentException('La cantidad debe ser mayor a cero.');
            }

            $newStock = match ($type) {
                StockMovement::TYPE_IN => $previousStock + $quantity,
                StockMovement::TYPE_OUT, StockMovement::TYPE_SALE => $this->calculateDecrementedStock($previousStock, $quantity),
                StockMovement::TYPE_ADJUSTMENT => $this->validateNonNegativeStock($quantity),
                default => throw new InvalidArgumentException("Tipo de movimiento inválido: {$type}."),
            };

            $variant->update(['stock' => $newStock]);
            $this->stock = $newStock;

            $variant->product->syncStockFromVariants();

            return StockMovement::create([
                'product_id' => $variant->product_id,
                'product_variant_id' => $variant->id,
                'user_id' => $userId,
                'type' => $type,
                'quantity' => $type === StockMovement::TYPE_ADJUSTMENT ? ($newStock - $previousStock) : $quantity,
                'previous_stock' => $previousStock,
                'new_stock' => $newStock,
                'reason' => $reason,
            ]);
        });
    }

    public function decrementStockForSale(int $quantity, ?int $userId = null, ?string $reason = null): StockMovement
    {
        return $this->adjustStock($quantity, StockMovement::TYPE_SALE, $userId, $reason ?? "Venta ({$this->color_name})");
    }

    private function calculateDecrementedStock(int $previousStock, int $quantity): int
    {
        if ($previousStock < $quantity) {
            throw new InvalidArgumentException("Stock insuficiente para '{$this->color_name}'. Disponible: {$previousStock}, solicitado: {$quantity}.");
        }

        return $previousStock - $quantity;
    }

    private function validateNonNegativeStock(int $quantity): int
    {
        if ($quantity < 0) {
            throw new InvalidArgumentException('El stock no puede ser negativo.');
        }

        return $quantity;
    }

    protected function casts(): array
    {
        return [
            'price_usd' => 'decimal:2',
            'stock' => 'integer',
            'is_active' => 'boolean',
        ];
    }
}
