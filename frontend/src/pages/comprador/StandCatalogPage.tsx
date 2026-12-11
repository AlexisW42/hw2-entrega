import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ChevronLeft, ChevronRight, Clock, Info, Minus, Package, Plus, Store, Truck } from 'lucide-react'
import { apiFetch, ApiError } from '@/lib/api'
import { mapApiProduct, mapApiStand, type ApiProduct, type ApiStand } from '@/lib/apiSync'
import { db } from '@/lib/db'
import { getTodayRate } from '@/lib/rates'
import { DEFAULT_RATE_VES_PER_USD } from '@/domain/seed'
import { formatUsd, formatVes } from '@/lib/format'
import { round2 } from '@/lib/currency'
import type { Product, ProductVariantItem } from '@/domain/types'
import { useConnectivity } from '@/store/connectivity'
import { useToast } from '@/store/toast'
import { DeliveryMapPicker } from '@/components/DeliveryMapPicker'
import { PublicHeader } from '@/components/layout/PublicHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Field, Input } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'

interface CatalogApiResponse {
  stand: ApiStand
  exchange_rate: {
    rate_bs: string | number
    rate_cop?: string | number | null
    effective_date: string
  } | null
  products: {
    data: ApiProduct[]
    current_page?: number
    last_page?: number
    per_page?: number
    total?: number
  }
}

