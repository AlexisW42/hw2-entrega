import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  Boxes,
  CircleDollarSign,
  ImagePlus,
  Minus,
  Package,
  PackagePlus,
  Palette,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { mapApiProduct, type ApiCategory, type ApiProduct } from '@/lib/apiSync'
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
import { Field, Input, Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard } from '@/components/ui/StatCard'
import { StockBar } from '@/components/ui/StockBar'
import { StandQrButton } from '@/components/StandQrButton'

interface VariantFormRow {
  id?: number
  colorName: string
  colorHex: string
  priceUsd: string
  stock: string
}

interface FormState {
  name: string
  description: string
  sku: string
  categoryId: string
  emoji: string
  price: string
  stock: string
  lowStock: string
  active: boolean
  images: string[]
  variants: VariantFormRow[]
}

const emptyForm: FormState = {
  name: '',
  description: '',
  sku: '',
  categoryId: '',
  emoji: '🛍️',
  price: '',
  stock: '0',
  lowStock: '5',
  active: true,
  images: [],
  variants: [],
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
  const [categories, setCategories] = useState<ApiCategory[]>([])
  const [newImageUrl, setNewImageUrl] = useState('')
  const [newCategoryName, setNewCategoryName] = useState('')
  const [uploadingImages, setUploadingImages] = useState(false)

  useEffect(() => {
    getTodayRate()
      .then((record) => setRate(record.rateVesPerUsd))
      .catch(() => undefined)
    apiFetch<ApiCategory[]>('/api/categories', { skipAuth: true })
      .then(setCategories)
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
    setNewImageUrl('')
    setNewCategoryName('')
    setFormOpen(true)
  }

  const openEdit = (product: Product) => {
    setEditing(product)
    setNewImageUrl('')
    setNewCategoryName('')
    setForm({
      name: product.name,
      description: product.description,
      sku: product.sku ?? '',
      categoryId: product.categoryId ? String(product.categoryId) : '',
      emoji: product.emoji,
      price: product.priceUsd.toFixed(2),
      stock: String(product.stock),
      lowStock: String(product.lowStockThreshold),
      active: product.active,
      images: product.images?.map((i) => i.url) ?? (product.imageUrl ? [product.imageUrl] : []),
      variants:
        product.variants?.map((v) => ({
          id: v.id,
          colorName: v.colorName,
          colorHex: v.colorHex ?? '#000000',
          priceUsd: v.priceUsd !== undefined ? String(v.priceUsd) : '',
          stock: String(v.stock),
        })) ?? [],
    })
    setFormOpen(true)
  }

  const addCategory = async () => {
    const trimmed = newCategoryName.trim()
    if (!trimmed) return
    try {
      const created = await apiFetch<ApiCategory>('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ name: trimmed }),
      })
      setCategories((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
      setForm((prev) => ({ ...prev, categoryId: String(created.id) }))
      setNewCategoryName('')
      useToast.getState().push({ tone: 'success', title: `Categoría "${created.name}" creada` })
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'No se pudo crear categoría',
        description: err instanceof Error ? err.message : undefined,
      })
    }
  }

  const handleImageFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const fileList = Array.from(files)
    const canSyncApi = useConnectivity.getState().isOnline && Boolean(useAuth.getState().token)

    if (!canSyncApi) {
      useToast.getState().push({
        tone: 'warning',
        title: 'Sin conexión',
        description: 'Conéctate a internet para subir imágenes al servidor.',
      })
      return
    }

    setUploadingImages(true)
    try {
      const formData = new FormData()
      for (const file of fileList) {
        formData.append('images[]', file)
      }
      const res = await apiFetch<{ urls: string[] }>('/api/uploads/images', {
        method: 'POST',
        body: formData,
      })
      setForm((prev) => ({ ...prev, images: [...prev.images, ...res.urls] }))
      useToast.getState().push({
        tone: 'success',
        title: `${res.urls.length} imagen(es) subida(s)`,
      })
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'Error subiendo imágenes',
        description: err instanceof Error ? err.message : 'Intenta nuevamente.',
      })
    } finally {
      setUploadingImages(false)
    }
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
    const validVariants = form.variants.filter((v) => v.colorName.trim() !== '')
    const computedStock =
      validVariants.length > 0
        ? validVariants.reduce((sum, v) => sum + Math.max(0, Math.floor(Number(v.stock) || 0)), 0)
        : Math.floor(stock)
    const apiVariantsPayload = validVariants.map((v) => ({
      ...(v.id ? { id: v.id } : {}),
      color_name: v.colorName.trim(),
      color_hex: v.colorHex || null,
      price_usd: v.priceUsd.trim() ? round2(Number(v.priceUsd.replace(',', '.'))) : null,
      stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
      is_active: true,
    }))
    const categoryName = categories.find((c) => String(c.id) === form.categoryId)?.name ?? ''

    try {
      if (editing) {
        if (canSyncApi) {
          const updated = await apiFetch<ApiProduct>(`/api/products/${editing.id}`, {
            method: 'PUT',
            body: JSON.stringify({
              category_id: form.categoryId ? Number(form.categoryId) : null,
              sku: form.sku.trim() || null,
              name,
              description: form.description.trim() || null,
              price_usd: round2(price),
              is_active: form.active,
              images: form.images,
              variants: apiVariantsPayload,
            }),
          })
          if (validVariants.length === 0 && computedStock !== editing.stock) {
            await apiFetch(`/api/products/${editing.id}/stock`, {
              method: 'POST',
              body: JSON.stringify({ type: 'adjustment', quantity: computedStock, reason: 'Edición inventario' }),
            })
            updated.stock = computedStock
          }
          await db.products.put(mapApiProduct(updated))
        } else {
          await db.products.update(editing.id, {
            name,
            description: form.description.trim(),
            sku: form.sku.trim() || undefined,
            categoryId: form.categoryId ? Number(form.categoryId) : undefined,
            category: categoryName,
            emoji: form.emoji || '🛍️',
            priceUsd: round2(price),
            stock: computedStock,
            lowStockThreshold: Math.max(0, Math.floor(lowStockValue)),
            active: form.active,
            images: form.images.map((url, idx) => ({ url, isPrimary: idx === 0 })),
          })
          await db.outbox.add({
            type: 'product_update',
            url: `/api/products/${editing.id}`,
            method: 'PUT',
            body: {
              category_id: form.categoryId ? Number(form.categoryId) : null,
              sku: form.sku.trim() || null,
              name,
              description: form.description.trim() || null,
              price_usd: round2(price),
              is_active: form.active,
              images: form.images,
              variants: apiVariantsPayload,
            },
            createdAt: Date.now(),
          })
          if (validVariants.length === 0 && computedStock !== editing.stock) {
            await db.outbox.add({
              type: 'product_stock',
              url: `/api/products/${editing.id}/stock`,
              method: 'POST',
              body: { type: 'adjustment', quantity: computedStock, reason: 'Edición inventario offline' },
              createdAt: Date.now(),
            })
          }
          await useConnectivity.getState().refreshCounts()
        }
        useToast.getState().push({ tone: 'success', title: 'Producto actualizado' })
      } else {
        if (canSyncApi) {
          const created = await apiFetch<ApiProduct>('/api/products', {
            method: 'POST',
            body: JSON.stringify({
              stand_id: Number(standId),
              category_id: form.categoryId ? Number(form.categoryId) : null,
              sku: form.sku.trim() || null,
              name,
              description: form.description.trim() || null,
              price_usd: round2(price),
              stock: computedStock,
              is_active: form.active,
              images: form.images,
              ...(apiVariantsPayload.length > 0 ? { variants: apiVariantsPayload } : {}),
            }),
          })
          await db.products.put(mapApiProduct(created))
        } else {
          const tempId = newId('p')
          const product: Product = {
            id: tempId,
            standId,
            categoryId: form.categoryId ? Number(form.categoryId) : undefined,
            sku: form.sku.trim() || undefined,
            name,
            description: form.description.trim(),
            priceUsd: round2(price),
            stock: computedStock,
            lowStockThreshold: Math.max(0, Math.floor(lowStockValue)),
            active: form.active,
            category: categoryName,
            emoji: form.emoji || '🛍️',
            images: form.images.map((url, idx) => ({ url, isPrimary: idx === 0 })),
          }
          await db.products.add(product)
          await db.outbox.add({
            type: 'product_create',
            localId: tempId,
            url: '/api/products',
            method: 'POST',
            body: {
              stand_id: Number(standId),
              category_id: form.categoryId ? Number(form.categoryId) : null,
              sku: form.sku.trim() || null,
              name,
              description: form.description.trim() || null,
              price_usd: round2(price),
              stock: computedStock,
              is_active: form.active,
              images: form.images,
              ...(apiVariantsPayload.length > 0 ? { variants: apiVariantsPayload } : {}),
            },
            createdAt: Date.now(),
          })
          await useConnectivity.getState().refreshCounts()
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
    } else {
      await db.outbox.add({
        type: 'product_stock',
        url: `/api/products/${product.id}/stock`,
        method: 'POST',
        body: {
          type: delta >= 0 ? 'in' : 'out',
          quantity: Math.abs(delta),
          reason: 'Ajuste rápido offline',
        },
        createdAt: Date.now(),
      })
      await useConnectivity.getState().refreshCounts()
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
    } else {
      await db.outbox.add({
        type: 'product_delete',
        url: `/api/products/${editing.id}`,
        method: 'DELETE',
        createdAt: Date.now(),
      })
      await useConnectivity.getState().refreshCounts()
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
                  {product.imageUrl || product.images?.[0]?.url ? (
                    <img
                      src={product.imageUrl ?? product.images?.[0]?.url}
                      alt={product.name}
                      className="h-11 w-11 shrink-0 rounded-xl border border-line object-cover"
                    />
                  ) : (
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-paper text-xl">
                      {product.emoji}
                    </span>
                  )}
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
          <Field label="Nombre" htmlFor="product-name">
            <Input
              id="product-name"
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="Ej. Café de la casa"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Categoría" htmlFor="product-category">
              <Select
                id="product-category"
                value={form.categoryId}
                onChange={(event) => setForm((prev) => ({ ...prev, categoryId: event.target.value }))}
              >
                <option value="">Sin categoría</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={String(cat.id)}>
                    {cat.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="SKU" htmlFor="product-sku">
              <Input
                id="product-sku"
                value={form.sku}
                onChange={(event) => setForm((prev) => ({ ...prev, sku: event.target.value }))}
                placeholder="Ej. CAF-001"
              />
            </Field>
          </div>

          <div className="flex items-end gap-2">
            <Field label="¿Nueva categoría?" className="flex-1" htmlFor="new-category">
              <Input
                id="new-category"
                value={newCategoryName}
                onChange={(event) => setNewCategoryName(event.target.value)}
                placeholder="Ej. Artesanía"
              />
            </Field>
            <Button
              type="button"
              variant="outline"
              size="md"
              className="mb-0.5 shrink-0"
              onClick={() => void addCategory()}
              disabled={!newCategoryName.trim()}
            >
              Crear categoría
            </Button>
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
            <Field
              label="Stock"
              hint={form.variants.length > 0 ? 'Por color' : undefined}
              htmlFor="product-stock"
            >
              <Input
                id="product-stock"
                inputMode="numeric"
                disabled={form.variants.length > 0}
                value={
                  form.variants.length > 0
                    ? String(
                        form.variants.reduce(
                          (sum, v) => sum + Math.max(0, Math.floor(Number(v.stock) || 0)),
                          0,
                        ),
                      )
                    : form.stock
                }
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

          <div className="rounded-xl border border-line bg-paper/40 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
                <ImagePlus className="h-3.5 w-3.5 text-accent" /> Galería de imágenes ({form.images.length})
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink transition hover:border-accent/50">
                <Upload className="h-3.5 w-3.5 text-accent" />
                {uploadingImages ? 'Subiendo…' : 'Subir fotos'}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingImages}
                  onChange={(e) => {
                    void handleImageFiles(e.target.files)
                    e.target.value = ''
                  }}
                  className="hidden"
                />
              </label>
            </div>

            {form.images.length === 0 ? (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-line bg-surface/60 px-4 py-5 text-center transition hover:border-accent/50">
                <Upload className="h-5 w-5 text-ink-muted" />
                <span className="mt-1.5 text-xs font-medium text-ink-soft">
                  Haz clic para seleccionar una o varias imágenes
                </span>
                <span className="text-[11px] text-ink-muted">PNG, JPG o WEBP (máx. 5 MB)</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingImages}
                  onChange={(e) => {
                    void handleImageFiles(e.target.files)
                    e.target.value = ''
                  }}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {form.images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="group relative overflow-hidden rounded-xl border border-line bg-surface"
                  >
                    <img src={url} alt={`Imagen ${idx + 1}`} className="h-20 w-full object-cover" />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-ink/70 px-1.5 py-1 text-[10px] text-paper">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => {
                            const next = [...prev.images]
                            const [picked] = next.splice(idx, 1)
                            return { ...prev, images: [picked, ...next] }
                          })
                        }
                        className="inline-flex items-center gap-0.5 font-medium hover:text-accent"
                        title="Marcar como principal"
                      >
                        <Star className={`h-3 w-3 ${idx === 0 ? 'fill-accent text-accent' : ''}`} />
                        {idx === 0 ? 'Principal' : 'Usar'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            images: prev.images.filter((_, i) => i !== idx),
                          }))
                        }
                        className="hover:text-red-300"
                        aria-label="Quitar imagen"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <Input
                value={newImageUrl}
                onChange={(event) => setNewImageUrl(event.target.value)}
                placeholder="O pega una URL externa (https://...)"
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const url = newImageUrl.trim()
                  if (!url) return
                  setForm((prev) => ({ ...prev, images: [...prev.images, url] }))
                  setNewImageUrl('')
                }}
              >
                Agregar URL
              </Button>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-paper/40 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
                <Palette className="h-3.5 w-3.5 text-accent" /> Variaciones por color ({form.variants.length})
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    variants: [
                      ...prev.variants,
                      { colorName: '', colorHex: '#111827', priceUsd: '', stock: '0' },
                    ],
                  }))
                }
              >
                + Color
              </Button>
            </div>
            {form.variants.map((variant, idx) => (
              <div key={idx} className="grid grid-cols-[auto_1fr_76px_76px_auto] items-center gap-2">
                <input
                  type="color"
                  value={variant.colorHex}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      variants: prev.variants.map((v, i) =>
                        i === idx ? { ...v, colorHex: e.target.value } : v,
                      ),
                    }))
                  }
                  className="h-8 w-8 cursor-pointer rounded border border-line bg-transparent p-0.5"
                  aria-label="Color"
                />
                <Input
                  value={variant.colorName}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      variants: prev.variants.map((v, i) =>
                        i === idx ? { ...v, colorName: e.target.value } : v,
                      ),
                    }))
                  }
                  placeholder="Nombre (ej. Negro)"
                />
                <Input
                  inputMode="decimal"
                  value={variant.priceUsd}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      variants: prev.variants.map((v, i) =>
                        i === idx ? { ...v, priceUsd: e.target.value } : v,
                      ),
                    }))
                  }
                  placeholder="$ opc."
                />
                <Input
                  inputMode="numeric"
                  value={variant.stock}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      variants: prev.variants.map((v, i) =>
                        i === idx ? { ...v, stock: e.target.value } : v,
                      ),
                    }))
                  }
                  placeholder="Stock"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      variants: prev.variants.filter((_, i) => i !== idx),
                    }))
                  }
                  className="grid h-8 w-8 place-items-center text-ink-muted hover:text-danger"
                  aria-label="Quitar variación"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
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
