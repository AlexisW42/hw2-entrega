import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  DollarSign,
  Minus,
  Plus,
  Receipt as ReceiptIcon,
  Search,
  ShieldAlert,
  ShoppingCart,
  Smartphone,
  Trash2,
} from 'lucide-react'
import { db } from '@/lib/db'
import { getTodayRate } from '@/lib/rates'
import { DEFAULT_RATE_VES_PER_USD } from '@/domain/seed'
import {
  buildChangeBreakdown,
  describeBreakdown,
  round2,
  summarizeChange,
  toUsd,
  type ChangeMode,
} from '@/lib/currency'
import { formatUsd, formatVes, formatTime } from '@/lib/format'
import { findDuplicateMobilePayments } from '@/lib/duplicates'
import { newId } from '@/lib/id'
import { syncNow } from '@/lib/sync'
import { useAuth } from '@/store/auth'
import { useCart, cartTotalUsd, cartUnits } from '@/store/cart'
import { useConnectivity } from '@/store/connectivity'
import { useToast } from '@/store/toast'
import type {
  Currency,
  DuplicateMatch,
  Payment,
  PaymentMethod,
  Product,
  Sale,
  SaleLine,
} from '@/domain/types'
import { PAYMENT_METHOD_LABEL } from '@/domain/types'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { Field, Input, Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { Segmented } from '@/components/ui/Segmented'
import { StandQrButton } from '@/components/StandQrButton'
import { cn } from '@/lib/cn'

const BANKS = ['Banesco', 'Banco de Venezuela', 'Mercantil', 'BNC', 'Bancamiga', 'Otro']

function parseAmount(value: string): number {
  const normalized = value.replace(/\s/g, '').replace(',', '.')
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : 0
}

function mergePayments(list: Payment[]): Payment[] {
  const merged: Payment[] = []
  for (const payment of list) {
    if (payment.method !== 'pago_movil') {
      const idx = merged.findIndex(
        (p) => p.method === payment.method && p.currency === payment.currency,
      )
      if (idx >= 0) {
        merged[idx] = {
          ...merged[idx],
          amount: round2(merged[idx].amount + payment.amount),
        }
        continue
      }
    }
    merged.push(payment)
  }
  return merged
}

export function PosPage() {
  const user = useAuth((state) => state.user)
  const standId = user?.standId ?? ''

  const stand = useLiveQuery(() => (standId ? db.stands.get(standId) : undefined), [standId])
  const products =
    useLiveQuery(
      () => (standId ? db.products.where('standId').equals(standId).toArray() : []),
      [standId],
    ) ?? []

  const items = useCart((state) => state.items)
  const addToCart = useCart((state) => state.add)
  const setQuantity = useCart((state) => state.setQuantity)
  const removeItem = useCart((state) => state.remove)
  const clearCart = useCart((state) => state.clear)
  const isOnline = useConnectivity((state) => state.isOnline)

  const [rate, setRate] = useState(DEFAULT_RATE_VES_PER_USD)
  const [rateCop, setRateCop] = useState(4200)
  const [query, setQuery] = useState('')
  const [method, setMethod] = useState<PaymentMethod | 'mixto'>('efectivo')
  const [currency, setCurrency] = useState<Currency>('USD')
  const [amount, setAmount] = useState('')
  const [mixUsd, setMixUsd] = useState('')
  const [mixVes, setMixVes] = useState('')
  const [mixCop, setMixCop] = useState('')
  const [mixPm, setMixPm] = useState('')
  const [reference, setReference] = useState('')
  const [bank, setBank] = useState(BANKS[0])
  const [phone, setPhone] = useState('')
  const [payments, setPayments] = useState<Payment[]>([])
  const [changeMode, setChangeMode] = useState<ChangeMode>('ves')
  const [inlineDup, setInlineDup] = useState<DuplicateMatch[]>([])
  const [dupMatches, setDupMatches] = useState<DuplicateMatch[]>([])
  const [pendingPayments, setPendingPayments] = useState<Payment[]>([])
  const [dupOpen, setDupOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [receipt, setReceipt] = useState<Sale | null>(null)

  useEffect(() => {
    getTodayRate()
      .then((record) => {
        setRate(record.rateVesPerUsd)
        if (record.rateCopPerUsd) setRateCop(record.rateCopPerUsd)
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    const parsed = parseAmount(amount)
    if (method !== 'pago_movil' || parsed <= 0 || !standId) {
      setInlineDup([])
      return
    }
    let active = true
    const timer = setTimeout(() => {
      const candidate: Payment = {
        method: 'pago_movil',
        currency: 'VES',
        amount: parsed,
        reference: reference.trim(),
        bank,
        phone: phone.trim(),
      }
      findDuplicateMobilePayments(standId, candidate).then((matches) => {
        if (active) setInlineDup(matches)
      })
    }, 450)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [method, amount, reference, bank, phone, standId])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return products
      .filter((product) => product.active)
      .filter(
        (product) =>
          !term ||
          product.name.toLowerCase().includes(term) ||
          product.description.toLowerCase().includes(term),
      )
      .sort((a, b) => {
        const availability = Number(b.stock > 0) - Number(a.stock > 0)
        return availability !== 0 ? availability : a.name.localeCompare(b.name)
      })
  }, [products, query])

  if (!user || !user.standId) return null

  const totalUsd = cartTotalUsd(items)
  const totalVes = round2(totalUsd * rate)
  const units = cartUnits(items)

  const paymentCurrency: Currency = method === 'pago_movil' ? 'VES' : currency
  const typedAmount = parseAmount(amount)
  const mixedPayments: Payment[] =
    method === 'mixto'
      ? [
          ...(parseAmount(mixUsd) > 0
            ? [{ method: 'efectivo' as const, currency: 'USD' as const, amount: parseAmount(mixUsd) }]
            : []),
          ...(parseAmount(mixVes) > 0
            ? [{ method: 'efectivo' as const, currency: 'VES' as const, amount: parseAmount(mixVes) }]
            : []),
          ...(parseAmount(mixCop) > 0
            ? [{ method: 'efectivo' as const, currency: 'COP' as const, amount: parseAmount(mixCop) }]
            : []),
          ...(parseAmount(mixPm) > 0
            ? [
                {
                  method: 'pago_movil' as const,
                  currency: 'VES' as const,
                  amount: parseAmount(mixPm),
                  reference: reference.trim() || undefined,
                  bank,
                  phone: phone.trim() || undefined,
                },
              ]
            : []),
        ]
      : []

  const currentPayment: Payment | null =
    method !== 'mixto' && typedAmount > 0
      ? {
          method,
          currency: paymentCurrency,
          amount: typedAmount,
          reference: method === 'pago_movil' ? reference.trim() || undefined : undefined,
          bank: method === 'pago_movil' ? bank : undefined,
          phone: method === 'pago_movil' ? phone.trim() || undefined : undefined,
        }
      : null
  const allPayments =
    method === 'mixto'
      ? [...payments, ...mixedPayments]
      : currentPayment
        ? [...payments, currentPayment]
        : payments
  const paidUsd = round2(
    allPayments.reduce((sum, payment) => sum + toUsd(payment.amount, payment.currency, rate, rateCop), 0),
  )
  const change = summarizeChange(totalUsd, paidUsd, rate)
  const breakdown = buildChangeBreakdown(change.changeUsd, rate, changeMode, rateCop)

  const quantityInCart = (productId: string) =>
    items
      .filter((item) => item.productId === productId)
      .reduce((sum, item) => sum + item.quantity, 0)

  const changeMethod = (next: PaymentMethod | 'mixto') => {
    setMethod(next)
    if (next === 'pago_movil') setCurrency('VES')
  }

  const alreadyPaidUsd = round2(
    payments.reduce((sum, payment) => sum + toUsd(payment.amount, payment.currency, rate, rateCop), 0),
  )
  const remainingUsd = Math.max(0, round2(totalUsd - alreadyPaidUsd))

  const fillExact = () => {
    const targetUsd = remainingUsd > 0 ? remainingUsd : totalUsd
    const value =
      paymentCurrency === 'USD'
        ? targetUsd
        : paymentCurrency === 'COP'
          ? round2(targetUsd * rateCop)
          : round2(targetUsd * rate)
    setAmount(value > 0 ? value.toFixed(2) : '')
  }

  const addPayment = () => {
    if (!currentPayment) return
    setPayments((prev) => mergePayments([...prev, currentPayment]))
    setAmount('')
    setReference('')
    setPhone('')
  }

  const removePayment = (index: number) => {
    setPayments((prev) => prev.filter((_, i) => i !== index))
  }

  const resetOrder = () => {
    clearCart()
    setPayments([])
    setAmount('')
    setMixUsd('')
    setMixVes('')
    setMixCop('')
    setMixPm('')
    setReference('')
    setPhone('')
    setInlineDup([])
    setDupMatches([])
    setPendingPayments([])
    setDupOpen(false)
  }

  const finalize = async (effective: Payment[]) => {
    if (!user) return
    setSubmitting(true)
    try {
      const fresh = await db.products.bulkGet(items.map((item) => item.productId))
      const stockMap = new Map(
        fresh.filter((product): product is Product => Boolean(product)).map((product) => [
          product.id,
          product,
        ]),
      )

      for (const item of items) {
        const product = stockMap.get(item.productId)
        if (!product || product.stock < item.quantity) {
          useToast.getState().push({
            tone: 'error',
            title: 'Stock insuficiente',
            description: `${item.name}: disponible ${product?.stock ?? 0}.`,
          })
          return
        }
      }

      const lines: SaleLine[] = items.map((item) => ({
        productId: item.productId,
        productVariantId: item.productVariantId,
        colorName: item.colorName,
        name: item.name,
        quantity: item.quantity,
        unitPriceUsd: item.priceUsd,
        subtotalUsd: round2(item.priceUsd * item.quantity),
      }))

      const paid = round2(
        effective.reduce((sum, payment) => sum + toUsd(payment.amount, payment.currency, rate, rateCop), 0),
      )
      const summary = summarizeChange(totalUsd, paid, rate)

      const sale: Sale = {
        id: newId('sale'),
        standId: user.standId!,
        cashierId: user.id,
        cashierName: user.name,
        createdAt: Date.now(),
        rateVesPerUsd: rate,
        rateCopPerUsd: rateCop,
        lines,
        totalUsd,
        totalVes: round2(totalUsd * rate),
        totalCop: round2(totalUsd * rateCop),
        payments: effective,
        paidUsd: paid,
        changeUsd: summary.changeUsd,
        changeVes: summary.changeVes,
        changeCop: round2(summary.changeUsd * rateCop),
        changeBreakdown: buildChangeBreakdown(summary.changeUsd, rate, changeMode, rateCop),
        status: 'pending',
        attempts: 0,
      }

      await db.transaction('rw', db.sales, db.products, async () => {
        for (const item of items) {
          const product = await db.products.get(item.productId)
          if (!product || product.stock < item.quantity) {
            throw new Error(`STOCK:${item.name}`)
          }
          await db.products.update(item.productId, { stock: product.stock - item.quantity })
        }
        await db.sales.add(sale)
      })

      resetOrder()
      setReceipt(sale)
      await useConnectivity.getState().refreshCounts()
      if (useConnectivity.getState().isOnline) void syncNow()

      useToast.getState().push({
        tone: 'success',
        title: 'Venta confirmada',
        description: `${formatUsd(sale.totalUsd)} · ${formatVes(sale.totalVes)}`,
      })
    } catch (error) {
      const message =
        error instanceof Error && error.message.startsWith('STOCK:')
          ? `Se agotó ${error.message.slice(6)} mientras cobrabas.`
          : 'No se pudo registrar la venta. Intenta de nuevo.'
      useToast.getState().push({
        tone: 'error',
        title: 'No se pudo vender',
        description: message,
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirm = async () => {
    if (items.length === 0) {
      useToast.getState().push({ tone: 'warning', title: 'Ticket vacío', description: 'Agrega productos para vender.' })
      return
    }
    const effective = mergePayments(allPayments.filter((payment) => payment.amount > 0))
    if (effective.length === 0) {
      useToast.getState().push({ tone: 'warning', title: 'Registra el pago', description: 'Ingresa el monto recibido.' })
      return
    }
    if (!change.sufficient) {
      useToast.getState().push({ tone: 'error', title: 'Pago insuficiente', description: 'El monto no cubre el total del ticket.' })
      return
    }

    const matches: DuplicateMatch[] = []
    for (const payment of effective) {
      if (payment.method === 'pago_movil') {
        matches.push(...(await findDuplicateMobilePayments(user.standId!, payment)))
      }
    }

    if (matches.length > 0) {
      setDupMatches(matches)
      setPendingPayments(effective)
      setDupOpen(true)
      return
    }

    await finalize(effective)
  }

  const confirmLabel =
    units > 0
      ? `Confirmar venta · ${formatUsd(totalUsd)}`
      : 'Confirmar venta'

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={stand?.name ?? 'Mi stand'}
        title="Nueva venta"
        description={`Tasa del día: ${formatVes(rate)} por $1 · ${stand?.category ?? ''}`}
        actions={
          <>
            <Badge tone={isOnline ? 'success' : 'warning'} dot>
              {isOnline ? 'Caja online' : 'Caja offline'}
            </Badge>
            {stand && <StandQrButton stand={stand} />}
          </>
        }
      />

      <div className="mt-5 grid gap-4 xl:grid-cols-[1fr_430px]">
        <section>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar producto…"
              className="pl-10"
              aria-label="Buscar producto"
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              className="mt-4"
              icon={<Search className="h-5 w-5" />}
              title="Sin resultados"
              description="Prueba con otro nombre o revisa tu inventario."
            />
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filtered.map((product) => {
                const soldOut = product.stock <= 0
                const low = !soldOut && product.stock <= product.lowStockThreshold
                const inCart = quantityInCart(product.id)
                const activeVariants = product.variants?.filter((v) => v.isActive !== false) ?? []
                const thumb = product.imageUrl ?? product.images?.[0]?.url
                return (
                  <div
                    key={product.id}
                    role="button"
                    tabIndex={soldOut ? -1 : 0}
                    onClick={() => {
                      if (soldOut) return
                      if (activeVariants.length > 0) {
                        const firstAvailable = activeVariants.find((v) => v.stock > 0)
                        if (firstAvailable) addToCart(product, firstAvailable)
                      } else {
                        addToCart(product)
                      }
                    }}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && !soldOut) {
                        e.preventDefault()
                        if (activeVariants.length > 0) {
                          const firstAvailable = activeVariants.find((v) => v.stock > 0)
                          if (firstAvailable) addToCart(product, firstAvailable)
                        } else {
                          addToCart(product)
                        }
                      }
                    }}
                    className={cn(
                      'card group relative flex flex-col items-start gap-1 p-3.5 text-left transition',
                      soldOut
                        ? 'cursor-not-allowed opacity-55'
                        : 'cursor-pointer hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift active:translate-y-0',
                    )}
                  >
                    <div className="flex w-full items-start justify-between">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={product.name}
                          className="h-11 w-11 rounded-xl border border-line object-cover"
                        />
                      ) : (
                        <span className="grid h-11 w-11 place-items-center rounded-xl bg-paper text-xl">
                          {product.emoji}
                        </span>
                      )}
                      {inCart > 0 && (
                        <span className="grid h-6 min-w-6 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-white">
                          {inCart}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 w-full">
                      <p className="line-clamp-2 text-sm font-semibold leading-tight">
                        {product.name}
                      </p>
                      <p className="money mt-1 text-base font-semibold">{formatUsd(product.priceUsd)}</p>
                      <p className="money text-[11px] text-ink-muted">
                        {formatVes(round2(product.priceUsd * rate))} · COP{' '}
                        {round2(product.priceUsd * rateCop).toLocaleString('es-CO')}
                      </p>
                    </div>

                    {activeVariants.length > 0 && (
                      <div
                        className="mt-1.5 flex w-full flex-wrap gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {activeVariants.map((variant) => (
                          <button
                            key={variant.id ?? variant.colorName}
                            type="button"
                            disabled={variant.stock <= 0}
                            onClick={() => addToCart(product, variant)}
                            className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] font-medium text-ink transition hover:border-accent disabled:opacity-40"
                            title={`${variant.colorName}: ${variant.stock} disponibles`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-line"
                              style={{ backgroundColor: variant.colorHex || '#111827' }}
                            />
                            {variant.colorName} ({variant.stock})
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-2 flex w-full items-center justify-between">
                      {soldOut ? (
                        <Badge tone="danger">Agotado</Badge>
                      ) : low ? (
                        <Badge tone="warning">Quedan {product.stock}</Badge>
                      ) : (
                        <Badge tone="neutral">{product.stock} en stock</Badge>
                      )}
                      {!soldOut && (
                        <span className="grid h-7 w-7 place-items-center rounded-lg bg-ink text-paper transition group-hover:bg-accent">
                          <Plus className="h-4 w-4" />
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <aside className="self-start xl:sticky xl:top-20">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink text-paper">
                  <ShoppingCart className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold leading-tight">Ticket actual</p>
                  <p className="text-[11px] text-ink-muted">
                    {units} artículo{units === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={resetOrder}
                  className="text-xs font-semibold text-ink-muted transition hover:text-danger"
                >
                  Vaciar
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <div className="px-4 py-8">
                <EmptyState
                  className="border-0 bg-transparent py-6"
                  icon={<ShoppingCart className="h-5 w-5" />}
                  title="Carrito vacío"
                  description="Toca un producto para agregarlo al ticket."
                />
              </div>
            ) : (
              <ul className="max-h-64 divide-y divide-line overflow-y-auto">
                {items.map((item) => (
                  <li key={item.key} className="flex items-center gap-2 px-4 py-2.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-paper text-lg">
                      {item.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium leading-tight">{item.name}</p>
                      <p className="money text-[11px] text-ink-muted">
                        {formatUsd(item.priceUsd)} c/u
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setQuantity(item.key, item.quantity - 1)}
                        className="grid h-7 w-7 place-items-center rounded-md border border-line text-ink-soft transition hover:bg-paper"
                        aria-label={`Quitar uno de ${item.name}`}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="money w-6 text-center text-sm font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity(item.key, item.quantity + 1)}
                        disabled={item.quantity >= item.stock}
                        className="grid h-7 w-7 place-items-center rounded-md border border-line text-ink-soft transition hover:bg-paper disabled:opacity-40"
                        aria-label={`Agregar uno de ${item.name}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.key)}
                      className="grid h-7 w-7 place-items-center rounded-md text-ink-muted transition hover:bg-danger-soft hover:text-danger"
                      aria-label={`Eliminar ${item.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-line px-4 py-3">
              <div className="flex items-end justify-between">
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Total
                </span>
                <div className="text-right">
                  <p className="money font-display text-2xl font-semibold leading-none">
                    {formatUsd(totalUsd)}
                  </p>
                  <p className="money mt-0.5 text-xs text-ink-muted">{formatVes(totalVes)}</p>
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-line bg-paper/50 px-4 py-3.5">
              <div>
                <p className="label">Método de pago</p>
                <Segmented<PaymentMethod | 'mixto'>
                  ariaLabel="Método de pago"
                  value={method}
                  onChange={changeMethod}
                  className="w-full"
                  options={[
                    { value: 'efectivo', label: 'Efectivo', icon: <Banknote className="h-4 w-4" /> },
                    {
                      value: 'pago_movil',
                      label: 'Pago móvil',
                      icon: <Smartphone className="h-4 w-4" />,
                    },
                    { value: 'mixto', label: 'Mixto', icon: <DollarSign className="h-4 w-4" /> },
                  ]}
                />
              </div>

              {method === 'efectivo' ? (
                <Segmented<Currency>
                  ariaLabel="Moneda del pago"
                  value={currency}
                  onChange={setCurrency}
                  className="w-full"
                  options={[
                    { value: 'USD', label: 'Dólares ($)' },
                    { value: 'VES', label: 'Bolívares (Bs)' },
                    { value: 'COP', label: 'Pesos (COP)' },
                  ]}
                />
              ) : method === 'pago_movil' ? (
                <p className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink-muted">
                  El pago móvil se registra en bolívares (Bs).
                </p>
              ) : null}

              {method === 'mixto' ? (
                <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3">
                  <p className="text-[11px] font-medium text-ink-muted">
                    Ingresa lo que entrega el cliente en cada moneda:
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <Field label="Dólares ($)" htmlFor="mix-usd">
                      <Input
                        id="mix-usd"
                        inputMode="decimal"
                        value={mixUsd}
                        onChange={(e) => setMixUsd(e.target.value)}
                        placeholder="0,00"
                      />
                    </Field>
                    <Field label="Bolívares (Bs)" htmlFor="mix-ves">
                      <Input
                        id="mix-ves"
                        inputMode="decimal"
                        value={mixVes}
                        onChange={(e) => setMixVes(e.target.value)}
                        placeholder="0,00"
                      />
                    </Field>
                    <Field label="Pesos (COP)" htmlFor="mix-cop">
                      <Input
                        id="mix-cop"
                        inputMode="decimal"
                        value={mixCop}
                        onChange={(e) => setMixCop(e.target.value)}
                        placeholder="0"
                      />
                    </Field>
                  </div>
                  <div className="grid grid-cols-2 gap-2 border-t border-line pt-2">
                    <Field label="Pago móvil (Bs, opc.)" htmlFor="mix-pm">
                      <Input
                        id="mix-pm"
                        inputMode="decimal"
                        value={mixPm}
                        onChange={(e) => setMixPm(e.target.value)}
                        placeholder="0,00"
                      />
                    </Field>
                    <Field label="Referencia móvil" htmlFor="mix-pm-ref">
                      <Input
                        id="mix-pm-ref"
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                        placeholder="Ej. 001234"
                      />
                    </Field>
                  </div>
                </div>
              ) : (
                <div>
                <div className="flex items-end gap-2">
                  <Field label="Monto recibido" className="flex-1" htmlFor="payment-amount">
                    <div className="relative">
                      <Input
                        id="payment-amount"
                        inputMode="decimal"
                        value={amount}
                        onChange={(event) => setAmount(event.target.value)}
                        placeholder="0,00"
                        className="pr-14"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-muted">
                        {paymentCurrency === 'USD' ? '$' : paymentCurrency === 'COP' ? 'COP' : 'Bs'}
                      </span>
                    </div>
                  </Field>
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    className="mb-0.5 shrink-0"
                    onClick={fillExact}
                  >
                    {payments.length > 0 && remainingUsd > 0 ? 'Restante' : 'Exacto'}
                  </Button>
                </div>
                {payments.length > 0 && remainingUsd > 0 && (
                  <p className="mt-1.5 text-[11px] text-ink-muted">
                    Falta por pagar:{' '}
                    <span className="money font-semibold text-ink">
                      {formatUsd(remainingUsd)} · {formatVes(round2(remainingUsd * rate))} · COP{' '}
                      {round2(remainingUsd * rateCop).toLocaleString('es-CO')}
                    </span>
                  </p>
                )}

                {method === 'pago_movil' && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Field label="Referencia" htmlFor="payment-ref">
                      <Input
                        id="payment-ref"
                        value={reference}
                        onChange={(event) => setReference(event.target.value)}
                        placeholder="Ej. 001234"
                      />
                    </Field>
                    <Field label="Teléfono" htmlFor="payment-phone">
                      <Input
                        id="payment-phone"
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        placeholder="0414…"
                        inputMode="tel"
                      />
                    </Field>
                    <Field label="Banco" className="col-span-2" htmlFor="payment-bank">
                      <Select
                        id="payment-bank"
                        value={bank}
                        onChange={(event) => setBank(event.target.value)}
                      >
                        {BANKS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                )}

                {inlineDup.length > 0 && (
                  <div className="mt-2 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Posible pago repetido: {inlineDup[0].reason.toLowerCase()} ({inlineDup[0].sale.cashierName},{' '}
                      {formatTime(inlineDup[0].sale.createdAt)}). Revisa antes de confirmar.
                    </span>
                  </div>
                )}

                {currentPayment && (
                  <Button
                    type="button"
                    variant="soft"
                    size="sm"
                    fullWidth
                    className="mt-2"
                    onClick={addPayment}
                    icon={<Plus className="h-4 w-4" />}
                  >
                    Agregar pago ({formatUsd(toUsd(currentPayment.amount, currentPayment.currency, rate, rateCop))})
                  </Button>
                )}
              </div>
              )}

              {payments.length > 0 && (
                <div>
                  <p className="label">Pagos agregados</p>
                  <ul className="space-y-1.5">
                    {payments.map((payment, index) => (
                      <li
                        key={`${payment.method}-${index}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs"
                      >
                        <span className="min-w-0">
                          <span className="font-semibold">
                            {PAYMENT_METHOD_LABEL[payment.method]}
                          </span>
                          <span className="money ml-1.5 text-ink">
                            {payment.currency === 'USD'
                              ? formatUsd(payment.amount)
                              : payment.currency === 'COP'
                                ? `COP ${payment.amount.toLocaleString('es-CO')}`
                                : formatVes(payment.amount)}
                          </span>
                          {payment.currency !== 'USD' && (
                            <span className="money ml-1 text-ink-muted">
                              ({formatUsd(toUsd(payment.amount, payment.currency, rate, rateCop))})
                            </span>
                          )}
                          {payment.reference && (
                            <span className="ml-1 text-ink-muted">· ref {payment.reference}</span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => removePayment(index)}
                          className="grid h-6 w-6 place-items-center rounded-md text-ink-muted transition hover:bg-danger-soft hover:text-danger"
                          aria-label="Quitar pago"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-1.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Pagado</span>
                  <span className="money font-semibold">{formatUsd(paidUsd)}</span>
                </div>
                {change.sufficient ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-ink-muted">Vuelto</span>
                      <span className="money font-semibold text-success">
                        {formatUsd(change.changeUsd)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-ink-muted">
                      <span>Equivalente</span>
                      <span className="money">
                        {formatVes(change.changeVes)} · COP {round2(change.changeUsd * rateCop).toLocaleString('es-CO')}
                      </span>
                    </div>
                    {change.changeUsd > 0 && (
                      <>
                        <Segmented<ChangeMode>
                          ariaLabel="Forma del vuelto"
                          value={changeMode}
                          onChange={setChangeMode}
                          className="mt-1 w-full"
                          options={[
                            { value: 'ves', label: 'En Bs' },
                            { value: 'usd', label: 'En $' },
                            { value: 'cop', label: 'En COP' },
                            { value: 'mixed', label: 'Mixto' },
                          ]}
                        />
                        <p className="text-xs text-ink-muted">
                          Entregar: <span className="font-semibold text-ink">{describeBreakdown(breakdown)}</span>
                        </p>
                      </>
                    )}
                  </>
                ) : (
                  <div className="flex items-center justify-between">
                    <span className="text-ink-muted">Falta</span>
                    <span className="money font-semibold text-danger">
                      {formatUsd(Math.abs(change.changeUsd))}
                    </span>
                  </div>
                )}
              </div>

              <Button
                fullWidth
                size="lg"
                variant="primary"
                loading={submitting}
                onClick={() => void handleConfirm()}
                icon={<CheckCircle2 className="h-5 w-5" />}
              >
                {confirmLabel}
              </Button>
              <p className="text-center text-[11px] leading-relaxed text-ink-muted">
                Se guarda en este dispositivo. Sin internet, se sincroniza al reconectar.
              </p>
            </div>
          </div>
        </aside>
      </div>

      <Modal
        open={dupOpen}
        onClose={() => setDupOpen(false)}
        title="Posible pago repetido"
        description="Detectamos pagos móviles anteriores con la misma referencia o monto."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDupOpen(false)}>
              Revisar de nuevo
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setDupOpen(false)
                void finalize(pendingPayments)
              }}
            >
              Continuar de todos modos
            </Button>
          </>
        }
      >
        <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            Esta alerta no bloquea la venta. Verifica el comprobante físico antes de dar el cobro
            por válido para evitar comprobantes reutilizados.
          </p>
        </div>
        <ul className="mt-3 space-y-2">
          {dupMatches.map((match, index) => (
            <li
              key={`${match.sale.id}-${index}`}
              className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{match.reason}</span>
                <Badge tone="warning">{formatTime(match.sale.createdAt)}</Badge>
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                {match.payment.reference ? `Ref. ${match.payment.reference} · ` : ''}
                {formatVes(match.payment.amount)} · {match.sale.lines
                  .map((line) => line.name)
                  .slice(0, 2)
                  .join(', ')}
              </p>
            </li>
          ))}
        </ul>
      </Modal>

      <Modal
        open={Boolean(receipt)}
        onClose={() => setReceipt(null)}
        title="Venta registrada"
        description="El ticket quedó guardado localmente."
        footer={
          <Button icon={<ArrowRight className="h-4 w-4" />} onClick={() => setReceipt(null)}>
            Nueva venta
          </Button>
        }
      >
        {receipt && (
          <div>
            <div className="flex items-center gap-2 rounded-xl bg-success-soft px-3.5 py-3 text-sm text-success">
              <CheckCircle2 className="h-5 w-5" />
              <span className="font-semibold">
                {receipt.status === 'synced' ? 'Sincronizada' : 'En cola de sincronización'}
              </span>
              <span className="ml-auto money text-xs">{formatTime(receipt.createdAt)}</span>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <ReceiptIcon className="h-3.5 w-3.5" /> Ticket {receipt.id.slice(-8)}
              </span>
              <span>Vendedor: {receipt.cashierName}</span>
            </div>

            <ul className="mt-2 divide-y divide-line">
              {receipt.lines.map((line) => (
                <li key={line.productId} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0 truncate">
                    <span className="font-semibold">{line.quantity}×</span> {line.name}
                  </span>
                  <span className="money">{formatUsd(line.subtotalUsd)}</span>
                </li>
              ))}
            </ul>

            <div className="mt-2 space-y-1 border-t border-line pt-2 text-sm">
              <div className="flex items-center justify-between font-semibold">
                <span>Total</span>
                <span className="money">{formatUsd(receipt.totalUsd)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>En bolívares</span>
                <span className="money">{formatVes(receipt.totalVes)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Tasa aplicada</span>
                <span className="money">{formatVes(receipt.rateVesPerUsd)} / $</span>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-line bg-paper/60 px-3.5 py-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Pagado</span>
                <span className="money font-semibold">{formatUsd(receipt.paidUsd)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-ink-muted">Vuelto</span>
                <span className="money font-semibold text-success">
                  {describeBreakdown(receipt.changeBreakdown) || 'Sin vuelto'}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
