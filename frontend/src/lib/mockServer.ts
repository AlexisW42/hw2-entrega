import type { Sale } from '@/domain/types'
import { PRODUCTS } from '@/domain/seed'

const STORAGE_KEY = 'iw-feria-server-v1'

interface ServerState {
  stock: Record<string, number>
  sales: Record<string, { standId: string; at: number }>
}

export type ServerPushResult =
  | { ok: true; duplicate: boolean; syncedAt: number }
  | {
      ok: false
      conflict: { productId: string; name: string; requested: number; available: number }
    }

function initialState(): ServerState {
  const stock: Record<string, number> = {}
  for (const product of PRODUCTS) stock[product.id] = product.stock
  return { stock, sales: {} }
}

function loadState(): ServerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as ServerState
      if (parsed && parsed.stock && parsed.sales) return parsed
    }
  } catch {
    // almacenamiento no disponible: caemos al estado en memoria
  }
  return initialState()
}

let state: ServerState = loadState()

function persist(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // modo privado / cuota llena: el estado sigue en memoria
  }
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Servidor simulado con idempotencia por `sale.id` y control de stock.
 * Reintentar la misma venta nunca descuenta stock dos veces.
 */
export async function pushSaleToServer(sale: Sale): Promise<ServerPushResult> {
  await delay(420 + Math.random() * 480)

  if (state.sales[sale.id]) {
    return { ok: true, duplicate: true, syncedAt: Date.now() }
  }

  for (const line of sale.lines) {
    const available = state.stock[line.productId] ?? 0
    if (available < line.quantity) {
      return {
        ok: false,
        conflict: {
          productId: line.productId,
          name: line.name,
          requested: line.quantity,
          available,
        },
      }
    }
  }

  for (const line of sale.lines) {
    state.stock[line.productId] = (state.stock[line.productId] ?? 0) - line.quantity
  }
  state.sales[sale.id] = { standId: sale.standId, at: Date.now() }
  persist()

  return { ok: true, duplicate: false, syncedAt: Date.now() }
}

export function getServerStock(): Record<string, number> {
  return { ...state.stock }
}

/** Simula que otro dispositivo vendió unidades antes de nuestra sincronización. */
export function simulateExternalSale(productId: string, quantity: number): void {
  const available = state.stock[productId] ?? 0
  state.stock[productId] = Math.max(0, available - quantity)
  persist()
}

export function resetServerState(): void {
  state = initialState()
  persist()
}
