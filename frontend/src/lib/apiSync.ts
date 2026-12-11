import { apiFetch } from './api'
import { db } from './db'
import { localDateKey } from './format'
import { useAuth } from '@/store/auth'
import type { ExchangeRate, Product, Role, Sale, Stand, User } from '@/domain/types'

interface ApiPaginated<T> {
  data: T[]
  current_page?: number
  last_page?: number
  per_page?: number
  total?: number
}

export interface ApiStand {
  id: number
  user_id: number
  name: string
  slug: string
  category?: string | null
  description: string | null
  is_active: boolean
  user?: { id: number; name: string }
}

export interface ApiCategory {
  id: number
  name: string
  slug: string
  description?: string | null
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
  images?: Array<{ id: number; url: string; alt: string | null; is_primary: boolean; sort_order: number }>
  variants?: Array<{
    id: number
    color_name: string
    color_hex: string | null
    sku: string | null
    price_usd: string | number | null
    stock: number
    is_active: boolean
  }>
}

export interface ApiExchangeRate {
  id: number
  rate: string | number
  rate_cop?: string | number | null
  effective_date: string
  source?: string
}

export interface ApiSale {
  id: number
  client_sale_id: string | null
  receipt_token?: string | null
  stand_id: number
  user_id: number
  stand?: { id: number; name: string; slug: string; category?: string }
  user?: { id: number; name: string }
  exchange_rate: string | number
  exchange_rate_cop?: string | number | null
  total_usd: string | number
  total_bs: string | number
  total_cop?: string | number | null
  paid_usd: string | number
  change_usd: string | number
  change_bs: string | number
  change_cop?: string | number | null
  sold_at: string
  items: Array<{
    product_id: number
    product_variant_id?: number | null
    product_name: string
    color_name?: string | null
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
    category: s.category || 'Feria IW',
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
    categoryId: p.category_id ?? undefined,
    sku: p.sku ?? undefined,
    name: p.name,
    description: p.description ?? '',
    priceUsd: Number(p.price_usd),
    stock: Number(p.stock),
    lowStockThreshold: 5,
    active: Boolean(p.is_active),
    category: p.category?.name ?? 'General',
    emoji: '📦',
    imageUrl: p.image_url ?? undefined,
    images: p.images?.map((img) => ({
      id: img.id,
      url: img.url,
      alt: img.alt ?? undefined,
      isPrimary: img.is_primary,
    })),
    variants: p.variants?.map((v) => ({
      id: v.id,
      colorName: v.color_name,
      colorHex: v.color_hex ?? undefined,
      sku: v.sku ?? undefined,
      priceUsd: v.price_usd !== null ? Number(v.price_usd) : undefined,
      stock: Number(v.stock),
      isActive: Boolean(v.is_active),
    })),
  }
}

export function mapApiRate(r: ApiExchangeRate): ExchangeRate {
  const date = r.effective_date?.slice(0, 10) || localDateKey()
  return {
    id: date,
    date,
    rateVesPerUsd: Number(r.rate),
    rateCopPerUsd: r.rate_cop ? Number(r.rate_cop) : undefined,
    updatedBy: (r.source ?? 'BCV').toUpperCase(),
    updatedAt: Date.now(),
  }
}

function mapApiSale(s: ApiSale): Sale {
  const changeUsd = Number(s.change_usd)
  const changeVes = Number(s.change_bs)
  const changeCop = s.change_cop ? Number(s.change_cop) : 0
  const changeBreakdown: Sale['changeBreakdown'] = []
  if (changeUsd > 0) changeBreakdown.push({ currency: 'USD', amount: changeUsd })
  if (changeVes > 0) changeBreakdown.push({ currency: 'VES', amount: changeVes })
  if (changeCop > 0) changeBreakdown.push({ currency: 'COP', amount: changeCop })

  return {
    id: s.client_sale_id || `srv-${s.id}`,
    receiptToken: s.receipt_token ?? undefined,
    standId: String(s.stand_id),
    standName: s.stand?.name,
    cashierId: String(s.user_id),
    cashierName: s.user?.name ?? 'Caja Stand',
    createdAt: new Date(s.sold_at).getTime() || Date.now(),
    rateVesPerUsd: Number(s.exchange_rate),
    rateCopPerUsd: s.exchange_rate_cop ? Number(s.exchange_rate_cop) : undefined,
    lines: s.items.map((item) => ({
      productId: String(item.product_id),
      productVariantId: item.product_variant_id ?? undefined,
      colorName: item.color_name ?? undefined,
      name: item.color_name ? `${item.product_name} (${item.color_name})` : item.product_name,
      quantity: item.quantity,
      unitPriceUsd: Number(item.unit_price_usd),
      subtotalUsd: Number(item.subtotal_usd),
    })),
    totalUsd: Number(s.total_usd),
    totalVes: Number(s.total_bs),
    totalCop: s.total_cop ? Number(s.total_cop) : undefined,
    payments: s.payments.map((pay) => ({
      method: pay.method,
      currency: pay.currency === 'BS' ? 'VES' : pay.currency,
      amount: Number(pay.amount),
      reference: pay.reference ?? undefined,
    })),
    paidUsd: Number(s.paid_usd),
    changeUsd,
    changeVes,
    changeCop,
    changeBreakdown,
    status: 'synced',
    attempts: 1,
    syncedAt: Date.now(),
  }
}

