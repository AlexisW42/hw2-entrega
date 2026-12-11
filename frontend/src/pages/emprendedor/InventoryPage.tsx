import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  Boxes,
  CircleDollarSign,
  Minus,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  Search,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { mapApiProduct, type ApiProduct } from '@/lib/apiSync'
import { db } from '@/lib/db'
import { getTodayRate } from '@/lib/rates'
import { DEFAULT_RATE_VES_PER_USD } from '@/domain/seed'
import { round2 } from '@/lib/currency'
import { formatUsd, formatVes } from '@/lib/format'
import { newId } from '@/lib/id'
import { useAuth } from '@/store/auth'
import { useConnectivity } from '@/store/connectivity'
import { useToast } from '@/store/toast'
import type { Product } from '@/domain/types'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { Field, Input } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard } from '@/components/ui/StatCard'
import { StockBar } from '@/components/ui/StockBar'
import { StandQrButton } from '@/components/StandQrButton'

interface FormState {
  name: string
  description: string
  emoji: string
  price: string
  stock: string
  lowStock: string
  active: boolean
}

const emptyForm: FormState = {
  name: '',
  description: '',
  emoji: '🛍️',
  price: '',
  stock: '0',
  lowStock: '5',
  active: true,
}

export function InventoryPage() {
  const user = useAuth((state) => state.user)
  const standId = user?.standId ?? ''

  const stand = useLiveQuery(() => (standId ? db.stands.get(standId) : undefined), [standId])
  const products =
    useLiveQuery(
      () => (standId ? db.products.where('standId').equals(standId).toArray() : []),
      [standId],
    ) ?? []

  const [rate, setRate] = useState(DEFAULT_RATE_VES_PER_USD)
  const [query, setQuery] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    getTodayRate()
      .then((record) => setRate(record.rateVesPerUsd))
      .catch(() => undefined)
  }, [])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return products
      .filter((product) => !term || product.name.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [products, query])

  const soldOut = products.filter((product) => product.stock <= 0).length
  const lowStock = products.filter(
    (product) => product.stock > 0 && product.stock <= product.lowStockThreshold,
  ).length
  const units = products.reduce((sum, product) => sum + product.stock, 0)
  const inventoryValue = products.reduce((sum, product) => sum + product.stock * product.priceUsd, 0)

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setFormOpen(true)
  }

  const openEdit = (product: Product) => {
    setEditing(product)
    setForm({
      name: product.name,
      description: product.description,
      emoji: product.emoji,
      price: product.priceUsd.toFixed(2),
      stock: String(product.stock),
      lowStock: String(product.lowStockThreshold),
      active: product.active,
    })
    setFormOpen(true)
  }

  const save = async () => {
    if (!standId) return
    const name = form.name.trim()
    const price = Number(form.price.replace(',', '.'))
    const stock = Number(form.stock)
    const lowStockValue = Number(form.lowStock)

    if (!name) {
      useToast.getState().push({ tone: 'warning', title: 'Falta el nombre' })
      return
    }
    if (!Number.isFinite(price) || price <= 0) {
      useToast.getState().push({ tone: 'warning', title: 'Precio inválido', description: 'Debe ser mayor a 0.' })
      return
    }
    if (!Number.isFinite(stock) || stock < 0) {
      useToast.getState().push({ tone: 'warning', title: 'Stock inválido' })
      return
    }

    setSaving(true)
    const canSyncApi = useConnectivity.getState().isOnline && Boolean(useAuth.getState().token)
    try {
      if (editing) {
        const nextStock = Math.floor(stock)
        if (canSyncApi) {
          const updated = await apiFetch<ApiProduct>(`/api/products/${editing.id}`, {
            method: 'PUT',
            body: JSON.stringify({
              name,
              description: form.description.trim() || null,
              price_usd: round2(price),
              is_active: form.active,
            }),
          })
          if (nextStock !== editing.stock) {
            await apiFetch(`/api/products/${editing.id}/stock`, {
              method: 'POST',
              body: JSON.stringify({ type: 'adjustment', quantity: nextStock, reason: 'Edición inventario' }),
            })
            updated.stock = nextStock
          }
          await db.products.put(mapApiProduct(updated))
        } else {
          await db.products.update(editing.id, {
            name,
            description: form.description.trim(),
            emoji: form.emoji || '🛍️',
            priceUsd: round2(price),
            stock: nextStock,
            lowStockThreshold: Math.max(0, Math.floor(lowStockValue)),
            active: form.active,
          })
        }
        useToast.getState().push({ tone: 'success', title: 'Producto actualizado' })
      } else {
        if (canSyncApi) {
          const created = await apiFetch<ApiProduct>('/api/products', {
            method: 'POST',
            body: JSON.stringify({
              stand_id: Number(standId),
              name,
              description: form.description.trim() || null,
              price_usd: round2(price),
              stock: Math.floor(stock),
              is_active: form.active,
            }),
          })
          await db.products.put(mapApiProduct(created))
        } else {
          const product: Product = {
            id: newId('p'),
            standId,
            name,
            description: form.description.trim(),
            priceUsd: round2(price),
            stock: Math.floor(stock),
            lowStockThreshold: Math.max(0, Math.floor(lowStockValue)),
            active: form.active,
            category: '',
            emoji: form.emoji || '🛍️',
          }
          await db.products.add(product)
        }
        useToast.getState().push({ tone: 'success', title: 'Producto creado' })
      }
      setFormOpen(false)
    } catch (error) {
      useToast.getState().push({
        tone: 'warning',
        title: 'Error guardando producto',
        description: error instanceof Error ? error.message : 'Intenta nuevamente.',
      })
    } finally {
      setSaving(false)
    }
  }

  const adjustStock = async (product: Product, delta: number) => {
    const next = Math.max(0, product.stock + delta)
    const canSyncApi = useConnectivity.getState().isOnline && Boolean(useAuth.getState().token)
    if (canSyncApi) {
      try {
        await apiFetch(`/api/products/${product.id}/stock`, {
          method: 'POST',
          body: JSON.stringify({
            type: delta >= 0 ? 'in' : 'out',
            quantity: Math.abs(delta),
            reason: 'Ajuste rápido',
          }),
        })
      } catch (error) {
        useToast.getState().push({
          tone: 'warning',
          title: 'No se pudo ajustar stock',
          description: error instanceof Error ? error.message : undefined,
        })
        return
      }
    }
    await db.products.update(product.id, { stock: next })
  }

  const removeProduct = async () => {
    if (!editing) return
    const confirmed = window.confirm(`¿Eliminar "${editing.name}" del catálogo?`)
    if (!confirmed) return
    const canSyncApi = useConnectivity.getState().isOnline && Boolean(useAuth.getState().token)
    if (canSyncApi) {
      await apiFetch(`/api/products/${editing.id}`, { method: 'DELETE' })
    }
    await db.products.delete(editing.id)
    setFormOpen(false)
    useToast.getState().push({ tone: 'info', title: 'Producto eliminado' })
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={stand?.name ?? 'Mi stand'}
        title="Inventario"
        description="Controla el catálogo y el stock disponible de tu stand."
        actions={
          <>
            {stand && <StandQrButton stand={stand} />}
            <Button icon={<PackagePlus className="h-4 w-4" />} onClick={openCreate}>
              Nuevo producto
            </Button>
          </>
        }
      />

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Productos" value={products.length} icon={<Package className="h-4 w-4" />} />
        <StatCard label="Unidades" value={units} icon={<Boxes className="h-4 w-4" />} tone="electric" />
        <StatCard
          label="Bajo / agotado"
          value={`${lowStock} / ${soldOut}`}
          icon={<AlertTriangle className="h-4 w-4" />}
          tone="warning"
          hint="Requieren reposición"
        />
        <StatCard
          label="Valor inventario"
          value={formatUsd(round2(inventoryValue))}
          icon={<CircleDollarSign className="h-4 w-4" />}
          tone="success"
          hint={formatVes(round2(inventoryValue * rate))}
        />
      </div>

      <div className="relative mt-5">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar en el inventario…"
          className="pl-10"
          aria-label="Buscar producto"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          className="mt-4"
          icon={<Package className="h-6 w-6" />}
          title="Sin productos"
          description="Crea tu primer producto para empezar a vender."
          action={
            <Button variant="dark" size="sm" onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
              Agregar producto
            </Button>
          }
        />
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((product) => {
            const isOut = product.stock <= 0
            const isLow = !isOut && product.stock <= product.lowStockThreshold
            const maxForBar = Math.max(product.stock, product.lowStockThreshold * 3, 10)
            return (
              <div key={product.id} className="card card-pad flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-paper text-xl">
                    {product.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-semibold leading-tight">{product.name}</p>
                      {isOut ? (
                        <Badge tone="danger">Agotado</Badge>
                      ) : isLow ? (
                        <Badge tone="warning">Bajo</Badge>
                      ) : (
                        <Badge tone="success" dot>
                          Activo
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-xs text-ink-muted">
                      {product.description || 'Sin descripción'}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="money text-base font-semibold">{formatUsd(product.priceUsd)}</p>
                      <p className="money text-[11px] text-ink-muted">
                        {formatVes(round2(product.priceUsd * rate))}
                      </p>
                    </div>
                    <div className="text-right text-xs text-ink-muted">
                      <span className="money text-sm font-semibold text-ink">{product.stock}</span>{' '}
                      en stock
                    </div>
                  </div>
                  <StockBar
                    className="mt-2"
                    value={product.stock}
                    max={maxForBar}
                    lowThreshold={product.lowStockThreshold}
                  />
                </div>

                {!product.active && (
                  <p className="rounded-lg bg-paper px-2.5 py-1.5 text-[11px] text-ink-muted">
                    Oculto del catálogo del comprador
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void adjustStock(product, -1)}
                      disabled={product.stock <= 0}
                      className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-soft transition hover:bg-paper disabled:opacity-40"
                      aria-label={`Restar stock de ${product.name}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="money w-7 text-center text-sm font-semibold">
                      {product.stock}
                    </span>
                    <button
                      type="button"
                      onClick={() => void adjustStock(product, 1)}
                      className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-soft transition hover:bg-paper"
                      aria-label={`Sumar stock de ${product.name}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => openEdit(product)}
                  >
                    Editar
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Editar producto' : 'Nuevo producto'}
        description={editing ? editing.name : 'Completa los datos para agregarlo al catálogo.'}
        footer={
          <>
            {editing && (
              <Button variant="ghost" className="mr-auto text-danger" onClick={() => void removeProduct()}>
                Eliminar
              </Button>
            )}
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancelar
            </Button>
            <Button loading={saving} onClick={() => void save()}>
              {editing ? 'Guardar cambios' : 'Crear producto'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex gap-3">
            <Field label="Ícono" className="w-24" htmlFor="product-emoji">
              <Input
                id="product-emoji"
                value={form.emoji}
                maxLength={2}
                onChange={(event) => setForm((prev) => ({ ...prev, emoji: event.target.value }))}
                className="text-center text-xl"
              />
            </Field>
            <Field label="Nombre" className="flex-1" htmlFor="product-name">
              <Input
                id="product-name"
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Ej. Café de la casa"
              />
            </Field>
          </div>

          <Field label="Descripción" htmlFor="product-desc">
            <Input
              id="product-desc"
              value={form.description}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
              placeholder="Detalle corto para el catálogo"
            />
          </Field>

          <div className="grid grid-cols-3 gap-3">
            <Field label="Precio ($)" htmlFor="product-price">
              <Input
                id="product-price"
                inputMode="decimal"
                value={form.price}
                onChange={(event) => setForm((prev) => ({ ...prev, price: event.target.value }))}
                placeholder="0,00"
              />
            </Field>
            <Field label="Stock" htmlFor="product-stock">
              <Input
                id="product-stock"
                inputMode="numeric"
                value={form.stock}
                onChange={(event) => setForm((prev) => ({ ...prev, stock: event.target.value }))}
              />
            </Field>
            <Field label="Alerta" hint="Mínimo" htmlFor="product-low">
              <Input
                id="product-low"
                inputMode="numeric"
                value={form.lowStock}
                onChange={(event) => setForm((prev) => ({ ...prev, lowStock: event.target.value }))}
              />
            </Field>
          </div>

          <label className="flex items-center gap-2.5 rounded-xl border border-line bg-paper/50 px-3.5 py-2.5 text-sm">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(event) => setForm((prev) => ({ ...prev, active: event.target.checked }))}
              className="h-4 w-4 rounded border-line text-accent focus:ring-accent/40"
            />
            <span>
              <span className="font-semibold">Visible en el catálogo del comprador</span>
              <span className="block text-xs text-ink-muted">
                Si lo ocultas, no aparecerá en el QR público.
              </span>
            </span>
          </label>
        </div>
      </Modal>
    </div>
  )
}
