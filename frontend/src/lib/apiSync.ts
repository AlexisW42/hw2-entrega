import { apiFetch } from './api'
import { db } from './db'
import { localDateKey } from './format'
import { useAuth } from '@/store/auth'
import type { ExchangeRate, Product, Role, Sale, Stand, User } from '@/domain/types'

interface ApiPaginated<T> {
  data: T[]
}

export interface ApiStand {
  id: number
  user_id: number
  name: string
  slug: string
  description: string | null
  is_active: boolean
  user?: { id: number; name: string }
}

export interface ApiProduct {
  id: number
  stand_id: number
  category_id: number | null
  name: string
  description: string | null
  sku: string | null
  price_usd: string | number
  stock: number
  is_active: boolean
  image_url: string | null
  category?: { id: number; name: string; slug: string } | null
}

export interface ApiExchangeRate {
  id: number
  rate: string | number
  rate_cop?: string | number | null
  effective_date: string
  source?: string
}

interface ApiSale {
  id: number
  client_sale_id: string | null
  stand_id: number
  user_id: number
  exchange_rate: string | number
  total_usd: string | number
  total_bs: string | number
  paid_usd: string | number
  change_usd: string | number
  change_bs: string | number
  sold_at: string
  items: Array<{
    product_id: number
    product_name: string
    quantity: number
    unit_price_usd: string | number
    subtotal_usd: string | number
  }>
  payments: Array<{
    method: 'efectivo' | 'pago_movil' | 'divisas'
    currency: 'USD' | 'BS' | 'COP'
    amount: string | number
    reference: string | null
  }>
}

const STAND_EMOJIS = ['☕', '🥐', '🎨', '⚡', '🌱', '🎁']
const STAND_ACCENTS = ['#E06D2B', '#2563EB', '#0F766E', '#9333EA', '#CA8A04']

export function mapApiStand(s: ApiStand): Stand {
  return {
    id: String(s.id),
    name: s.name,
    ownerName: s.user?.name ?? 'Emprendedor',
    category: 'Feria IW',
    tagline: s.description ?? 'Stand participante de la Industrial Week.',
    emoji: STAND_EMOJIS[s.id % STAND_EMOJIS.length],
    accent: STAND_ACCENTS[s.id % STAND_ACCENTS.length],
    qrCode: s.slug,
    status: s.is_active ? 'open' : 'closed',
  }
}

export function mapApiProduct(p: ApiProduct): Product {
  return {
    id: String(p.id),
    standId: String(p.stand_id),
    name: p.name,
    description: p.description ?? '',
    priceUsd: Number(p.price_usd),
    stock: Number(p.stock),
    lowStockThreshold: 5,
    active: Boolean(p.is_active),
    category: p.category?.name ?? 'General',
    emoji: '📦',
  }
}

export function mapApiRate(r: ApiExchangeRate): ExchangeRate {
  const date = r.effective_date?.slice(0, 10) || localDateKey()
  return {
    id: date,
    date,
    rateVesPerUsd: Number(r.rate),
    updatedBy: (r.source ?? 'BCV').toUpperCase(),
    updatedAt: Date.now(),
  }
}

function mapApiSale(s: ApiSale): Sale {
  const changeUsd = Number(s.change_usd)
  const changeVes = Number(s.change_bs)
  const changeBreakdown: Sale['changeBreakdown'] = []
  if (changeUsd > 0) changeBreakdown.push({ currency: 'USD', amount: changeUsd })
  if (changeVes > 0) changeBreakdown.push({ currency: 'VES', amount: changeVes })

  return {
    id: s.client_sale_id || `srv-${s.id}`,
    standId: String(s.stand_id),
    cashierId: String(s.user_id),
    cashierName: 'Caja Stand',
    createdAt: new Date(s.sold_at).getTime() || Date.now(),
    rateVesPerUsd: Number(s.exchange_rate),
    lines: s.items.map((item) => ({
      productId: String(item.product_id),
      name: item.product_name,
      quantity: item.quantity,
      unitPriceUsd: Number(item.unit_price_usd),
      subtotalUsd: Number(item.subtotal_usd),
    })),
    totalUsd: Number(s.total_usd),
    totalVes: Number(s.total_bs),
    payments: s.payments.map((pay) => ({
      method: pay.method,
      currency: pay.currency === 'BS' ? 'VES' : 'USD',
      amount: Number(pay.amount),
      reference: pay.reference ?? undefined,
    })),
    paidUsd: Number(s.paid_usd),
    changeUsd,
    changeVes,
    changeBreakdown,
    status: 'synced',
    attempts: 1,
    syncedAt: Date.now(),
  }
}

