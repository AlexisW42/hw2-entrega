import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  Printer,
  Receipt,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react'
import { db } from '@/lib/db'
import { fetchGeneralReport, type ApiReportResponse, type ReportPeriod } from '@/lib/apiSync'
import { summarizeSales } from '@/lib/reports'
import { formatDateLong, formatUsd, formatVes, isToday } from '@/lib/format'
import { round2 } from '@/lib/currency'
import { syncNow } from '@/lib/sync'
import { useAuth } from '@/store/auth'
import { useConnectivity } from '@/store/connectivity'
import { useToast } from '@/store/toast'
import { PAYMENT_METHOD_LABEL } from '@/domain/types'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Card, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { Segmented } from '@/components/ui/Segmented'
import { StatCard } from '@/components/ui/StatCard'
import { cn } from '@/lib/cn'

export function OrganizerReportPage() {
  const token = useAuth((state) => state.token)
  const stands = useLiveQuery(() => db.stands.toArray(), []) ?? []
  const sales = useLiveQuery(() => db.sales.toArray(), []) ?? []
  const products = useLiveQuery(() => db.products.toArray(), []) ?? []
  const [period, setPeriod] = useState<ReportPeriod>('day')
  const [apiReport, setApiReport] = useState<ApiReportResponse | null>(null)
  const [syncing, setSyncing] = useState(false)

  useEffect(() => {
    if (!token || !useConnectivity.getState().isOnline) {
      setApiReport(null)
      return
    }
    let active = true
    fetchGeneralReport(period)
      .then((res) => {
        if (active) setApiReport(res)
      })
      .catch(() => {
        if (active) setApiReport(null)
      })
    return () => {
      active = false
    }
  }, [token, period])

  const scopedSales = useMemo(() => {
    if (period === 'day') return sales.filter((sale) => isToday(sale.createdAt))
    const now = Date.now()
    const days = period === 'week' ? 7 : 30
    return sales.filter((sale) => sale.createdAt >= now - days * 86_400_000)
  }, [sales, period])

  const localTotal = useMemo(() => summarizeSales(scopedSales), [scopedSales])
  const total = useMemo(() => {
    if (!apiReport) return localTotal
    const methodMap = new Map(apiReport.by_payment_method.map((m) => [m.method, m]))
    return {
      ...localTotal,
      count: apiReport.summary.sales_count,
      unitsSold: apiReport.summary.units_sold,
      totalUsd: Number(apiReport.summary.total_usd),
      totalVes: Number(apiReport.summary.total_bs),
      changeGivenUsd: Number(apiReport.summary.change_usd),
      changeGivenVes: Number(apiReport.summary.change_bs),
      byMethod: localTotal.byMethod.map((item) => {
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
  }, [apiReport, localTotal])

  const perStand = useMemo(() => {
    const apiStandMap = new Map(
      (apiReport?.by_stand ?? []).map((row) => [String(row.stand_id), row]),
    )
    const max = Math.max(
      1,
      ...stands.map((stand) => {
        const remote = apiStandMap.get(stand.id)
        if (remote) return Number(remote.total_usd)
        return round2(
          scopedSales
            .filter((sale) => sale.standId === stand.id)
            .reduce((sum, sale) => sum + sale.totalUsd, 0),
        )
      }),
    )
    return stands.map((stand) => {
      const localSummary = summarizeSales(scopedSales.filter((sale) => sale.standId === stand.id))
      const remote = apiStandMap.get(stand.id)
      const summary = remote
        ? {
            ...localSummary,
            count: remote.sales_count,
            unitsSold: remote.units_sold,
            totalUsd: Number(remote.total_usd),
            totalVes: Number(remote.total_bs),
          }
        : localSummary
      const standProducts = products.filter((product) => product.standId === stand.id)
      const low = standProducts.filter(
        (product) => product.active && product.stock <= product.lowStockThreshold,
      ).length
      const value = standProducts.reduce(
        (sum, product) => sum + product.stock * product.priceUsd,
        0,
      )
      return {
        stand,
        summary,
        low,
        value,
        avg: summary.count > 0 ? summary.totalUsd / summary.count : 0,
        share: summary.totalUsd / max,
      }
    })
  }, [stands, scopedSales, products, apiReport])

  const maxMethod = Math.max(1, ...total.byMethod.map((item) => item.grossUsd))

  const handleSync = async () => {
    setSyncing(true)
    const report = await syncNow()
    setSyncing(false)
    useToast.getState().push({
      tone: report.conflicts > 0 ? 'warning' : report.skipped ? 'warning' : 'success',
      title: report.skipped ? 'Sin conexión' : 'Sincronización completada',
      description: report.skipped
        ? 'No se pudieron subir ventas en este momento.'
        : `${report.pushed} enviada(s) · ${report.conflicts} conflicto(s).`,
    })
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow="Consolidado"
        title="Reporte general de la feria"
        description={`${apiReport ? `${apiReport.range.from} al ${apiReport.range.to}` : formatDateLong()} · ${stands.length} stands · ${total.count} ventas`}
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
            <Button
              variant="dark"
              loading={syncing}
              icon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void handleSync()}
            >
              Sincronizar
            </Button>
          </>
        }
      />

      {total.statuses.conflict > 0 && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger">
          <AlertTriangle className="h-5 w-5" />
          {total.statuses.conflict} venta(s) con conflicto de stock pendientes de resolución.
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Ventas netas feria"
          value={formatUsd(total.totalUsd)}
          hint={
            apiReport
              ? `${formatVes(total.totalVes)} · COP ${Number(apiReport.summary.total_cop).toLocaleString('es-CO')}`
              : formatVes(total.totalVes)
          }
          icon={<TrendingUp className="h-4 w-4" />}
          tone="accent"
        />
        <StatCard
          label="Transacciones"
          value={total.count}
          hint={`Ticket promedio ${formatUsd(total.count ? total.totalUsd / total.count : 0)}`}
          icon={<Receipt className="h-4 w-4" />}
          tone="electric"
        />
        <StatCard
          label="Unidades vendidas"
          value={total.unitsSold}
          hint={`${total.statuses.synced} ventas sincronizadas`}
          icon={<Users className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Vuelto entregado"
          value={formatUsd(total.changeGivenUsd)}
          hint={
            apiReport
              ? `${formatVes(total.changeGivenVes)} · COP ${Number(apiReport.summary.change_cop).toLocaleString('es-CO')}`
              : formatVes(total.changeGivenVes)
          }
          icon={<Boxes className="h-4 w-4" />}
          tone="warning"
        />
      </div>

      {period !== 'day' && apiReport?.daily_breakdown && apiReport.daily_breakdown.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Desglose por día" subtitle="Ventas consolidadas por fecha" />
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

      <Card className="mt-4">
        <CardHeader
          title="Comparativa por stand"
          subtitle="Ventas netas, ticket promedio y control de cierre"
          icon={<BarChart3 className="h-4 w-4" />}
        />
        {total.count === 0 ? (
          <div className="p-4">
            <EmptyState
              className="border-0 bg-transparent py-10"
              icon={<BarChart3 className="h-6 w-6" />}
              title="Sin ventas registradas hoy"
              description="Cuando los stands empiecen a vender, verás el consolidado aquí."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.1em] text-ink-muted">
                  <th className="px-4 py-2.5 font-semibold sm:px-5">Stand</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Ventas ($)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Ventas (Bs)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Trans.</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Ticket prom.</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Bajo stock</th>
                  <th className="px-4 py-2.5 text-right font-semibold sm:px-5">Cierre</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {perStand.map(({ stand, summary, low, avg }) => (
                  <tr key={stand.id} className="align-middle">
                    <td className="px-4 py-3 sm:px-5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="grid h-8 w-8 place-items-center rounded-lg text-base"
                          style={{ backgroundColor: `${stand.accent}1a` }}
                        >
                          {stand.emoji}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{stand.name}</p>
                          <div className="mt-1 h-1 w-28 overflow-hidden rounded-full bg-line/70">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.max(2, Math.round((summary.totalUsd / Math.max(1, total.totalUsd)) * 100))}%`,
                                backgroundColor: stand.accent,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="money px-3 py-3 text-right font-semibold">
                      {formatUsd(summary.totalUsd)}
                    </td>
                    <td className="money px-3 py-3 text-right text-ink-muted">
                      {formatVes(summary.totalVes)}
                    </td>
                    <td className="money px-3 py-3 text-right">{summary.count}</td>
                    <td className="money px-3 py-3 text-right">{formatUsd(avg)}</td>
                    <td className="px-3 py-3 text-right">
                      {low > 0 ? (
                        <Badge tone="warning">{low}</Badge>
                      ) : (
                        <span className="text-ink-muted">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right sm:px-5">
                      {summary.statuses.conflict > 0 ? (
                        <Badge tone="danger" dot>
                          Conflicto
                        </Badge>
                      ) : summary.statuses.pending + summary.statuses.syncing > 0 ? (
                        <Badge tone="electric" dot>
                          En cola
                        </Badge>
                      ) : (
                        <Badge tone="success" dot>
                          Al día
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-ink/10 bg-paper/60 font-semibold">
                  <td className="px-4 py-3 sm:px-5">Total feria</td>
                  <td className="money px-3 py-3 text-right">{formatUsd(total.totalUsd)}</td>
                  <td className="money px-3 py-3 text-right">{formatVes(total.totalVes)}</td>
                  <td className="money px-3 py-3 text-right">{total.count}</td>
                  <td className="money px-3 py-3 text-right">
                    {formatUsd(total.count ? total.totalUsd / total.count : 0)}
                  </td>
                  <td className="px-3 py-3 text-right">
                    {perStand.reduce((sum, item) => sum + item.low, 0)}
                  </td>
                  <td className="px-4 py-3 text-right sm:px-5">{total.statuses.synced} al día</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Ingresos por método de pago" icon={<Receipt className="h-4 w-4" />} />
          <div className="space-y-3 p-4 sm:p-5">
            {total.byMethod.map((item) => (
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
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Control de cierres y sincronización" icon={<RefreshCw className="h-4 w-4" />} />
          <div className="p-4 sm:p-5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-success/20 bg-success-soft p-3">
                <p className="money font-display text-2xl font-semibold text-success">
                  {total.statuses.synced}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-success">Sincronizadas</p>
              </div>
              <div className="rounded-xl border border-electric/20 bg-electric-soft p-3">
                <p className="money font-display text-2xl font-semibold text-electric">
                  {total.statuses.pending + total.statuses.syncing}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-electric">En cola</p>
              </div>
              <div className="rounded-xl border border-danger/20 bg-danger-soft p-3">
                <p className="money font-display text-2xl font-semibold text-danger">
                  {total.statuses.conflict}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-danger">Conflictos</p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-ink-muted">
              Cada venta conserva marca de tiempo, vendedor, tasa aplicada, método de pago y estado
              de sincronización para auditoría.
            </p>
          </div>
        </Card>
      </div>

      <p className="mt-6 text-center text-xs text-ink-muted">
        Reporte consolidado generado localmente · Industrial Week · HelloWorld Cup 2
      </p>
    </div>
  )
}
