import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Printer,
  Receipt,
  RefreshCw,
  TrendingUp,
} from 'lucide-react'
import { db } from '@/lib/db'
import { fetchStandReport, type ApiReportResponse, type ReportPeriod } from '@/lib/apiSync'
import { getTodayRate } from '@/lib/rates'
import { DEFAULT_RATE_VES_PER_USD } from '@/domain/seed'
import { summarizeSales } from '@/lib/reports'
import { isToday, formatDateLong, formatTime, formatUsd, formatVes } from '@/lib/format'
import { syncNow } from '@/lib/sync'
import { useAuth } from '@/store/auth'
import { useConnectivity } from '@/store/connectivity'
import { useToast } from '@/store/toast'
import { PAYMENT_METHOD_LABEL } from '@/domain/types'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { Segmented } from '@/components/ui/Segmented'
import { StatCard } from '@/components/ui/StatCard'
import { SyncBadge } from '@/components/SyncBadge'
import { cn } from '@/lib/cn'

export function EntrepreneurReportPage() {
  const user = useAuth((state) => state.user)
  const token = useAuth((state) => state.token)
  const standId = user?.standId ?? ''

  const stand = useLiveQuery(() => (standId ? db.stands.get(standId) : undefined), [standId])
  const products =
    useLiveQuery(
      () => (standId ? db.products.where('standId').equals(standId).toArray() : []),
      [standId],
    ) ?? []
  const sales =
    useLiveQuery(
      () => (standId ? db.sales.where('standId').equals(standId).toArray() : []),
      [standId],
    ) ?? []

  const [rate, setRate] = useState(DEFAULT_RATE_VES_PER_USD)
  const [period, setPeriod] = useState<ReportPeriod>('day')
  const [apiReport, setApiReport] = useState<ApiReportResponse | null>(null)
  const [syncing, setSyncing] = useState(false)

  useEffect(() => {
    getTodayRate()
      .then((record) => setRate(record.rateVesPerUsd))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!standId || !token || !useConnectivity.getState().isOnline) {
      setApiReport(null)
      return
    }
    let active = true
    fetchStandReport(standId, period)
      .then((res) => {
        if (active) setApiReport(res)
      })
      .catch(() => {
        if (active) setApiReport(null)
      })
    return () => {
      active = false
    }
  }, [standId, token, period])

  const scoped = useMemo(() => {
    if (period === 'day') return sales.filter((sale) => isToday(sale.createdAt))
    const now = Date.now()
    const days = period === 'week' ? 7 : 30
    return sales.filter((sale) => sale.createdAt >= now - days * 86_400_000)
  }, [sales, period])

  const localSummary = useMemo(() => summarizeSales(scoped), [scoped])
  const summary = useMemo(() => {
    if (!apiReport) return localSummary
    const methodMap = new Map(apiReport.by_payment_method.map((m) => [m.method, m]))
    return {
      ...localSummary,
      count: apiReport.summary.sales_count,
      unitsSold: apiReport.summary.units_sold,
      totalUsd: Number(apiReport.summary.total_usd),
      totalVes: Number(apiReport.summary.total_bs),
      changeGivenUsd: Number(apiReport.summary.change_usd),
      changeGivenVes: Number(apiReport.summary.change_bs),
      byMethod: localSummary.byMethod.map((item) => {
        const remote = methodMap.get(item.method)
        return {
          ...item,
          count: remote ? remote.count : 0,
          grossUsd: remote ? Number(remote.amount_usd) : 0,
        }
      }),
      topProducts: apiReport.top_products.map((p) => ({
        productId: String(p.product_id),
        name: p.color_name ? `${p.product_name} (${p.color_name})` : p.product_name,
        quantity: p.units_sold,
        totalUsd: Number(p.total_usd),
      })),
    }
  }, [apiReport, localSummary])
  const recent = useMemo(
    () => [...scoped].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8),
    [scoped],
  )

  const maxMethod = Math.max(1, ...summary.byMethod.map((item) => item.grossUsd))
  const hasConflicts = summary.statuses.conflict > 0
  const hasPending = summary.statuses.pending + summary.statuses.syncing > 0

  const handleSync = async () => {
    setSyncing(true)
    const report = await syncNow()
    setSyncing(false)
    if (report.skipped) {
      useToast.getState().push({
        tone: 'warning',
        title: 'No hay conexión',
        description: 'Las ventas seguirán guardadas localmente.',
      })
    } else {
      useToast.getState().push({
        tone: report.conflicts > 0 ? 'warning' : 'success',
        title: 'Sincronización completada',
        description: `${report.pushed} enviada(s) · ${report.conflicts} conflicto(s).`,
      })
    }
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={stand?.name ?? 'Mi stand'}
        title={period === 'day' ? 'Reporte del día' : period === 'week' ? 'Reporte semanal' : 'Reporte mensual'}
        description={`${apiReport ? `${apiReport.range.from} al ${apiReport.range.to}` : formatDateLong()} · Tasa aplicada ${formatVes(rate)} / $1`}
        actions={
          <>
            <Segmented<ReportPeriod>
              ariaLabel="Periodo del reporte"
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'day', label: 'Día' },
                { value: 'week', label: 'Semana' },
                { value: 'month', label: 'Mes' },
              ]}
            />
            <Button
              variant="outline"
              icon={<Printer className="h-4 w-4" />}
              onClick={() => window.print()}
            >
              Imprimir
            </Button>
          </>
        }
      />

      {hasConflicts ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span className="flex-1">
            {summary.statuses.conflict} venta(s) con conflicto de stock al sincronizar. Revísalas
            antes del cierre.
          </span>
          <Button size="sm" variant="danger" loading={syncing} onClick={() => void handleSync()}>
            Reintentar
          </Button>
        </div>
      ) : hasPending ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-electric/25 bg-electric-soft px-4 py-3 text-sm text-electric">
          <RefreshCw className="h-5 w-5 shrink-0" />
          <span className="flex-1">
            {summary.statuses.pending + summary.statuses.syncing} venta(s) pendientes por subir.
          </span>
          <Button size="sm" variant="outline" loading={syncing} onClick={() => void handleSync()}>
            Sincronizar ahora
          </Button>
        </div>
      ) : (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-success/25 bg-success-soft px-4 py-3 text-sm text-success">
          <CheckCircle2 className="h-5 w-5" />
          Todo sincronizado. No hay ventas pendientes.
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Ventas netas"
          value={formatUsd(summary.totalUsd)}
          hint={
            apiReport
              ? `${formatVes(summary.totalVes)} · COP ${Number(apiReport.summary.total_cop).toLocaleString('es-CO')}`
              : formatVes(summary.totalVes)
          }
          icon={<TrendingUp className="h-4 w-4" />}
          tone="accent"
        />
        <StatCard
          label="Transacciones"
          value={summary.count}
          hint={`${summary.unitsSold} unidades vendidas`}
          icon={<Receipt className="h-4 w-4" />}
          tone="electric"
        />
        <StatCard
          label="Vuelto entregado"
          value={formatUsd(summary.changeGivenUsd)}
          hint={
            apiReport
              ? `${formatVes(summary.changeGivenVes)} · COP ${Number(apiReport.summary.change_cop).toLocaleString('es-CO')}`
              : formatVes(summary.changeGivenVes)
          }
          icon={<Boxes className="h-4 w-4" />}
          tone="warning"
        />
        <StatCard
          label="Sincronizadas"
          value={summary.statuses.synced}
          hint={`${summary.statuses.pending + summary.statuses.syncing} en cola`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="success"
        />
      </div>

      {period !== 'day' && apiReport?.daily_breakdown && apiReport.daily_breakdown.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Desglose por día" subtitle="Ventas agrupadas por fecha" />
          <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {apiReport.daily_breakdown.map((day) => (
              <div key={day.date} className="rounded-xl border border-line bg-paper/50 p-3 text-xs">
                <p className="font-semibold text-ink">{day.date}</p>
                <p className="money mt-1 text-sm font-semibold">{formatUsd(Number(day.total_usd))}</p>
                <p className="text-ink-muted">
                  {day.sales_count} ventas · {formatVes(Number(day.total_bs))}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Ingresos por método de pago" icon={<Receipt className="h-4 w-4" />} />
          <div className="space-y-3 p-4 sm:p-5">
            {summary.byMethod.map((item) => (
              <div key={item.method}>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{PAYMENT_METHOD_LABEL[item.method]}</span>
                  <span className="money font-semibold">{formatUsd(item.grossUsd)}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line/70">
                  <div
                    className={cn(
                      'h-full rounded-full',
                      item.method === 'efectivo'
                        ? 'bg-accent'
                        : item.method === 'pago_movil'
                          ? 'bg-electric'
                          : 'bg-success',
                    )}
                    style={{ width: `${Math.round((item.grossUsd / maxMethod) * 100)}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-ink-muted">{item.count} pago(s) registrados</p>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Desglose por moneda" icon={<TrendingUp className="h-4 w-4" />} />
          <div className="grid grid-cols-2 gap-3 p-4 sm:p-5">
            {summary.byCurrency.map((item) => (
              <div key={item.currency} className="rounded-xl border border-line bg-paper/50 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  {item.currency === 'USD' ? 'Dólares' : 'Bolívares'}
                </p>
                <p className="money mt-1 font-display text-xl font-semibold">
                  {item.currency === 'USD' ? formatUsd(item.gross) : formatVes(item.gross)}
                </p>
                <p className="mt-1 text-[11px] text-ink-muted">{item.payments} pago(s)</p>
              </div>
            ))}
          </div>
          <div className="border-t border-line px-4 py-3 text-xs text-ink-muted sm:px-5">
            Estado: {summary.statuses.synced} sincronizadas · {summary.statuses.pending +
              summary.statuses.syncing}{' '}
            en cola · {summary.statuses.conflict} con conflicto
          </div>
        </Card>
      </div>

      {period !== 'day' && apiReport?.daily_breakdown && apiReport.daily_breakdown.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Desglose por día" subtitle="Ventas agrupadas por fecha" />
          <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {apiReport.daily_breakdown.map((day) => (
              <div key={day.date} className="rounded-xl border border-line bg-paper/50 p-3 text-xs">
                <p className="font-semibold text-ink">{day.date}</p>
                <p className="money mt-1 text-sm font-semibold">{formatUsd(Number(day.total_usd))}</p>
                <p className="text-ink-muted">
                  {day.sales_count} ventas · {formatVes(Number(day.total_bs))}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Productos más vendidos" icon={<TrendingUp className="h-4 w-4" />} />
          {summary.topProducts.length === 0 ? (
            <div className="p-4">
              <EmptyState className="border-0 bg-transparent py-6" title="Sin ventas en el rango" />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {summary.topProducts.slice(0, 6).map((product, index) => (
                <li key={product.productId} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-paper text-xs font-bold text-ink-soft">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{product.name}</span>
                  <span className="text-xs text-ink-muted">{product.quantity} u.</span>
                  <span className="money text-sm font-semibold">{formatUsd(product.totalUsd)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Últimas ventas" icon={<Receipt className="h-4 w-4" />} />
          {recent.length === 0 ? (
            <div className="p-4">
              <EmptyState className="border-0 bg-transparent py-6" title="Aún no hay ventas" />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((sale) => (
                <li key={sale.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                  <span className="money text-xs text-ink-muted">{formatTime(sale.createdAt)}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {sale.lines.map((line) => `${line.quantity}× ${line.name}`).join(', ')}
                  </span>
                  <span className="money text-sm font-semibold">{formatUsd(sale.totalUsd)}</span>
                  <SyncBadge status={sale.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Inventario al cierre"
          subtitle={`${products.length} productos · valor ${formatUsd(
            products.reduce((sum, product) => sum + product.stock * product.priceUsd, 0),
          )}`}
          icon={<Boxes className="h-4 w-4" />}
        />
        <div className="grid gap-2 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
          {products
            .slice()
            .sort((a, b) => a.stock - b.stock)
            .map((product) => (
              <div
                key={product.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2"
              >
                <span className="min-w-0 truncate text-sm">
                  {product.emoji} {product.name}
                </span>
                <span
                  className={cn(
                    'money shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold',
                    product.stock <= 0
                      ? 'bg-danger-soft text-danger'
                      : product.stock <= product.lowStockThreshold
                        ? 'bg-warning-soft text-warning'
                        : 'bg-success-soft text-success',
                  )}
                >
                  {product.stock}
                </span>
              </div>
            ))}
        </div>
      </Card>
    </div>
  )
}
