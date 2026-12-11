import type { ExchangeRate } from '@/domain/types'
import { DEFAULT_RATE_VES_PER_USD } from '@/domain/seed'
import { db } from './db'
import { localDateKey } from './format'

export async function getTodayRate(): Promise<ExchangeRate> {
  const date = localDateKey()
  const existing = await db.rates.get(date)
  if (existing) return existing

  const latest = await db.rates.orderBy('date').last()
  return (
    latest ?? {
      id: date,
      date,
      rateVesPerUsd: DEFAULT_RATE_VES_PER_USD,
      updatedBy: 'Sistema',
      updatedAt: Date.now(),
    }
  )
}

export async function setTodayRate(rateVesPerUsd: number, updatedBy: string): Promise<ExchangeRate> {
  const date = localDateKey()
  const record: ExchangeRate = {
    id: date,
    date,
    rateVesPerUsd,
    updatedBy,
    updatedAt: Date.now(),
  }
  await db.rates.put(record)
  return record
}
