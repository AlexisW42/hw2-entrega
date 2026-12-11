import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Store,
  TrendingUp,
  Users,
} from 'lucide-react'
import { db } from '@/lib/db'
import { getTodayRate, setTodayRate, syncTodayRateFromBcv } from '@/lib/rates'
import { DEFAULT_RATE_VES_PER_USD } from '@/domain/seed'
import { summarizeSales } from '@/lib/reports'
import { formatDateLong, formatTime, formatUsd, formatVes, isToday } from '@/lib/format'
import { syncNow } from '@/lib/sync'
import { useAuth } from '@/store/auth'
import { useConnectivity } from '@/store/connectivity'
import { useToast } from '@/store/toast'
import { round2 } from '@/lib/currency'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Card, CardHeader } from '@/components/ui/Card'
import { Field, Input } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard } from '@/components/ui/StatCard'

export function OrganizerOverviewPage() {
  const user = useAuth((state) => state.user)
  const stands = useLiveQuery(() => db.stands.toArray(), []) ?? []
  const sales = useLiveQuery(() => db.sales.toArray(), []) ?? []

  const [rate, setRate] = useState(DEFAULT_RATE_VES_PER_USD)
  const [rateCop, setRateCop] = useState(4200)
  const [rateMeta, setRateMeta] = useState<{ by: string; at: number } | null>(null)
  const [rateOpen, setRateOpen] = useState(false)
  const [rateInput, setRateInput] = useState('')
  const [rateCopInput, setRateCopInput] = useState('')
  const [syncingRate, setSyncingRate] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const loadRate = () => {
    getTodayRate()
      .then((record) => {
        setRate(record.rateVesPerUsd)
        if (record.rateCopPerUsd) setRateCop(record.rateCopPerUsd)
        setRateMeta({ by: record.updatedBy, at: record.updatedAt })
      })
      .catch(() => undefined)
  }

  useEffect(() => {
    loadRate()
  }, [])

  const todaySales = useMemo(() => sales.filter((sale) => isToday(sale.createdAt)), [sales])
  const total = useMemo(() => summarizeSales(todaySales), [todaySales])
  const conflicts = todaySales.filter((sale) => sale.status === 'conflict')

  const perStand = useMemo(() => {
    const max = Math.max(
      1,
      ...stands.map((stand) =>
        round2(
          todaySales
            .filter((sale) => sale.standId === stand.id)
            .reduce((sum, sale) => sum + sale.totalUsd, 0),
        ),
      ),
    )
    return stands.map((stand) => {
      const summary = summarizeSales(todaySales.filter((sale) => sale.standId === stand.id))
      return { stand, summary, share: summary.totalUsd / max }
    })
  }, [stands, todaySales])

  const pending = total.statuses.pending + total.statuses.syncing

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

  const saveRate = async () => {
    const value = Number(rateInput.replace(',', '.'))
    const copValue = rateCopInput.trim() ? Number(rateCopInput.replace(',', '.')) : undefined
    if (!Number.isFinite(value) || value <= 0) {
      useToast.getState().push({ tone: 'warning', title: 'Tasa Bs inválida' })
      return
    }
    if (copValue !== undefined && (!Number.isFinite(copValue) || copValue <= 0)) {
      useToast.getState().push({ tone: 'warning', title: 'Tasa COP inválida' })
      return
    }
    const record = await setTodayRate(round2(value), user?.name ?? 'Organizador', copValue)
    setRate(record.rateVesPerUsd)
    if (record.rateCopPerUsd) setRateCop(record.rateCopPerUsd)
    setRateMeta({ by: record.updatedBy, at: record.updatedAt })
    setRateOpen(false)
    useToast.getState().push({ tone: 'success', title: 'Tasa actualizada', description: formatVes(record.rateVesPerUsd) })
  }

  const handleSyncBcvRate = async (target: 'all' | 'bs' | 'cop' = 'all') => {
    setSyncingRate(true)
    try {
      const record = await syncTodayRateFromBcv(target)
      setRate(record.rateVesPerUsd)
      setRateInput(String(record.rateVesPerUsd))
      if (record.rateCopPerUsd) {
        setRateCop(record.rateCopPerUsd)
        setRateCopInput(String(record.rateCopPerUsd))
      }
      setRateMeta({ by: record.updatedBy, at: record.updatedAt })
      const label =
        target === 'bs'
          ? `Tasa USD → Bs: ${formatVes(record.rateVesPerUsd)}`
          : target === 'cop'
            ? `Tasa USD → COP: ${record.rateCopPerUsd ?? rateCop}`
            : `${formatVes(record.rateVesPerUsd)} · COP ${record.rateCopPerUsd ?? rateCop}`
      useToast.getState().push({
        tone: 'success',
        title: 'Tasas sincronizadas',
        description: label,
      })
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'No se pudo sincronizar la tasa',
        description: err instanceof Error ? err.message : undefined,
      })
    } finally {
      setSyncingRate(false)
    }
  }

  const resolveConflict = async (saleId: string) => {
    await db.sales.update(saleId, { status: 'synced', syncedAt: Date.now(), lastError: undefined })
    await useConnectivity.getState().refreshCounts()
    useToast.getState().push({ tone: 'info', title: 'Venta marcada como resuelta' })
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow="Industrial Week"
        title="Panel del organizador"
        description={`${formatDateLong()} · Visión consolidada de la feria`}
        actions={
          <>
            <Link to="/feria" target="_blank" rel="noopener noreferrer">
              <Button variant="outline" icon={<ExternalLink className="h-4 w-4" />}>
                Catálogo público
              </Button>
            </Link>
            <Button
              variant="outline"
              loading={syncingRate}
              icon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void handleSyncBcvRate('all')}
            >
              Sincronizar tasas
            </Button>
            <Button
              variant="outline"
              icon={<ArrowLeftRight className="h-4 w-4" />}
              onClick={() => {
                setRateInput(rate.toFixed(2))
                setRateCopInput(rateCop.toFixed(2))
                setRateOpen(true)
              }}
            >
              Tasa del día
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

      {conflicts.length > 0 && (
        <div className="mt-4 rounded-xl border border-danger/25 bg-danger-soft p-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-danger">
            <AlertTriangle className="h-4 w-4" />
            {conflicts.length} venta(s) con conflicto de stock
          </div>
          <ul className="mt-2 space-y-1.5">
            {conflicts.slice(0, 3).map((sale) => {
              const stand = stands.find((item) => item.id === sale.standId)
              return (
                <li
                  key={sale.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg bg-surface/70 px-3 py-2 text-xs text-ink-soft"
                >
                  <span className="font-semibold">{stand?.name ?? sale.standId}</span>
                  <span className="money">{formatTime(sale.createdAt)}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-muted">{sale.lastError}</span>
                  <button
                    type="button"
                    onClick={() => void resolveConflict(sale.id)}
                    className="rounded-md bg-danger px-2 py-1 font-semibold text-white"
                  >
                    Marcar resuelta
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Stands activos"
          value={stands.length}
          hint={`${perStand.filter((item) => item.summary.count > 0).length} con ventas hoy`}
          icon={<Store className="h-4 w-4" />}
          tone="electric"
        />
        <StatCard
          label="Ventas de la feria"
          value={formatUsd(total.totalUsd)}
          hint={formatVes(total.totalVes)}
          icon={<TrendingUp className="h-4 w-4" />}
          tone="accent"
        />
        <StatCard
          label="Transacciones"
          value={total.count}
          hint={`${total.unitsSold} unidades`}
          icon={<Users className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Por sincronizar"
          value={pending}
          hint={`${total.statuses.conflict} conflictos`}
          icon={<RefreshCw className="h-4 w-4" />}
          tone={pending + total.statuses.conflict > 0 ? 'warning' : 'success'}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader
            title="Desempeño por stand"
            subtitle="Ventas netas de hoy y estado de sincronización"
            icon={<BarChart3 className="h-4 w-4" />}
            action={
              <Link to="/o/reportes">
                <Button variant="ghost" size="sm">
                  Reporte general
                </Button>
              </Link>
            }
          />
          <div className="divide-y divide-line">
            {perStand.map(({ stand, summary, share }) => (
              <div key={stand.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <span
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg"
                  style={{ backgroundColor: `${stand.accent}1a` }}
                >
                  {stand.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold">{stand.name}</p>
                    {summary.statuses.conflict > 0 ? (
                      <Badge tone="danger">Conflicto</Badge>
                    ) : summary.statuses.pending + summary.statuses.syncing > 0 ? (
                      <Badge tone="electric">En cola</Badge>
                    ) : (
                      <Badge tone="success" dot>
                        Al día
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1.5 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-line/70">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(2, Math.round(share * 100))}%`,
                        backgroundColor: stand.accent,
                      }}
                    />
                  </div>
                </div>
                <div className="text-right">
                  <p className="money text-sm font-semibold">{formatUsd(summary.totalUsd)}</p>
                  <p className="text-[11px] text-ink-muted">{summary.count} ventas</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Tasa del día"
              subtitle="Aplicable a todas las operaciones"
              icon={<ArrowLeftRight className="h-4 w-4" />}
            />
            <div className="p-4 sm:p-5">
              <p className="money font-display text-3xl font-semibold">{formatVes(rate)}</p>
              <p className="mt-1 text-xs text-ink-muted">por cada $1,00</p>
              {rateMeta && (
                <p className="mt-2 text-[11px] text-ink-muted">
                  Actualizada por {rateMeta.by} · {formatTime(rateMeta.at)}
                </p>
              )}
              <Button
                variant="outline"
                fullWidth
                className="mt-3"
                onClick={() => {
                  setRateInput(rate.toFixed(2))
                  setRateOpen(true)
                }}
              >
                Actualizar tasa
              </Button>
            </div>
          </Card>

          <Card>
            <CardHeader title="Cierre de jornada" icon={<CheckCircle2 className="h-4 w-4" />} />
            <div className="space-y-2 p-4 text-sm sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Ventas sincronizadas</span>
                <span className="money font-semibold text-success">{total.statuses.synced}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">En cola</span>
                <span className="money font-semibold text-electric">{pending}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Con conflicto</span>
                <span className="money font-semibold text-danger">{total.statuses.conflict}</span>
              </div>
              <p className="border-t border-line pt-2 text-[11px] leading-relaxed text-ink-muted">
                Cierra la jornada cuando no queden ventas en cola ni conflictos abiertos.
              </p>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={rateOpen}
        onClose={() => setRateOpen(false)}
        title="Actualizar tasa del día"
        description="Se aplicará a las nuevas ventas y referencia de precios en bolívares."
        footer={
          <>
            <Button
              variant="outline"
              className="mr-auto"
              loading={syncingRate}
              onClick={() => void handleSyncBcvRate('all')}
            >
              Sincronizar ambas
            </Button>
            <Button variant="ghost" onClick={() => setRateOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void saveRate()}>Guardar tasa</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Field label="Bolívares por dólar (Bs / $1)" htmlFor="rate-input">
                <div className="relative">
                  <Input
                    id="rate-input"
                    inputMode="decimal"
                    value={rateInput}
                    onChange={(event) => setRateInput(event.target.value)}
                    className="pr-10"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-muted">
                    Bs
                  </span>
                </div>
              </Field>
              <Button
                type="button"
                variant="soft"
                size="sm"
                fullWidth
                loading={syncingRate}
                icon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void handleSyncBcvRate('bs')}
              >
                Sincronizar $ → Bs
              </Button>
            </div>
            <div className="space-y-1.5">
              <Field label="Pesos por dólar (COP / $1)" htmlFor="rate-cop-input">
                <div className="relative">
                  <Input
                    id="rate-cop-input"
                    inputMode="decimal"
                    value={rateCopInput}
                    onChange={(event) => setRateCopInput(event.target.value)}
                    placeholder={String(rateCop)}
                    className="pr-12"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-muted">
                    COP
                  </span>
                </div>
              </Field>
              <Button
                type="button"
                variant="soft"
                size="sm"
                fullWidth
                loading={syncingRate}
                icon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void handleSyncBcvRate('cop')}
              >
                Sincronizar $ → COP
              </Button>
            </div>
          </div>
          <div className="rounded-xl border border-line bg-paper/60 px-3.5 py-3 text-sm">
            <p className="text-ink-muted">Referencia rápida</p>
            <p className="mt-1">
              $1,00 = <span className="money font-semibold">{formatVes(Number(rateInput.replace(',', '.')) || 0)}</span>
            </p>
            <p>
              $10,00 ={' '}
              <span className="money font-semibold">
                {formatVes(round2((Number(rateInput.replace(',', '.')) || 0) * 10))}
              </span>
            </p>
          </div>
        </div>
      </Modal>
    </div>
  )
}
