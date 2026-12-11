import { ApiError, apiFetch } from './api'
import { mapApiProduct, mapApiRate, mapApiStand, type ApiExchangeRate, type ApiProduct, type ApiStand } from './apiSync'
import { db } from './db'
import type { Sale, SyncReport } from '@/domain/types'
import { useAuth } from '@/store/auth'
import { useConnectivity } from '@/store/connectivity'

let inFlight = false

const emptyReport = (skipped: boolean): SyncReport => ({
  skipped,
  pushed: 0,
  duplicates: 0,
  conflicts: 0,
  at: Date.now(),
})

async function pushSaleToLaravel(
  sale: Sale,
): Promise<
  | { ok: true; duplicate: boolean; syncedAt: number; receiptToken?: string }
  | { ok: false; retryable: boolean; message: string }
> {
  const changeUsdPart = sale.changeBreakdown.find((part) => part.currency === 'USD')?.amount ?? 0
  const changeCopPart = sale.changeBreakdown.find((part) => part.currency === 'COP')?.amount ?? 0

  const payload = {
    stand_id: Number(sale.standId),
    client_sale_id: sale.id,
    sold_at: new Date(sale.createdAt).toISOString(),
    items: sale.lines.map((line) => ({
      product_id: Number(line.productId),
      ...(line.productVariantId ? { product_variant_id: line.productVariantId } : {}),
      quantity: line.quantity,
    })),
    payments: sale.payments.map((payment) => ({
      method: payment.method,
      currency: payment.currency === 'VES' ? 'BS' : payment.currency,
      amount: payment.amount,
      ...(payment.reference ? { reference: payment.reference } : {}),
    })),
    change_usd: changeUsdPart,
    ...(changeCopPart > 0 ? { change_cop: changeCopPart } : {}),
  }

  try {
    const res = await apiFetch<{ already_synced?: boolean; sale?: { receipt_token?: string } }>('/api/sales', {
      method: 'POST',
      body: JSON.stringify(payload),
    })

    return {
      ok: true,
      duplicate: Boolean(res?.already_synced),
      syncedAt: Date.now(),
      receiptToken: res?.sale?.receipt_token,
    }
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 422 || error.status === 403 || error.status === 404) {
        return { ok: false, retryable: false, message: error.message }
      }
      return { ok: false, retryable: true, message: error.message }
    }
    return { ok: false, retryable: true, message: 'Sin conexión con el servidor.' }
  }
}

/**
 * Empuja las ventas pendientes en IndexedDB al backend Laravel (/api/sales).
 * - Idempotente por `client_sale_id`.
 * - Marca conflictos (422) cuando falta stock o hay pago móvil repetido.
 */
export async function syncNow(): Promise<SyncReport> {
  const conn = useConnectivity.getState()
  const { token } = useAuth.getState()

  if (!conn.isOnline || !token) return emptyReport(true)
  if (inFlight) return emptyReport(true)

  inFlight = true
  conn.setSyncing(true)

  let pushed = 0
  let duplicates = 0
  let conflicts = 0

  try {
    // 1. Sincronizar mutaciones offline en cola (productos, stock, stand, tasa)
    const outboxItems = await db.outbox.orderBy('id').toArray()
    const idMap = new Map<string, string>()

    for (const entry of outboxItems) {
      let resolvedUrl = entry.url
      for (const [tempId, realId] of idMap.entries()) {
        resolvedUrl = resolvedUrl.replace(tempId, realId)
      }

      try {
        if (entry.type === 'product_create') {
          const created = await apiFetch<ApiProduct>(resolvedUrl, {
            method: entry.method,
            body: entry.body ? JSON.stringify(entry.body) : undefined,
          })
          if (entry.localId) {
            idMap.set(entry.localId, String(created.id))
            await db.products.delete(entry.localId)
          }
          await db.products.put(mapApiProduct(created))
        } else if (entry.type === 'product_update') {
          const updated = await apiFetch<ApiProduct>(resolvedUrl, {
            method: entry.method,
            body: entry.body ? JSON.stringify(entry.body) : undefined,
          })
          await db.products.put(mapApiProduct(updated))
        } else if (entry.type === 'stand_update') {
          const updated = await apiFetch<ApiStand>(resolvedUrl, {
            method: entry.method,
            body: entry.body ? JSON.stringify(entry.body) : undefined,
          })
          await db.stands.put(mapApiStand(updated))
        } else if (entry.type === 'rate_update') {
          const updated = await apiFetch<ApiExchangeRate>(resolvedUrl, {
            method: entry.method,
            body: entry.body ? JSON.stringify(entry.body) : undefined,
          })
          await db.rates.put(mapApiRate(updated))
        } else {
          await apiFetch(resolvedUrl, {
            method: entry.method,
            body: entry.body ? JSON.stringify(entry.body) : undefined,
          })
        }
        if (entry.id !== undefined) await db.outbox.delete(entry.id)
      } catch (err) {
        if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
          // Error de validación/permisos definitivo: descartar para no bloquear la cola
          if (entry.id !== undefined) await db.outbox.delete(entry.id)
        } else {
          // Error de red: detener y reintentar cuando vuelva la conexión
          break
        }
      }
    }

    // 2. Sincronizar ventas pendientes
    const pending = await db.sales
      .where('status')
      .anyOf('pending', 'syncing')
      .sortBy('createdAt')

    for (const sale of pending) {
      await db.sales.update(sale.id, {
        status: 'syncing',
        attempts: (sale.attempts ?? 0) + 1,
      })

      const result = await pushSaleToLaravel(sale)

      if (result.ok) {
        await db.sales.update(sale.id, {
          status: 'synced',
          syncedAt: result.syncedAt,
          ...(result.receiptToken ? { receiptToken: result.receiptToken } : {}),
          lastError: undefined,
        })
        if (result.duplicate) duplicates += 1
        else pushed += 1
      } else if (result.retryable) {
        await db.sales.update(sale.id, {
          status: 'pending',
          lastError: result.message,
        })
      } else {
        await db.sales.update(sale.id, {
          status: 'conflict',
          lastError: result.message,
        })
        conflicts += 1
      }
    }
  } finally {
    inFlight = false
    const at = Date.now()
    const store = useConnectivity.getState()
    store.setSyncing(false)
    store.setLastSyncAt(at)
    await store.refreshCounts()
  }

  return { skipped: false, pushed, duplicates, conflicts, at: Date.now() }
}