export function StandCatalogPage() {
  const { qrCode } = useParams<{ qrCode: string }>()
  const [rate, setRate] = useState<number>(DEFAULT_RATE_VES_PER_USD)
  const [rateCop, setRateCop] = useState<number>(4200)
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas')
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(12)
  const [pagination, setPagination] = useState({ currentPage: 1, lastPage: 1, total: 0 })
  const [activeImageIdx, setActiveImageIdx] = useState<Record<string, number>>({})
  const [deliveryCart, setDeliveryCart] = useState<
    Array<{
      key: string
      productId: string
      variantId?: number
      name: string
      priceUsd: number
      stock: number
      quantity: number
    }>
  >([])
  const [deliveryOpen, setDeliveryOpen] = useState(false)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [addressText, setAddressText] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [notes, setNotes] = useState('')
  const [submittingDelivery, setSubmittingDelivery] = useState(false)

  const addToDelivery = (product: Product, variant?: ProductVariantItem) => {
    const avail = variant ? variant.stock : product.stock
    if (avail <= 0) return
    const key = variant?.id ? `${product.id}:${variant.id}` : product.id
    const unitPrice = variant?.priceUsd ?? product.priceUsd
    const name = variant ? `${product.name} (${variant.colorName})` : product.name

    setDeliveryCart((prev) => {
      const idx = prev.findIndex((i) => i.key === key)
      if (idx >= 0) {
        return prev.map((i, k) =>
          k === idx ? { ...i, quantity: Math.min(i.quantity + 1, avail) } : i,
        )
      }
      return [
        ...prev,
        { key, productId: product.id, variantId: variant?.id, name, priceUsd: unitPrice, stock: avail, quantity: 1 },
      ]
    })
  }

  const deliveryTotalUsd = round2(
    deliveryCart.reduce((sum, item) => sum + item.priceUsd * item.quantity, 0),
  )
  const deliveryUnits = deliveryCart.reduce((sum, item) => sum + item.quantity, 0)

  const submitDelivery = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!qrCode || deliveryCart.length === 0) return
    setSubmittingDelivery(true)
    try {
      const created = await apiFetch<{ id: number }>(`/api/stands/${encodeURIComponent(qrCode)}/deliveries`, {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          address_text: addressText.trim(),
          ...(latitude.trim() && longitude.trim()
            ? { latitude: Number(latitude), longitude: Number(longitude) }
            : {}),
          notes: notes.trim() || null,
          items: deliveryCart.map((i) => ({
            product_id: Number(i.productId),
            ...(i.variantId ? { product_variant_id: i.variantId } : {}),
            quantity: i.quantity,
          })),
        }),
      })
      setDeliveryCart([])
      setDeliveryOpen(false)
      setCustomerName('')
      setCustomerPhone('')
      setAddressText('')
      setLatitude('')
      setLongitude('')
      setNotes('')
      useToast.getState().push({
        tone: 'success',
        title: `Delivery #${created.id} solicitado`,
        description: 'Estado: Por enviar. El stand recibió tu pedido.',
      })
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'No se pudo enviar el pedido',
        description: err instanceof ApiError ? err.message : 'Verifica tu conexión e intenta nuevamente.',
      })
    } finally {
      setSubmittingDelivery(false)
    }
  }

  const stand = useLiveQuery(async () => {
    if (!qrCode) return null
    return (await db.stands.where('qrCode').equals(qrCode).first()) ?? null
  }, [qrCode])

  const products = useLiveQuery(async () => {
    if (!stand) return []
    const list = await db.products.where('standId').equals(stand.id).toArray()
    return list.filter((product) => product.active)
  }, [stand?.id])

  useEffect(() => {
    getTodayRate()
      .then((record) => {
        setRate(record.rateVesPerUsd)
        if (record.rateCopPerUsd) setRateCop(record.rateCopPerUsd)
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!qrCode || !useConnectivity.getState().isOnline) return
    apiFetch<CatalogApiResponse>(
      `/api/stands/${encodeURIComponent(qrCode)}/catalog?per_page=${perPage}&page=${page}`,
      { skipAuth: true },
    )
      .then(async (res) => {
        const mappedStand = mapApiStand(res.stand)
        const mappedProducts = res.products.data.map(mapApiProduct)
        if (res.exchange_rate) {
          setRate(Number(res.exchange_rate.rate_bs))
          if (res.exchange_rate.rate_cop) setRateCop(Number(res.exchange_rate.rate_cop))
        }
        setPagination({
          currentPage: res.products.current_page ?? page,
          lastPage: res.products.last_page ?? 1,
          total: res.products.total ?? mappedProducts.length,
        })
        await db.transaction('rw', db.stands, db.products, async () => {
          await db.stands.put(mappedStand)
          if (mappedProducts.length > 0) {
            await db.products.bulkPut(mappedProducts)
          }
        })
      })
      .catch(() => undefined)
  }, [qrCode, page, perPage])

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const p of products ?? []) {
      if (p.category) set.add(p.category)
    }
    return ['Todas', ...Array.from(set).sort()]
  }, [products])

  const visibleProducts = useMemo(() => {
    const base = products ?? []
    if (selectedCategory === 'Todas') return base
    return base.filter((p) => p.category === selectedCategory)
  }, [products, selectedCategory])

  if (stand === undefined) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner className="h-6 w-6 text-accent" />
      </div>
    )
  }

  if (stand === null) {
    return (
      <div className="min-h-dvh">
        <PublicHeader />
        <div className="mx-auto max-w-lg px-4 py-16">
          <EmptyState
            icon={<Info className="h-6 w-6" />}
            title="Stand no encontrado"
            description="El código QR puede haber cambiado. Vuelve al catálogo de la feria."
            action={
              <Link
                to="/feria"
                className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-paper"
              >
                <ArrowLeft className="h-4 w-4" /> Ver feria
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  const list = visibleProducts
  const availableCount = (products ?? []).filter((product) => product.stock > 0).length

  return (
    <div className="min-h-dvh">
      <PublicHeader subtitle="Catálogo del stand" />

      <main className="mx-auto max-w-5xl px-4 pb-16 pt-6 sm:px-6">
        <Link
          to="/feria"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted transition hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" /> Catálogo de la feria
        </Link>

        <section
          className="mt-4 overflow-hidden rounded-3xl border border-line"
          style={{ background: `linear-gradient(120deg, ${stand.accent}1f, #ffffff 65%)` }}
        >
          <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="flex items-center gap-4">
              <span
                className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-surface text-accent shadow-soft"
                aria-hidden="true"
              >
                <Store className="h-7 w-7" />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  {stand.category}
                </p>
                <h1 className="font-display text-3xl font-semibold leading-tight">{stand.name}</h1>
                <p className="mt-1 text-sm text-ink-muted">{stand.tagline}</p>
              </div>
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <Badge tone="success" dot>
                {availableCount} productos disponibles
              </Badge>
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                <Clock className="h-3.5 w-3.5" /> Tasa del día:{' '}
                <span className="money font-semibold text-ink">{formatVes(rate)}</span> ·{' '}
                <span className="money font-semibold text-ink">
                  COP {rateCop.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                </span>{' '}
                / $1
              </span>
            </div>
          </div>
        </section>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold">Productos</h2>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-ink-muted">
              Mostrar
              <select
                value={perPage}
                onChange={(e) => {
                  setPerPage(Number(e.target.value))
                  setPage(1)
                }}
                className="rounded-lg border border-line bg-surface px-2 py-1 text-xs font-medium text-ink"
              >
                <option value={6}>6</option>
                <option value={12}>12</option>
                <option value={24}>24</option>
              </select>
            </label>
            <span className="text-xs text-ink-muted">Atendido por {stand.ownerName}</span>
          </div>
        </div>

        {categories.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  selectedCategory === cat
                    ? 'border-ink bg-ink text-paper'
                    : 'border-line bg-surface text-ink-soft hover:border-accent/40'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {list.length === 0 ? (
          <EmptyState
            className="mt-4"
            icon={<Info className="h-6 w-6" />}
            title="Sin productos cargados"
            description="Este stand todavía no publicó su catálogo."
          />
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((product) => {
              const soldOut = product.stock <= 0
              const low = !soldOut && product.stock <= product.lowStockThreshold
              const priceVes = round2(product.priceUsd * rate)
              const priceCop = round2(product.priceUsd * rateCop)
              const gallery =
                product.images && product.images.length > 0
                  ? product.images.map((img) => img.url)
                  : product.imageUrl
                    ? [product.imageUrl]
                    : []
              const imgIdx = activeImageIdx[product.id] ?? 0
              const thumb = gallery[imgIdx] ?? gallery[0]
              return (
                <article
                  key={product.id}
                  className="card flex flex-col overflow-hidden p-4"
                  aria-disabled={soldOut}
                >
                  {thumb ? (
                    <div className="relative -mx-4 -mt-4 mb-3 h-40 overflow-hidden border-b border-line bg-paper">
                      <img
                        src={thumb}
                        alt={product.name}
                        className="h-full w-full cursor-pointer object-cover"
                        onClick={() => {
                          if (gallery.length > 1) {
                            setActiveImageIdx((prev) => ({
                              ...prev,
                              [product.id]: (imgIdx + 1) % gallery.length,
                            }))
                          }
                        }}
                      />
                      <div className="absolute right-2.5 top-2.5">
                        {soldOut ? (
                          <Badge tone="danger">Agotado</Badge>
                        ) : low ? (
                          <Badge tone="warning">Últimas {product.stock}</Badge>
                        ) : (
                          <Badge tone="success" dot>
                            Disponible
                          </Badge>
                        )}
                      </div>
                      {gallery.length > 1 && (
                        <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-ink/60 px-2 py-1">
                          {gallery.map((_, dotIdx) => (
                            <button
                              key={dotIdx}
                              type="button"
                              onClick={() =>
                                setActiveImageIdx((prev) => ({ ...prev, [product.id]: dotIdx }))
                              }
                              className={`h-1.5 w-1.5 rounded-full ${
                                dotIdx === imgIdx ? 'bg-white' : 'bg-white/40'
                              }`}
                              aria-label={`Foto ${dotIdx + 1}`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <span className="grid h-11 w-11 place-items-center rounded-xl bg-paper text-ink-muted">
                        <Package className="h-5 w-5" />
                      </span>
                      {soldOut ? (
                        <Badge tone="danger">Agotado</Badge>
                      ) : low ? (
                        <Badge tone="warning">Últimas {product.stock}</Badge>
                      ) : (
                        <Badge tone="success" dot>
                          Disponible
                        </Badge>
                      )}
                    </div>
                  )}

                  {product.category && (
                    <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                      {product.category}
                    </p>
                  )}
                  <h3 className="mt-1 font-display text-base font-semibold leading-tight">
                    {product.name}
                  </h3>
                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                    {product.description}
                  </p>

                  {product.variants && product.variants.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {product.variants.map((v) => (
                        <span
                          key={v.id ?? v.colorName}
                          className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] text-ink-soft"
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-line"
                            style={{ backgroundColor: v.colorHex || '#111827' }}
                          />
                          {v.colorName}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-auto flex items-end justify-between gap-2 pt-3">
                    <div>
                      <p className="money font-display text-lg font-semibold">{formatUsd(product.priceUsd)}</p>
                      <p className="money text-xs text-ink-muted">
                        {formatVes(priceVes)} · COP {priceCop.toLocaleString('es-CO')}
                      </p>
                    </div>
                    {!soldOut && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        icon={<Truck className="h-3.5 w-3.5" />}
                        onClick={() => {
                          const variants = product.variants?.filter((v) => v.isActive !== false && v.stock > 0) ?? []
                          if (variants.length > 0) {
                            addToDelivery(product, variants[0])
                          } else {
                            addToDelivery(product)
                          }
                        }}
                      >
                        Pedir
                      </Button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {pagination.lastPage > 1 && (
          <div className="mt-5 flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-2.5 text-xs">
            <span className="text-ink-muted">
              Página {pagination.currentPage} de {pagination.lastPage} ({pagination.total} productos)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 font-medium text-ink disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Anterior
              </button>
              <button
                type="button"
                disabled={pagination.currentPage >= pagination.lastPage}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 font-medium text-ink disabled:opacity-40"
              >
                Siguiente <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <p className="mt-8 flex items-start gap-2 rounded-xl border border-line bg-surface/70 p-3.5 text-xs leading-relaxed text-ink-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-electric" />
          Precios de referencia mostrados según la tasa del día. La disponibilidad puede cambiar
          durante la jornada; confirma en el stand antes de pagar.
        </p>
      </main>

      {deliveryUnits > 0 && (
        <div className="fixed bottom-4 right-4 z-40">
          <Button
            variant="dark"
            size="lg"
            icon={<Truck className="h-4 w-4" />}
            onClick={() => setDeliveryOpen(true)}
          >
            Pedir Delivery ({deliveryUnits}) · {formatUsd(deliveryTotalUsd)}
          </Button>
        </div>
      )}

      <Modal
        open={deliveryOpen}
        onClose={() => setDeliveryOpen(false)}
        size="xl"
        title="Solicitar Delivery"
        description={`Pedido para ${stand.name}`}
      >
        <form onSubmit={submitDelivery} className="grid gap-4 lg:grid-cols-[1fr_1.35fr]">
          <div className="space-y-3">
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {deliveryCart.map((item) => (
                <li key={item.key} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setDeliveryCart((prev) =>
                          prev
                            .map((i) => (i.key === item.key ? { ...i, quantity: i.quantity - 1 } : i))
                            .filter((i) => i.quantity > 0),
                        )
                      }
                      className="grid h-6 w-6 place-items-center rounded border border-line"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="money w-5 text-center font-semibold">{item.quantity}</span>
                    <button
                      type="button"
                      disabled={item.quantity >= item.stock}
                      onClick={() =>
                        setDeliveryCart((prev) =>
                          prev.map((i) =>
                            i.key === item.key ? { ...i, quantity: Math.min(i.quantity + 1, i.stock) } : i,
                          ),
                        )
                      }
                      className="grid h-6 w-6 place-items-center rounded border border-line disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <span className="money w-16 text-right font-semibold">
                    {formatUsd(item.priceUsd * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between rounded-xl bg-paper/60 px-3 py-2 text-xs">
              <span className="font-semibold">Total estimado</span>
              <span className="money font-semibold">
                {formatUsd(deliveryTotalUsd)} · {formatVes(round2(deliveryTotalUsd * rate))} · COP{' '}
                {round2(deliveryTotalUsd * rateCop).toLocaleString('es-CO')}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Tu nombre" htmlFor="pub-del-name">
                <Input
                  id="pub-del-name"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ej. Carlos Ruiz"
                />
              </Field>
              <Field label="Teléfono / WhatsApp" htmlFor="pub-del-phone">
                <Input
                  id="pub-del-phone"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0414..."
                />
              </Field>
            </div>

            <Field label="Dirección / Punto de referencia" htmlFor="pub-del-address">
              <Input
                id="pub-del-address"
                required
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                placeholder="Ej. Av. Carabobo, Residencias El Parque, Apto 4B"
              />
            </Field>

            <Field label="Notas (opcional)" htmlFor="pub-del-notes">
              <Input
                id="pub-del-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Llamar al llegar"
              />
            </Field>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDeliveryOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="dark" loading={submittingDelivery}>
                Confirmar Delivery
              </Button>
            </div>
          </div>

          <DeliveryMapPicker
            hideAddressField
            mapHeightClass="h-72 lg:h-[380px]"
            addressText={addressText}
            onAddressChange={setAddressText}
            latitude={latitude}
            onLatitudeChange={setLatitude}
            longitude={longitude}
            onLongitudeChange={setLongitude}
          />
        </form>
      </Modal>
    </div>
  )
}
