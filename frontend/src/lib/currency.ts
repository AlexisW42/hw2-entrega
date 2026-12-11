import type { ChangePart, Currency } from '@/domain/types'

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100

export function toUsd(
  amount: number,
  currency: Currency,
  rateVesPerUsd: number,
  rateCopPerUsd = 0,
): number {
  if (currency === 'USD') return round2(amount)
  if (currency === 'COP') return rateCopPerUsd > 0 ? round2(amount / rateCopPerUsd) : 0
  return round2(amount / rateVesPerUsd)
}

export function toVes(amount: number, currency: Currency, rateVesPerUsd: number): number {
  if (currency === 'VES') return round2(amount)
  return round2(amount * rateVesPerUsd)
}

export function convert(
  amount: number,
  from: Currency,
  to: Currency,
  rateVesPerUsd: number,
): number {
  if (from === to) return round2(amount)
  return to === 'USD' ? toUsd(amount, from, rateVesPerUsd) : toVes(amount, from, rateVesPerUsd)
}

export interface ChangeSummary {
  paidUsd: number
  changeUsd: number
  changeVes: number
  sufficient: boolean
}

export function summarizeChange(
  totalUsd: number,
  paidUsd: number,
  rateVesPerUsd: number,
): ChangeSummary {
  const raw = round2(paidUsd - totalUsd)
  const changeUsd = raw < 0 ? raw : round2(raw)
  return {
    paidUsd: round2(paidUsd),
    changeUsd,
    changeVes: round2(changeUsd * rateVesPerUsd),
    sufficient: changeUsd >= -0.005,
  }
}

export type ChangeMode = 'ves' | 'usd' | 'cop' | 'mixed'

/**
 * Construye el desglose del vuelto en una o dos monedas.
 * - `ves`: todo el vuelto en bolívares.
 * - `usd`: todo el vuelto en dólares.
 * - `cop`: todo el vuelto en pesos colombianos.
 * - `mixed`: dólares enteros + equivalente en Bs de los centavos restantes.
 */
export function buildChangeBreakdown(
  changeUsd: number,
  rateVesPerUsd: number,
  mode: ChangeMode,
  rateCopPerUsd = 0,
): ChangePart[] {
  if (changeUsd <= 0) return []

  if (mode === 'usd') {
    return [{ currency: 'USD', amount: round2(changeUsd) }]
  }

  if (mode === 'cop' && rateCopPerUsd > 0) {
    return [{ currency: 'COP', amount: round2(changeUsd * rateCopPerUsd) }]
  }

  if (mode === 'ves') {
    return [{ currency: 'VES', amount: round2(changeUsd * rateVesPerUsd) }]
  }

  const wholeUsd = Math.floor(round2(changeUsd))
  const restUsd = round2(changeUsd - wholeUsd)
  const parts: ChangePart[] = []

  if (wholeUsd > 0) parts.push({ currency: 'USD', amount: wholeUsd })
  if (restUsd > 0) parts.push({ currency: 'VES', amount: round2(restUsd * rateVesPerUsd) })
  if (parts.length === 0) parts.push({ currency: 'VES', amount: 0 })

  return parts
}

export function describeBreakdown(parts: ChangePart[]): string {
  if (parts.length === 0) return 'Sin vuelto'
  return parts
    .map((part) => {
      if (part.currency === 'USD') {
        return `$${part.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      }
      if (part.currency === 'COP') {
        return `COP ${part.amount.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
      }
      return `Bs ${part.amount.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    })
    .join(' + ')
}
