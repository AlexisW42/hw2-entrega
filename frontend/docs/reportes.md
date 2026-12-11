# Reportes

Los reportes se calculan **localmente** a partir de las ventas guardadas (agregaciones en `src/lib/reports.ts`), por lo que funcionan también sin conexión.

## Reporte del día por stand (Emprendedor)

Ruta: `/e/reporte`. Rango: **Hoy** o **Historial**.

### Indicadores
- **Ventas netas** en USD y su equivalente en Bs.
- **Transacciones** y **unidades vendidas**.
- **Vuelto entregado** en USD y Bs.
- Ventas **sincronizadas** vs. en cola vs. con conflicto.

### Desgloses
- **Ingresos por método de pago**: efectivo, pago móvil y divisas (monto bruto recibido en USD equivalente y número de pagos).
- **Desglose por moneda**: total cobrado en USD y en Bs (montos brutos de pagos).
- **Productos más vendidos**: unidades y monto por producto.
- **Últimas ventas**: hora, detalle, total y estado de sincronización.
- **Inventario al cierre**: stock restante por producto, resaltando bajo/agotado y el valor del inventario.

### Fórmulas
```
ventasNetasUsd = Σ sale.totalUsd
ventasNetasVes = Σ sale.totalVes
ticketPromedio = ventasNetasUsd / nºVentas
unidades       = Σ line.quantity
vueltoUsd      = Σ sale.changeUsd
brutoPorMétodo = Σ toUsd(payment.amount, payment.currency, sale.rateVesPerUsd)
valorInventario = Σ product.stock × product.priceUsd
```

---

## Reporte general de la feria (Organizador)

Ruta: `/o/reportes`. Consolida **todos los stands** del día.

### Indicadores globales
- Ventas netas (USD / Bs), transacciones, unidades y **ticket promedio**.
- Vuelto entregado (USD / Bs).
- Ventas sincronizadas, en cola y con conflicto.

### Comparativa por stand
Tabla con, por cada stand:
- Ventas netas (USD y Bs).
- Número de transacciones.
- Ticket promedio.
- Productos con **bajo stock**.
- **Estado de cierre/sincronización** (Al día / En cola / Conflicto).
- Barra de participación sobre el total de la feria.

Fila de **total feria** al pie.

### Métodos y cierres
- Ingresos por método de pago (global).
- Control de cierres: sincronizadas / en cola / conflictos.

---

## Estados de sincronización en los reportes

| Estado | Reporte |
|---|---|
| `synced` | Sincronizada / Al día |
| `pending` / `syncing` | En cola |
| `conflict` | Conflicto (requiere revisión) |

Las ventas en cola **sí cuentan** para las ventas netas (ya ocurrieron físicamente); el estado indica si ya fueron confirmadas por el servidor.

---

## Checklist de cierre de jornada

1. **Sin ventas en cola:** sincronizar hasta que el contador de pendientes llegue a 0.
2. **Sin conflictos abiertos:** resolver cada conflicto de stock.
3. **Verificar desglose por moneda y método** (cuadre de caja).
4. **Revisar inventario al cierre** y reponer antes de la siguiente jornada.
5. **Imprimir/exportar** el reporte por stand y el consolidado del organizador (botón *Imprimir*).

---

## Notas de implementación

- Los montos por método se reportan en **bruto** (pagos recibidos); el vuelto se muestra por separado para transparencia.
- El desglose por moneda usa los montos **nativos** de cada pago (sin convertir), útil para el cuadre físico de caja.
- El rango “Hoy” se determina por la **fecha local** del dispositivo (`localDateKey`).
