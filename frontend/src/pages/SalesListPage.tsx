import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  Receipt as ReceiptIcon,
  RefreshCw,
} from 'lucide-react'
import { fetchSalesFromServer } from '@/lib/apiSync'
import { describeBreakdown } from '@/lib/currency'
import { db } from '@/lib/db'
import { formatDateTime, formatUsd, formatVes } from '@/lib/format'
import { PAYMENT_METHOD_LABEL, type Sale } from '@/domain/types'
import { useAuth } from '@/store/auth'
import { useConnectivity } from '@/store/connectivity'
import { useToast } from '@/store/toast'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Field, Input, Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { Spinner } from '@/components/ui/Spinner'
import { SyncBadge } from '@/components/SyncBadge'

export function SalesListPage() {
  const user = useAuth((state) => state.user)
  const token = useAuth((state) => state.token)
  const isOrganizador = user?.role === 'organizador'
  const stands = useLiveQuery(() => db.stands.toArray(), []) ?? []

  const [standFilter, setStandFilter] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(15)
  const [loading, setLoading] = useState(true)
  const [sales, setSales] = useState<Sale[]>([])
  const [meta, setMeta] = useState({ currentPage: 1, lastPage: 1, total: 0 })
  const [selected, setSelected] = useState<Sale | null>(null)

  const loadSales = useCallback(async () => {
    setLoading(true)
    try {
      if (token && useConnectivity.getState().isOnline) {
        const res = await fetchSalesFromServer({
          standId: isOrganizador ? standFilter || undefined : undefined,
          date: dateFilter || undefined,
          page,
          perPage,
        })
        setSales(res.sales)
        setMeta({
          currentPage: res.currentPage,
          lastPage: res.lastPage,
          total: res.total,
        })
        return
      }
    } catch {
      // Fallback a caché local Dexie
    } finally {
      setLoading(false)
    }

    const local = await db.sales.orderBy('createdAt').reverse().toArray()
    const filtered = local.filter((s) => {
      if (!isOrganizador && user?.standId && s.standId !== user.standId) return false
      if (isOrganizador && standFilter && s.standId !== standFilter) return false
      if (dateFilter) {
        const d = new Date(s.createdAt).toISOString().slice(0, 10)
        if (d !== dateFilter) return false
      }
      return true
    })
    setSales(filtered.slice((page - 1) * perPage, page * perPage))
    setMeta({
      currentPage: page,
      lastPage: Math.max(1, Math.ceil(filtered.length / perPage)),
      total: filtered.length,
    })
  }, [token, isOrganizador, user?.standId, standFilter, dateFilter, page, perPage])

  useEffect(() => {
    void loadSales()
  }, [loadSales])

  const standNameOf = (sale: Sale) =>
    sale.standName ?? stands.find((s) => s.id === sale.standId)?.name ?? `Stand #${sale.standId}`

  const copyReceiptLink = (receiptToken: string) => {
    const url = `${window.location.origin}/recibo/${receiptToken}`
    void navigator.clipboard.writeText(url)
    useToast.getState().push({
      tone: 'success',
      title: 'Enlace copiado',
      description: `/recibo/${receiptToken}`,
    })
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={isOrganizador ? 'Consolidado' : standNameOf({ standId: user?.standId ?? '' } as Sale)}
        title="Listado de ventas"
        description="Consulta el historial de ventas, su detalle completo y comparte el enlace del recibo."
        actions={
          <Button
            variant="outline"
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void loadSales()}
          >
            Actualizar
          </Button>
        }
      />

      <div className="card card-pad mt-4 grid gap-3 sm:grid-cols-3">
        <Field label="Filtrar por fecha" htmlFor="sales-date">
          <Input
            id="sales-date"
            type="date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value)
              setPage(1)
            }}
          />
        </Field>
        {isOrganizador && (
          <Field label="Filtrar por stand" htmlFor="sales-stand">
            <Select
              id="sales-stand"
              value={standFilter}
              onChange={(e) => {
                setStandFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">Todos los stands</option>
              {stands.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Resultados por página" htmlFor="sales-per-page">
          <Select
            id="sales-per-page"
            value={String(perPage)}
            onChange={(e) => {
              setPerPage(Number(e.target.value))
              setPage(1)
            }}
          >
            <option value="10">10</option>
            <option value="15">15</option>
            <option value="25">25</option>
            <option value="50">50</option>
          </Select>
        </Field>
      </div>

      {loading ? (
        <div className="card mt-4 grid place-items-center py-14">
          <Spinner className="h-6 w-6 text-accent" />
        </div>
      ) : sales.length === 0 ? (
        <EmptyState
          className="mt-4"
          icon={<ReceiptIcon className="h-6 w-6" />}
          title="Sin ventas para mostrar"
          description="Prueba cambiando los filtros o registra una nueva venta en el POS."
        />
      ) : (
        <>
          <div className="mt-4 space-y-2.5">
            {sales.map((sale) => (
              <div
                key={sale.id}
                className="card card-pad flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-semibold">{standNameOf(sale)}</span>
                    <SyncBadge status={sale.status} />
                    <span className="text-xs text-ink-muted">{formatDateTime(sale.createdAt)}</span>
                  </div>
                  <p className="text-xs text-ink-soft">
                    {sale.lines.reduce((sum, l) => sum + l.quantity, 0)} producto(s) ·{' '}
                    {sale.payments.map((p) => PAYMENT_METHOD_LABEL[p.method]).join(', ')} ·{' '}
                    <span className="text-ink-muted">Por {sale.cashierName}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                  <div className="text-left sm:text-right">
                    <p className="money font-display text-base font-semibold">
                      {formatUsd(sale.totalUsd)}
                    </p>
                    <p className="money text-[11px] text-ink-muted">
                      {formatVes(sale.totalVes)}
                      {sale.totalCop !== undefined &&
                        ` · COP ${sale.totalCop.toLocaleString('es-CO')}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<Eye className="h-3.5 w-3.5" />}
                      onClick={() => setSelected(sale)}
                    >
                      Detalle
                    </Button>
                    {sale.receiptToken && (
                      <Link
                        to={`/recibo/${sale.receiptToken}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Button
                          variant="dark"
                          size="sm"
                          icon={<ExternalLink className="h-3.5 w-3.5" />}
                        >
                          Recibo
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {meta.lastPage > 1 && (
            <div className="mt-4 flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-2.5 text-xs">
              <span className="text-ink-muted">
                Página {meta.currentPage} de {meta.lastPage} ({meta.total} ventas)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={meta.currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  icon={<ChevronLeft className="h-3.5 w-3.5" />}
                >
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={meta.currentPage >= meta.lastPage}
                  onClick={() => setPage((p) => p + 1)}
                  icon={<ChevronRight className="h-3.5 w-3.5" />}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Detalle de venta"
        description={selected ? `${standNameOf(selected)} · ${formatDateTime(selected.createdAt)}` : undefined}
        footer={
          selected && (
            <>
              {selected.receiptToken && (
                <>
                  <Button
                    variant="outline"
                    className="mr-auto"
                    icon={<Copy className="h-4 w-4" />}
                    onClick={() => copyReceiptLink(selected.receiptToken!)}
                  >
                    Copiar enlace
                  </Button>
                  <Link
                    to={`/recibo/${selected.receiptToken}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button variant="dark" icon={<ExternalLink className="h-4 w-4" />}>
                      Abrir recibo
                    </Button>
                  </Link>
                </>
              )}
              <Button variant="ghost" onClick={() => setSelected(null)}>
                Cerrar
              </Button>
            </>
          )
        }
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Productos
              </p>
              <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
                {selected.lines.map((line, i) => (
                  <li key={i} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span>
                      <span className="font-semibold">{line.quantity}×</span> {line.name}
                    </span>
                    <span className="money font-semibold">{formatUsd(line.subtotalUsd)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Pagos recibidos
              </p>
              <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
                {selected.payments.map((pay, i) => (
                  <li key={i} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span>
                      <Badge tone="neutral">{PAYMENT_METHOD_LABEL[pay.method]}</Badge>
                      {pay.reference && (
                        <span className="ml-2 text-ink-muted">Ref: {pay.reference}</span>
                      )}
                    </span>
                    <span className="money font-semibold">
                      {pay.currency === 'USD'
                        ? formatUsd(pay.amount)
                        : pay.currency === 'COP'
                          ? `COP ${pay.amount.toLocaleString('es-CO')}`
                          : formatVes(pay.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1 rounded-xl border border-line bg-paper/60 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-ink-muted">Total</span>
                <span className="money font-semibold">
                  {formatUsd(selected.totalUsd)} · {formatVes(selected.totalVes)}
                  {selected.totalCop !== undefined &&
                    ` · COP ${selected.totalCop.toLocaleString('es-CO')}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Vuelto entregado</span>
                <span className="money font-semibold">{describeBreakdown(selected.changeBreakdown)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Tasa aplicada</span>
                <span className="money">
                  {formatVes(selected.rateVesPerUsd)}
                  {selected.rateCopPerUsd && ` · COP ${selected.rateCopPerUsd.toLocaleString('es-CO')}`}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
