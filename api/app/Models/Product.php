<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

#[Fillable(['stand_id', 'name', 'description', 'sku', 'price_usd', 'stock', 'is_active', 'image_url'])]
class Product extends Model
{
    /**
     * Stand that owns this product.
     */
    public function stand(): BelongsTo
    {
        return $this->belongsTo(Stand::class);
    }

    /**
     * Stock movement history for this product.
     */
    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    /**
     * Atomically adjust product stock and record a StockMovement.
     *
     * @throws InvalidArgumentException
     */
    public function adjustStock(int $quantity, string $type, ?int $userId = null, ?string $reason = null): StockMovement
    {
        return DB::transaction(function () use ($quantity, $type, $userId, $reason): StockMovement {
            /** @var self $product */
            $product = self::whereKey($this->id)->lockForUpdate()->firstOrFail();
            $previousStock = $product->stock;

            if (in_array($type, [StockMovement::TYPE_IN, StockMovement::TYPE_OUT, StockMovement::TYPE_SALE], true) && $quantity <= 0) {
                throw new InvalidArgumentException('La cantidad debe ser mayor a cero.');
            }

            $newStock = match ($type) {
                StockMovement::TYPE_IN => $previousStock + $quantity,
                StockMovement::TYPE_OUT, StockMovement::TYPE_SALE => $this->calculateDecrementedStock($previousStock, $quantity),
                StockMovement::TYPE_ADJUSTMENT => $this->validateNonNegativeStock($quantity),
                default => throw new InvalidArgumentException("Tipo de movimiento inválido: {$type}."),
            };

            $product->update(['stock' => $newStock]);
            $this->stock = $newStock;

            return $product->stockMovements()->create([
                'user_id' => $userId,
                'type' => $type,
                'quantity' => $type === StockMovement::TYPE_ADJUSTMENT ? ($newStock - $previousStock) : $quantity,
                'previous_stock' => $previousStock,
                'new_stock' => $newStock,
                'reason' => $reason,
            ]);
        });
    }

    /**
     * Atomically decrement stock for a sale.
     */
    public function decrementStockForSale(int $quantity, ?int $userId = null, ?string $reason = null): StockMovement
    {
        return $this->adjustStock($quantity, StockMovement::TYPE_SALE, $userId, $reason ?? 'Venta');
    }

    private function calculateDecrementedStock(int $previousStock, int $quantity): int
    {
        if ($previousStock < $quantity) {
            throw new InvalidArgumentException("Stock insuficiente. Disponible: {$previousStock}, solicitado: {$quantity}.");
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
