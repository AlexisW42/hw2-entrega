import type { ExchangeRate } from '@/domain/types'
import { DEFAULT_RATE_VES_PER_USD } from '@/domain/seed'
import { apiFetch } from './api'
import { mapApiRate, type ApiExchangeRate } from './apiSync'
import { db } from './db'
import { localDateKey } from './format'
import { useAuth } from '@/store/auth'
import { useConnectivity } from '@/store/connectivity'

export async function getTodayRate(): Promise<ExchangeRate> {
  const date = localDateKey()

  if (useConnectivity.getState().isOnline) {
    try {
      const remote = await apiFetch<ApiExchangeRate>('/api/exchange-rate/today', { skipAuth: true })
      const mapped = mapApiRate(remote)
      await db.rates.put(mapped)
      return mapped
    } catch {
      // Fallback a caché local si la API no responde
    }
  }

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

export async function setTodayRate(
  rateVesPerUsd: number,
  updatedBy: string,
  rateCopPerUsd?: number,
): Promise<ExchangeRate> {
  const date = localDateKey()
  const { token } = useAuth.getState()

  if (useConnectivity.getState().isOnline && token) {
    try {
      const saved = await apiFetch<ApiExchangeRate>('/api/exchange-rates', {
        method: 'POST',
        body: JSON.stringify({
          rate: rateVesPerUsd,
          ...(rateCopPerUsd ? { rate_cop: rateCopPerUsd } : {}),
          effective_date: date,
        }),
      })
      const mapped = mapApiRate(saved)
      await db.rates.put(mapped)
      return mapped
    } catch {
      // Si falla, guardamos localmente
    }
  }

  const record: ExchangeRate = {
    id: date,
    date,
    rateVesPerUsd,
    rateCopPerUsd,
    updatedBy,
    updatedAt: Date.now(),
  }
  await db.rates.put(record)
  if (token) {
    await db.outbox.add({
      type: 'rate_update',
      url: '/api/exchange-rates',
      method: 'POST',
      body: {
        rate: rateVesPerUsd,
        ...(rateCopPerUsd ? { rate_cop: rateCopPerUsd } : {}),
        effective_date: date,
      },
      createdAt: Date.now(),
    })
    await useConnectivity.getState().refreshCounts()
  }
  return record
}

export async function syncTodayRateFromBcv(
  target: 'all' | 'bs' | 'cop' = 'all',
): Promise<ExchangeRate> {
  const remote = await apiFetch<ApiExchangeRate>('/api/exchange-rates/sync', {
    method: 'POST',
    body: JSON.stringify({ target }),
  })
  const mapped = mapApiRate(remote)
  await db.rates.put(mapped)
  return mapped
}
