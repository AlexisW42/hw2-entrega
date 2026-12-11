# Cobros multimoneda y pagos

## Tasa del día

- La tasa se expresa como **bolívares por dólar (Bs / $1)**.
- Se guarda por **fecha local** (`YYYY-MM-DD`) en la tabla `rates`.
- El **organizador** la define/actualiza; aplica a **nuevas ventas** y a la referencia de precios del catálogo público.
- La tasa vigente al confirmar una venta queda **congelada** en `sale.rateVesPerUsd` para trazabilidad y reportes.

```
rateVesPerUsd = 42.80   →   $1.00 = Bs 42.80
```

## Precios y redondeo

- La base de precios está en **USD** (`product.priceUsd`).
- Conversión a Bs: `precioUsd × tasa`.
- Todo monto monetario se redondea a **2 decimales** con `round2` (`lib/currency.ts`).
- `totalUsd` y `totalVes` se guardan en la venta; el total en Bs se calcula con la tasa aplicada.

### Utilidades (`src/lib/currency.ts`)

| Función | Uso |
|---|---|
| `toUsd(amount, currency, rate)` | Convierte a USD |
| `toVes(amount, currency, rate)` | Convierte a Bs |
| `convert(amount, from, to, rate)` | Conversión genérica |
| `summarizeChange(totalUsd, paidUsd, rate)` | Calcula pagado, vuelto y suficiencia |
| `buildChangeBreakdown(changeUsd, rate, mode)` | Desglose del vuelto |

## Métodos de pago

| Método | Moneda | Datos |
|---|---|---|
| **Efectivo** | Bs o $ | Monto |
| **Pago móvil** | Bs (VES) | Monto, referencia, banco, teléfono |
| **Divisas** | $ (USD) | Monto |

Se pueden **combinar varios pagos** en una misma venta (por ejemplo, parte en efectivo Bs y parte en divisas) usando “Agregar pago”.

## Vuelto mixto

El total se compara con la suma de pagos convertidos a USD. Si el pago cubre el total, el sistema calcula el vuelto en USD y su equivalente en Bs.

El emprendedor elige cómo entregarlo:

- **En Bs:** todo el vuelto en bolívares.
- **En $:** todo el vuelto en dólares.
- **Mixto:** dólares enteros + equivalente en Bs de los centavos restantes.

### Ejemplos (tasa 42.80)

| Total | Paga | Vuelto | Modo | Desglose |
|---|---|---|---|---|
| $10.00 | $12.00 | $2.00 | En Bs | Bs 85.60 |
| $10.00 | $12.00 | $2.00 | Mixto | $2.00 |
| $10.00 | Bs 500.00 | $1.68 | En Bs | Bs 71.90 |
| $10.00 | $9.00 | — | — | Insuficiente: falta $1.00 |

> `Bs 500 / 42.80 = $11.68` → vuelto `$1.68` → `1.68 × 42.80 = Bs 71.90`.

El desglose del vuelto se guarda en `sale.changeBreakdown` y se muestra en el ticket y los reportes.

## Detección de pagos móviles repetidos

Se ejecuta al ingresar un pago móvil (vista previa en línea) y al confirmar la venta.

**Algoritmo** (`src/lib/duplicates.ts`):
1. Toma los pagos móviles de ventas del **mismo stand** en los últimos **30 días**.
2. Marca coincidencia si:
   - **Misma referencia** (comparación normalizada, sin espacios en extremos), o
   - **Mismo monto + misma moneda**.
3. Devuelve la venta, el pago y el motivo.

**Comportamiento UI:**
- Alerta **no bloqueante** y visible (amarilla) mientras se escribe.
- Al confirmar, si hay coincidencias, se abre un modal con el detalle y el emprendedor decide **“Continuar de todos modos”** o revisar el comprobante.

> La alerta ayuda a detectar comprobantes reutilizados; no reemplaza la validación del banco.

## Trazabilidad de la venta

Cada venta conserva:

```ts
{
  id,                    // UUID = clave de idempotencia
  standId, cashierId, cashierName,
  createdAt,             // timestamp
  rateVesPerUsd,         // tasa congelada
  lines: [{ productId, name, quantity, unitPriceUsd, subtotalUsd }],
  totalUsd, totalVes,
  payments: [{ method, currency, amount, reference?, bank?, phone? }],
  paidUsd, changeUsd, changeVes, changeBreakdown,
  status, attempts, lastError?, syncedAt?
}
```
