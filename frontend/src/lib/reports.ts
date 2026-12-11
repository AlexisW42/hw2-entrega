import type { Currency, PaymentMethod, Sale } from '@/domain/types'
import { round2, toUsd } from './currency'

export interface MethodStat {
  method: PaymentMethod
  count: number
  grossUsd: number
}

export interface CurrencyStat {
  currency: Currency
  gross: number
  payments: number
}

export interface ProductStat {
  productId: string
  name: string
  quantity: number
  totalUsd: number
}

export interface SalesSummary {
  count: number
  totalUsd: number
  totalVes: number
  changeGivenUsd: number
  changeGivenVes: number
  unitsSold: number
  byMethod: MethodStat[]
  byCurrency: CurrencyStat[]
  statuses: { pending: number; syncing: number; synced: number; conflict: number }
  topProducts: ProductStat[]
}

export function summarizeSales(sales: Sale[]): SalesSummary {
  const methods: Record<PaymentMethod, MethodStat> = {
    efectivo: { method: 'efectivo', count: 0, grossUsd: 0 },
    pago_movil: { method: 'pago_movil', count: 0, grossUsd: 0 },
    divisas: { method: 'divisas', count: 0, grossUsd: 0 },
  }
  const currencies: Record<Currency, CurrencyStat> = {
    USD: { currency: 'USD', gross: 0, payments: 0 },
    VES: { currency: 'VES', gross: 0, payments: 0 },
    COP: { currency: 'COP', gross: 0, payments: 0 },
  }
  const products = new Map<string, ProductStat>()

  let totalUsd = 0
  let totalVes = 0
  let changeGivenUsd = 0
  let changeGivenVes = 0
  let unitsSold = 0
  const statuses = { pending: 0, syncing: 0, synced: 0, conflict: 0 }

  for (const sale of sales) {
    totalUsd += sale.totalUsd
    totalVes += sale.totalVes
    changeGivenUsd += sale.changeUsd
    changeGivenVes += sale.changeVes

    if (sale.status in statuses) statuses[sale.status] += 1

    for (const line of sale.lines) {
      unitsSold += line.quantity
      const current = products.get(line.productId) ?? {
        productId: line.productId,
        name: line.name,
        quantity: 0,
        totalUsd: 0,
      }
      current.quantity += line.quantity
      current.totalUsd = round2(current.totalUsd + line.subtotalUsd)
      products.set(line.productId, current)
    }

    for (const payment of sale.payments) {
      const grossUsd = toUsd(payment.amount, payment.currency, sale.rateVesPerUsd)
      methods[payment.method].count += 1
      methods[payment.method].grossUsd = round2(methods[payment.method].grossUsd + grossUsd)

      currencies[payment.currency].gross = round2(
        currencies[payment.currency].gross + payment.amount,
      )
      currencies[payment.currency].payments += 1
    }
  }

  return {
    count: sales.length,
    totalUsd: round2(totalUsd),
    totalVes: round2(totalVes),
    changeGivenUsd: round2(changeGivenUsd),
    changeGivenVes: round2(changeGivenVes),
    unitsSold,
    byMethod: Object.values(methods),
    byCurrency: Object.values(currencies),
    statuses,
    topProducts: Array.from(products.values()).sort((a, b) => b.totalUsd - a.totalUsd),
  }
}
