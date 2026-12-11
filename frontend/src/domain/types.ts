export type Role = 'emprendedor' | 'organizador' | 'comprador'

export type Currency = 'USD' | 'VES' | 'COP'

export type PaymentMethod = 'efectivo' | 'pago_movil' | 'divisas'

export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'conflict'

export type StandStatus = 'open' | 'closed'

export interface User {
  id: string
  name: string
  email: string
  role: Role
  standId?: string
  initials: string
}

export interface Stand {
  id: string
  name: string
  ownerName: string
  category: string
  tagline: string
  emoji: string
  accent: string
  qrCode: string
  status: StandStatus
}

export interface ProductImageItem {
  id?: number
  url: string
  alt?: string
  isPrimary?: boolean
}

export interface ProductVariantItem {
  id?: number
  colorName: string
  colorHex?: string
  sku?: string
  priceUsd?: number
  stock: number
  isActive?: boolean
}

export interface Product {
  id: string
  standId: string
  categoryId?: number
  sku?: string
  name: string
  description: string
  priceUsd: number
  stock: number
  lowStockThreshold: number
  active: boolean
  category: string
  emoji: string
  imageUrl?: string
  images?: ProductImageItem[]
  variants?: ProductVariantItem[]
}

export interface ExchangeRate {
  id: string
  date: string
  rateVesPerUsd: number
  rateCopPerUsd?: number
  updatedBy: string
  updatedAt: number
}

export interface Payment {
  method: PaymentMethod
  currency: Currency
  amount: number
  reference?: string
  bank?: string
  phone?: string
}

export interface SaleLine {
  productId: string
  productVariantId?: number
  colorName?: string
  name: string
  quantity: number
  unitPriceUsd: number
  subtotalUsd: number
}

export interface ChangePart {
  currency: Currency
  amount: number
}

export interface Sale {
  id: string
  receiptToken?: string
  standId: string
  standName?: string
  cashierId: string
  cashierName: string
  createdAt: number
  rateVesPerUsd: number
  rateCopPerUsd?: number
  lines: SaleLine[]
  totalUsd: number
  totalVes: number
  totalCop?: number
  payments: Payment[]
  paidUsd: number
  changeUsd: number
  changeVes: number
  changeCop?: number
  changeBreakdown: ChangePart[]
  status: SyncStatus
  attempts: number
  lastError?: string
  syncedAt?: number
}

export interface SyncReport {
  skipped: boolean
  pushed: number
  duplicates: number
  conflicts: number
  at: number
}

export interface DuplicateMatch {
  sale: Sale
  payment: Payment
  reason: string
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  pago_movil: 'Pago móvil',
  divisas: 'Divisas',
}

export const CURRENCY_LABEL: Record<Currency, string> = {
  USD: 'Dólares',
  VES: 'Bolívares',
  COP: 'Pesos (COP)',
}
