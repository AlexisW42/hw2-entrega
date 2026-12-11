# Offline y sincronización

## Principio: local-first

La caja **nunca depende de la red para vender**. Cada acción escribe primero en el dispositivo (IndexedDB vía Dexie) y la sincronización ocurre después, en segundo plano.

- Si hay internet: la venta se encola y se sube casi de inmediato.
- Si no hay internet: la venta queda guardada localmente como `pending`.
- Cerrar o recargar la app **no pierde** ventas: viven en IndexedDB.

## Persistencia local (Dexie)

Base: `iw-feria` (`src/lib/db.ts`).

| Tabla | Contenido |
|---|---|
| `users` | Perfiles demo |
| `stands` | Stands de la feria |
| `products` | Catálogo y stock local |
| `sales` | Ventas con estado de sincronización |
| `rates` | Tasa por día |
| `meta` | Marca de seed |

El seed es **idempotente**: se ejecuta una sola vez y es seguro ante dobles montajes de React StrictMode.

## Detección de conexión

- Se usa `navigator.onLine` + eventos `online` / `offline`.
- En el header existe un botón de **modo demo** para **simular la caída de internet** y probar el flujo completo.
- El estado se refleja de inmediato en el indicador *Online / Sin conexión / Sincronizando*.

## Motor de sincronización (`src/lib/sync.ts`)

**Disparadores:**
1. Al confirmar una venta (si está online).
2. Al recuperar conexión (evento `online`).
3. Cada **15 segundos** si hay pendientes y hay conexión.
4. Manual, desde el botón de sincronizar.

**Proceso:**
1. Lee ventas en estado `pending`/`syncing`.
2. Marca `syncing` e incrementa `attempts`.
3. Envía al servidor simulado (con latencia artificial).
4. Según la respuesta:
   - **OK** → `synced` + `syncedAt`.
   - **Duplicado idempotente** → `synced` (no se descuenta stock dos veces).
   - **Conflicto de stock** → `conflict` + `lastError`.

## Idempotencia: sin ventas duplicadas

- Cada venta nace con un **UUID** (`sale.id`) generado en el cliente.
- El servidor guarda un registro por `sale.id`. Si llega un reintento con el mismo id, responde **duplicado** y **no** vuelve a aplicar la venta.
- Por eso, un reintento de red (o una sincronización repetida) **nunca** genera una venta doble.

## Control de stock y “no vender dos veces el último producto”

**En la caja (local):**
- Al confirmar, se re-lee el stock real dentro de una **transacción** de Dexie.
- Si el stock no alcanza, se aborta la venta y se avisa.
- Se descuenta el stock en la misma transacción que guarda la venta.

**En el servidor (sync):**
- Antes de aplicar una venta, valida el stock del lado del servidor.
- Si otro dispositivo ya vendió esas unidades, la venta local pasa a `conflict`.
- El conflicto queda visible con su detalle (`pediste X, disponible Y`).

> Demostración: existe `simulateExternalSale(productId, qty)` en `src/lib/mockServer.ts` para simular que otro dispositivo vendió unidades antes de sincronizar.

## Estados de una venta

| Estado | Significado |
|---|---|
| `pending` | Guardada localmente, esperando envío |
| `syncing` | Enviándose en este momento |
| `synced` | Confirmada por el servidor |
| `conflict` | Rechazada por stock; requiere revisión |

## Resolución de conflictos

- El **organizador** puede **marcar como resuelta** una venta en conflicto (override manual) o reintentar la sincronización.
- El **emprendedor** ve los conflictos en su reporte y puede reintentar.

## Indicadores de estado (UX)

- Header: `Online` / `Sin conexión` / `Sincronizando`.
- Contador de ventas **por subir** y de **conflictos**.
- Banner de modo offline con el número de ventas que se sincronizarán.
- Cada venta muestra su estado (`SyncBadge`).

## Garantías

- ✅ Ninguna venta confirmada se pierde por recargar o cerrar la app.
- ✅ Reintentos idempotentes por `sale.id`.
- ✅ Sin sobreventa local; el servidor es la última autoridad y reporta conflictos.
- ✅ Toda venta conserva marca de tiempo, vendedor, tasa, método y estado de sync.
