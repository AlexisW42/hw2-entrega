import type { DuplicateMatch, Payment, Sale } from '@/domain/types'
import { apiFetch } from './api'
import { db } from './db'
import { useAuth } from '@/store/auth'
import { useConnectivity } from '@/store/connectivity'

const LOOKBACK_MS = 1000 * 60 * 60 * 24 * 30

/**
 * Busca pagos móviles previos en IndexedDB y, si hay conexión y sesión JWT,
 * verifica también en el servidor (/api/payments/check-pago-movil) si la referencia ya fue usada.
 */
export async function findDuplicateMobilePayments(
  standId: string,
  candidate: Payment,
  excludeSaleId?: string,
): Promise<DuplicateMatch[]> {
  if (candidate.method !== 'pago_movil') return []

  const sales = await db.sales.where('standId').equals(standId).toArray()
  const since = Date.now() - LOOKBACK_MS
  const reference = candidate.reference?.trim()
  const matches: DuplicateMatch[] = []

  for (const sale of sales) {
    if (sale.id === excludeSaleId) continue
    if (sale.createdAt < since) continue

    for (const payment of sale.payments) {
      if (payment.method !== 'pago_movil') continue

      const sameReference =
        !!reference && !!payment.reference && payment.reference.trim() === reference
      const sameAmount =
        Math.abs(payment.amount - candidate.amount) < 0.005 &&
        payment.currency === candidate.currency &&
        candidate.amount > 0

      if (sameReference) {
        matches.push({ sale, payment, reason: 'Misma referencia de pago móvil' })
      } else if (sameAmount) {
        matches.push({ sale, payment, reason: 'Mismo monto en pago móvil' })
      }
    }
  }

  if (
    reference &&
    useConnectivity.getState().isOnline &&
    useAuth.getState().token &&
    !matches.some((m) => m.payment.reference?.trim() === reference)
  ) {
    try {
      const check = await apiFetch<{ is_duplicate: boolean; message: string }>(
        `/api/payments/check-pago-movil?reference=${encodeURIComponent(reference)}`,
      )
      if (check.is_duplicate) {
        const placeholderSale: Sale = {
          id: `srv-ref-${reference}`,
          standId,
          cashierId: '',
          cashierName: 'Servidor',
          createdAt: Date.now(),
          rateVesPerUsd: 0,
          lines: [],
          totalUsd: candidate.amount,
          totalVes: candidate.amount,
          payments: [candidate],
          paidUsd: 0,
          changeUsd: 0,
          changeVes: 0,
          changeBreakdown: [],
          status: 'synced',
          attempts: 1,
        }
        matches.push({
          sale: placeholderSale,
          payment: candidate,
          reason: check.message || 'Referencia ya registrada en el servidor',
        })
      }
    } catch {
      // Si falla la consulta al servidor, mantenemos las coincidencias locales
    }
  }

  return matches
}
