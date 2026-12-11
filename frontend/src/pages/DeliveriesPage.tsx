import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  Truck,
} from 'lucide-react'
import { apiFetch, ApiError } from '@/lib/api'
import { db } from '@/lib/db'
import { formatDateTime, formatUsd, formatVes } from '@/lib/format'
import { useAuth } from '@/store/auth'
import { useToast } from '@/store/toast'
import { DeliveryMapPicker } from '@/components/DeliveryMapPicker'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Field, Input, Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { Segmented } from '@/components/ui/Segmented'
import { Spinner } from '@/components/ui/Spinner'

interface ApiDelivery {
  id: number
  stand_id: number
  source: 'catalog' | 'manual'
  customer_name: string
  customer_phone: string
  address_text: string
  latitude: number | null
  longitude: number | null
  notes: string | null
  status: 'por_enviar' | 'enviado'
  total_usd: string
  total_bs: string
  total_cop: string
  sent_at: string | null
  created_at: string
  stand?: { id: number; name: string; slug: string }
  user?: { id: number; name: string } | null
  items: Array<{
    id: number
    product_name: string
    color_name: string | null
    quantity: number
    subtotal_usd: string
  }>
}

export function DeliveriesPage() {
  const user = useAuth((state) => state.user)
  const isOrganizador = user?.role === 'organizador'
  const stands = useLiveQuery(() => db.stands.toArray(), []) ?? []
  const allProducts = useLiveQuery(() => db.products.toArray(), []) ?? []

  const [statusFilter, setStatusFilter] = useState<'all' | 'por_enviar' | 'enviado'>('all')
  const [standFilter, setStandFilter] = useState('')
  const [deliveries, setDeliveries] = useState<ApiDelivery[]>([])
  const [loading, setLoading] = useState(true)

  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formStandId, setFormStandId] = useState(user?.standId ?? '')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [addressText, setAddressText] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [notes, setNotes] = useState('')
  const [initialStatus, setInitialStatus] = useState<'por_enviar' | 'enviado'>('por_enviar')
  const [selectedItems, setSelectedItems] = useState<
    Array<{ product_id: number; product_variant_id?: number; quantity: number; label: string }>
  >([])
  const [pickProductId, setPickProductId] = useState('')
  const [pickQty, setPickQty] = useState('1')

  const loadDeliveries = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ per_page: '50' })
      if (statusFilter !== 'all') qs.set('status', statusFilter)
      if (isOrganizador && standFilter) qs.set('stand_id', standFilter)
      const res = await apiFetch<{ data: ApiDelivery[] }>(`/api/deliveries?${qs.toString()}`)
      setDeliveries(res.data)
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'No se pudieron cargar los deliveries',
        description: err instanceof ApiError ? err.message : undefined,
      })
    } finally {
      setLoading(false)
    }
  }, [statusFilter, standFilter, isOrganizador])

  useEffect(() => {
    void loadDeliveries()
  }, [loadDeliveries])

  const standProducts = allProducts.filter(
    (p) => p.standId === (formStandId || user?.standId) && p.stock > 0,
  )

  const openCreate = () => {
    setFormStandId(user?.standId ?? stands[0]?.id ?? '')
    setCustomerName('')
    setCustomerPhone('')
    setAddressText('')
    setLatitude('')
    setLongitude('')
    setNotes('')
    setInitialStatus('por_enviar')
    setSelectedItems([])
    setPickProductId('')
    setPickQty('1')
    setModalOpen(true)
  }

  const addItemToOrder = () => {
    const prod = standProducts.find((p) => p.id === pickProductId)
    const qty = Math.max(1, Math.floor(Number(pickQty) || 1))
    if (!prod) return
    const activeVariants = prod.variants?.filter((v) => v.isActive !== false && v.stock > 0) ?? []
    const firstVar = activeVariants[0]

    setSelectedItems((prev) => [
      ...prev,
      {
        product_id: Number(prod.id),
        ...(firstVar?.id ? { product_variant_id: firstVar.id } : {}),
        quantity: qty,
        label: firstVar ? `${prod.name} (${firstVar.colorName})` : prod.name,
      },
    ])
    setPickProductId('')
    setPickQty('1')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (selectedItems.length === 0) {
      useToast.getState().push({ tone: 'warning', title: 'Agrega al menos un producto' })
      return
    }
    setSaving(true)
    try {
      await apiFetch('/api/deliveries', {
        method: 'POST',
        body: JSON.stringify({
          stand_id: Number(formStandId || user?.standId),
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          address_text: addressText.trim(),
          ...(latitude.trim() && longitude.trim()
            ? { latitude: Number(latitude), longitude: Number(longitude) }
            : {}),
          notes: notes.trim() || null,
          status: initialStatus,
          items: selectedItems.map(({ product_id, product_variant_id, quantity }) => ({
            product_id,
            ...(product_variant_id ? { product_variant_id } : {}),
            quantity,
          })),
        }),
      })
      setModalOpen(false)
      useToast.getState().push({ tone: 'success', title: 'Delivery registrado' })
      await loadDeliveries()
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'Error registrando delivery',
        description: err instanceof ApiError ? err.message : undefined,
      })
    } finally {
      setSaving(false)
    }
  }

  const toggleStatus = async (delivery: ApiDelivery) => {
    const nextStatus = delivery.status === 'por_enviar' ? 'enviado' : 'por_enviar'
    try {
      const updated = await apiFetch<ApiDelivery>(`/api/deliveries/${delivery.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      })
      setDeliveries((prev) => prev.map((d) => (d.id === delivery.id ? updated : d)))
      useToast.getState().push({
        tone: 'success',
        title: nextStatus === 'enviado' ? 'Marcado como enviado' : 'Marcado como por enviar',
      })
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'No se pudo cambiar el estado',
        description: err instanceof ApiError ? err.message : undefined,
      })
    }
  }

  const removeDelivery = async (delivery: ApiDelivery) => {
    if (!window.confirm(`¿Eliminar el delivery #${delivery.id} de ${delivery.customer_name}?`)) return
    try {
      await apiFetch(`/api/deliveries/${delivery.id}`, { method: 'DELETE' })
      setDeliveries((prev) => prev.filter((d) => d.id !== delivery.id))
      useToast.getState().push({ tone: 'info', title: 'Delivery eliminado' })
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'No se pudo eliminar',
        description: err instanceof ApiError ? err.message : undefined,
      })
    }
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow="Envíos"
        title="Pedidos por Delivery"
        description="Gestiona pedidos recibidos desde el catálogo público o regístralos manualmente."
        actions={
          <>
            <Button
              variant="outline"
              icon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void loadDeliveries()}
            >
              Actualizar
            </Button>
            <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Registrar delivery
            </Button>
          </>
        }
      />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented<'all' | 'por_enviar' | 'enviado'>
          ariaLabel="Filtrar estado de delivery"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'Todos' },
            { value: 'por_enviar', label: 'Por enviar' },
            { value: 'enviado', label: 'Enviado' },
          ]}
        />

        {isOrganizador && (
          <Select
            aria-label="Filtrar por stand"
            value={standFilter}
            onChange={(e) => setStandFilter(e.target.value)}
            className="w-48"
          >
            <option value="">Todos los stands</option>
            {stands.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        )}
      </div>

      {loading ? (
        <div className="card mt-4 grid place-items-center py-14">
          <Spinner className="h-6 w-6 text-accent" />
        </div>
      ) : deliveries.length === 0 ? (
        <EmptyState
          className="mt-4"
          icon={<Truck className="h-6 w-6" />}
          title="Sin pedidos de delivery"
          description="Los pedidos del catálogo público o los registrados manualmente aparecerán aquí."
          action={
            <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Registrar delivery
            </Button>
          }
        />
      ) : (
        <div className="mt-4 space-y-3">
          {deliveries.map((del) => (
            <div key={del.id} className="card card-pad flex flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink-muted">#{del.id}</span>
                    <span className="font-display text-base font-semibold">{del.customer_name}</span>
                    <Badge tone={del.status === 'enviado' ? 'success' : 'warning'} dot>
                      {del.status === 'enviado' ? 'Enviado' : 'Por enviar'}
                    </Badge>
                    <Badge tone="neutral">
                      {del.source === 'catalog' ? 'Catálogo QR' : 'Registro manual'}
                    </Badge>
                  </div>
                  <p className="flex flex-wrap items-center gap-3 text-xs text-ink-soft">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5 text-ink-muted" /> {del.customer_phone}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-accent" /> {del.address_text}
                    </span>
                    {del.latitude !== null && del.longitude !== null && (
                      <a
                        href={`https://www.google.com/maps?q=${del.latitude},${del.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" /> Ver en mapa
                      </a>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <p className="money font-display text-base font-semibold">
                      {formatUsd(Number(del.total_usd))}
                    </p>
                    <p className="money text-[11px] text-ink-muted">
                      {formatVes(Number(del.total_bs))}
                      {Number(del.total_cop) > 0 &&
                        ` · COP ${Number(del.total_cop).toLocaleString('es-CO')}`}
                    </p>
                  </div>
                  <Button
                    variant={del.status === 'por_enviar' ? 'dark' : 'outline'}
                    size="sm"
                    icon={
                      del.status === 'por_enviar' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" />
                      )
                    }
                    onClick={() => void toggleStatus(del)}
                  >
                    {del.status === 'por_enviar' ? 'Marcar enviado' : 'Por enviar'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void removeDelivery(del)}
                    aria-label="Eliminar delivery"
                  >
                    <Trash2 className="h-4 w-4 text-danger" />
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs text-ink-muted">
                <span>
                  {del.items
                    .map(
                      (i) =>
                        `${i.quantity}× ${i.product_name}${i.color_name ? ` (${i.color_name})` : ''}`,
                    )
                    .join(' · ')}
                </span>
                <span>
                  {del.stand?.name ? `${del.stand.name} · ` : ''}
                  {formatDateTime(new Date(del.created_at).getTime())}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="xl"
        title="Registrar pedido de delivery"
        description="Para pedidos recibidos por WhatsApp, Instagram o teléfono."
      >
        <form onSubmit={handleSubmit} className="grid gap-4 lg:grid-cols-[1fr_1.35fr]">
          <div className="space-y-3">
            {isOrganizador && (
              <Field label="Stand" htmlFor="del-stand">
                <Select
                  id="del-stand"
                  value={formStandId}
                  onChange={(e) => {
                    setFormStandId(e.target.value)
                    setSelectedItems([])
                  }}
                >
                  {stands.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Nombre del cliente" htmlFor="del-cust-name">
                <Input
                  id="del-cust-name"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ej. Laura Gómez"
                />
              </Field>
              <Field label="Teléfono / Contacto" htmlFor="del-cust-phone">
                <Input
                  id="del-cust-phone"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0414..."
                />
              </Field>
            </div>

            <Field label="Dirección / Punto de referencia" htmlFor="del-address-left">
              <Input
                id="del-address-left"
                required
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                placeholder="Ej. Av. Carabobo, Residencias El Parque, Apto 4B"
              />
            </Field>

            <div className="rounded-xl border border-line bg-paper/40 p-3 space-y-2">
              <p className="text-xs font-semibold text-ink-soft">Productos del pedido</p>
              <div className="flex items-end gap-2">
                <Select
                  value={pickProductId}
                  onChange={(e) => setPickProductId(e.target.value)}
                  className="flex-1"
                >
                  <option value="">Selecciona producto…</option>
                  {standProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.stock} disp. · ${p.priceUsd.toFixed(2)})
                    </option>
                  ))}
                </Select>
                <Input
                  type="number"
                  min={1}
                  value={pickQty}
                  onChange={(e) => setPickQty(e.target.value)}
                  className="w-16"
                />
                <Button type="button" variant="outline" size="sm" onClick={addItemToOrder}>
                  Agregar
                </Button>
              </div>
              {selectedItems.length > 0 && (
                <ul className="space-y-1">
                  {selectedItems.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-center justify-between rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs"
                    >
                      <span>
                        {item.quantity}× {item.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-ink-muted hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Estado inicial" htmlFor="del-status">
                <Select
                  id="del-status"
                  value={initialStatus}
                  onChange={(e) => setInitialStatus(e.target.value as 'por_enviar' | 'enviado')}
                >
                  <option value="por_enviar">Por enviar</option>
                  <option value="enviado">Enviado</option>
                </Select>
              </Field>
              <Field label="Notas (opcional)" htmlFor="del-notes">
                <Input
                  id="del-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Pago por WhatsApp"
                />
              </Field>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="dark" loading={saving}>
                Guardar delivery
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