/**
 * Sincroniza stands, productos, tasa BCV y ventas (si hay sesión JWT) desde Laravel hacia Dexie.
 * Si la API no está disponible, falla silenciosamente manteniendo los datos locales.
 */
export async function hydrateFromServer(): Promise<boolean> {
  try {
    const [standsRes, productsRes, rateRes] = await Promise.all([
      apiFetch<ApiPaginated<ApiStand>>('/api/stands?per_page=100', { skipAuth: true }),
      apiFetch<ApiPaginated<ApiProduct>>('/api/products?per_page=100&only_active=0', { skipAuth: true }),
      apiFetch<ApiExchangeRate>('/api/exchange-rate/today', { skipAuth: true }).catch(() => null),
    ])

    const stands = standsRes.data.map(mapApiStand)
    const products = productsRes.data.map(mapApiProduct)

    await db.transaction('rw', db.stands, db.products, db.rates, async () => {
      await db.stands.clear()
      if (stands.length > 0) await db.stands.bulkPut(stands)

      await db.products.clear()
      if (products.length > 0) await db.products.bulkPut(products)

      if (rateRes) {
        await db.rates.put(mapApiRate(rateRes))
      }
    })

    const { token } = useAuth.getState()
    if (token) {
      const salesRes = await apiFetch<ApiPaginated<ApiSale>>('/api/sales?per_page=100')
      const localUnsynced = new Set(
        (await db.sales.where('status').anyOf('pending', 'syncing', 'conflict').primaryKeys()) as string[],
      )
      const serverSales = salesRes.data.map(mapApiSale).filter((s) => !localUnsynced.has(s.id))
      if (serverSales.length > 0) {
        await db.sales.bulkPut(serverSales)
      }
    }

    return true
  } catch {
    return false
  }
}

interface ApiMeUser {
  id: number
  name: string
  email: string
  roles?: Array<{ id: number; name: string }>
}

/**
 * Verifica el JWT actual contra /api/auth/me y actualiza el usuario y su rol en el store.
 */
export async function verifyAuthSession(): Promise<void> {
  const { token } = useAuth.getState()
  if (!token) return

  try {
    const me = await apiFetch<ApiMeUser>('/api/auth/me')
    const roleName = (me.roles?.[0]?.name ?? 'emprendedor') as Role
    let standId: string | undefined

    if (roleName === 'emprendedor') {
      const standsRes = await apiFetch<ApiPaginated<ApiStand>>(
        `/api/stands?user_id=${me.id}&per_page=1`,
        { skipAuth: true },
      ).catch(() => null)
      if (standsRes?.data?.[0]) {
        standId = String(standsRes.data[0].id)
      }
    }

    const initials = me.name
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('')

    const mappedUser: User = {
      id: String(me.id),
      name: me.name,
      email: me.email,
      role: roleName,
      standId,
      initials: initials || 'IW',
    }

    useAuth.getState().login(mappedUser, token)
  } catch {
    // Si la API devuelve 401, apiFetch ya limpia la sesión; si está offline, se mantiene el caché local.
  }
}

/**
 * Invalida el JWT actual en Laravel (/api/auth/logout).
 */
export async function logoutFromServer(): Promise<void> {
  const { token } = useAuth.getState()
  if (!token) return

  try {
    await apiFetch('/api/auth/logout', { method: 'POST' })
  } catch {
    // Si está offline o el token ya expiró, se cierra sesión localmente igual.
  }
}
