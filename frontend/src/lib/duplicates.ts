import type { DuplicateMatch, Payment, Sale } from '@/domain/types'
import { db } from './db'

const LOOKBACK_MS = 1000 * 60 * 60 * 24 * 30

/**
 * Busca pagos móviles previos que coincidan por referencia o por monto+moneda.
 * Es una alerta no bloqueante: el emprendedor decide si continúa.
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

  return matches
}
