import Dexie, { type Table } from 'dexie'
import type { ExchangeRate, Product, Sale, Stand, User } from '@/domain/types'
import { DEFAULT_RATE_VES_PER_USD, DEMO_USERS, PRODUCTS, STANDS } from '@/domain/seed'
import { localDateKey } from './format'

export interface MetaRecord {
  key: string
  value: unknown
}

export interface OutboxRecord {
  id?: number
  type: 'product_create' | 'product_update' | 'product_stock' | 'product_delete' | 'stand_update' | 'rate_update'
  localId?: string
  url: string
  method: 'POST' | 'PUT' | 'DELETE'
  body?: Record<string, unknown>
  createdAt: number
}

class FeriaDB extends Dexie {
  users!: Table<User, string>
  stands!: Table<Stand, string>
  products!: Table<Product, string>
  sales!: Table<Sale, string>
  rates!: Table<ExchangeRate, string>
  meta!: Table<MetaRecord, string>
  outbox!: Table<OutboxRecord, number>

  constructor() {
    super('iw-feria')
    this.version(1).stores({
      users: 'id, role, standId, email',
      stands: 'id, qrCode, category',
      products: 'id, standId, name, stock',
      sales: 'id, standId, cashierId, createdAt, status',
      rates: 'id, date',
      meta: 'key',
    })
    this.version(2).stores({
      users: 'id, role, standId, email',
      stands: 'id, qrCode, category',
      products: 'id, standId, name, stock',
      sales: 'id, standId, cashierId, createdAt, status',
      rates: 'id, date',
      meta: 'key',
      outbox: '++id, createdAt',
    })
  }
}

export const db = new FeriaDB()

let initPromise: Promise<void> | null = null

/**
 * Abre la base local e inserta los datos semilla una sola vez.
 * La operación es idempotente y segura ante montajes dobles (StrictMode).
 */
export function initDb(): Promise<void> {
  if (initPromise) return initPromise

  initPromise = (async () => {
    await db.open()
    const alreadySeeded = await db.meta.get('seeded')
    if (alreadySeeded) return

    await db.transaction('rw', db.users, db.stands, db.products, db.rates, db.meta, async () => {
      if ((await db.users.count()) === 0) {
        await db.users.bulkAdd(DEMO_USERS)
        await db.stands.bulkAdd(STANDS)
        await db.products.bulkAdd(PRODUCTS)
      }

      const date = localDateKey()
      if (!(await db.rates.get(date))) {
        await db.rates.put({
          id: date,
          date,
          rateVesPerUsd: DEFAULT_RATE_VES_PER_USD,
          updatedBy: 'Sistema',
          updatedAt: Date.now(),
        })
      }

      await db.meta.put({ key: 'seeded', value: true })
    })
  })()

  return initPromise
}