export type ReportPeriod = 'day' | 'week' | 'month'

export interface ApiReportResponse {
  period: ReportPeriod
  range: { from: string; to: string }
  summary: {
    stands_with_sales?: number
    sales_count: number
    units_sold: number
    total_usd: string
    total_bs: string
    total_cop: string
    paid_usd: string
    paid_bs: string
    paid_cop: string
    change_usd: string
    change_bs: string
    change_cop: string
  }
  by_stand?: Array<{
    stand_id: number
    stand_name: string | null
    stand_slug: string | null
    sales_count: number
    units_sold: number
    total_usd: string
    total_bs: string
    total_cop: string
  }>
  by_payment_method: Array<{
    method: 'efectivo' | 'pago_movil' | 'divisas'
    count: number
    amount_usd: string
    amount_bs: string
    amount_cop: string
  }>
  by_currency?: Array<{
    currency: 'USD' | 'BS' | 'COP'
    count: number
    amount: string
    amount_usd: string
  }>
  daily_breakdown?: Array<{
    date: string
    sales_count: number
    total_usd: string
    total_bs: string
    total_cop: string
  }>
  top_products: Array<{
    product_id: number
    product_variant_id: number | null
    product_name: string
    color_name: string | null
    units_sold: number
    total_usd: string
    total_bs: string
    total_cop: string
  }>
}

export async function fetchStandReport(
  standId: string,
  period: ReportPeriod,
  date?: string,
): Promise<ApiReportResponse> {
  const qs = new URLSearchParams({ period })
  if (date) qs.set('date', date)
  return apiFetch<ApiReportResponse>(`/api/reports/stand/${standId}?${qs.toString()}`)
}

export async function fetchGeneralReport(
  period: ReportPeriod,
  date?: string,
): Promise<ApiReportResponse> {
  const qs = new URLSearchParams({ period })
  if (date) qs.set('date', date)
  return apiFetch<ApiReportResponse>(`/api/reports/general?${qs.toString()}`)
}

export async function fetchSalesFromServer(params?: {
  standId?: string
  date?: string
  page?: number
  perPage?: number
}): Promise<{ sales: Sale[]; currentPage: number; lastPage: number; total: number }> {
  const qs = new URLSearchParams()
  if (params?.standId) qs.set('stand_id', params.standId)
  if (params?.date) qs.set('date', params.date)
  if (params?.page) qs.set('page', String(params.page))
  qs.set('per_page', String(params?.perPage ?? 15))

  const res = await apiFetch<ApiPaginated<ApiSale>>(`/api/sales?${qs.toString()}`)
  return {
    sales: res.data.map(mapApiSale),
    currentPage: res.current_page ?? 1,
    lastPage: res.last_page ?? 1,
    total: res.total ?? res.data.length,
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
      const firstPage = await fetchSalesFromServer({ page: 1, perPage: 100 })
      const allServerSales = [...firstPage.sales]
      for (let page = 2; page <= firstPage.lastPage; page++) {
        const next = await fetchSalesFromServer({ page, perPage: 100 })
        allServerSales.push(...next.sales)
      }

      const localUnsynced = new Set(
        (await db.sales.where('status').anyOf('pending', 'syncing', 'conflict').primaryKeys()) as string[],
      )
      const serverSales = allServerSales.filter((s) => !localUnsynced.has(s.id))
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
