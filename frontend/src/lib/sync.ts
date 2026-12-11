import { db } from './db'
import { pushSaleToServer } from './mockServer'
import type { SyncReport } from '@/domain/types'
import { useConnectivity } from '@/store/connectivity'

let inFlight = false

const emptyReport = (skipped: boolean): SyncReport => ({
  skipped,
  pushed: 0,
  duplicates: 0,
  conflicts: 0,
  at: Date.now(),
})

/**
 * Empuja las ventas pendientes al servidor simulado.
 * - Idempotente: el servidor deduplica por `sale.id`.
 * - Marca conflictos cuando el stock del servidor no alcanza.
 */
export async function syncNow(): Promise<SyncReport> {
  const conn = useConnectivity.getState()

  if (!conn.isOnline) return emptyReport(true)
  if (inFlight) return emptyReport(true)

  inFlight = true
  conn.setSyncing(true)

  let pushed = 0
  let duplicates = 0
  let conflicts = 0

  try {
    const pending = await db.sales
      .where('status')
      .anyOf('pending', 'syncing')
      .sortBy('createdAt')

    for (const sale of pending) {
      await db.sales.update(sale.id, {
        status: 'syncing',
        attempts: (sale.attempts ?? 0) + 1,
      })

      const result = await pushSaleToServer(sale)

      if (result.ok) {
        await db.sales.update(sale.id, {
          status: 'synced',
          syncedAt: result.syncedAt,
          lastError: undefined,
        })
        if (result.duplicate) duplicates += 1
        else pushed += 1
      } else {
        const message = `Stock insuficiente de ${result.conflict.name}: pediste ${result.conflict.requested}, disponible ${result.conflict.available}.`
        await db.sales.update(sale.id, {
          status: 'conflict',
          lastError: message,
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
