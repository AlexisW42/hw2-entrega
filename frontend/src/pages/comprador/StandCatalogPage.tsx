import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Clock, Info } from 'lucide-react'
import { db } from '@/lib/db'
import { getTodayRate } from '@/lib/rates'
import { DEFAULT_RATE_VES_PER_USD } from '@/domain/seed'
import { formatUsd, formatVes } from '@/lib/format'
import { round2 } from '@/lib/currency'
import { PublicHeader } from '@/components/layout/PublicHeader'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { Spinner } from '@/components/ui/Spinner'

export function StandCatalogPage() {
  const { qrCode } = useParams<{ qrCode: string }>()
  const [rate, setRate] = useState<number>(DEFAULT_RATE_VES_PER_USD)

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
      .then((record) => setRate(record.rateVesPerUsd))
      .catch(() => undefined)
  }, [])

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

  const list = products ?? []
  const availableCount = list.filter((product) => product.stock > 0).length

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
                className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-surface text-3xl shadow-soft"
                aria-hidden="true"
              >
                {stand.emoji}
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
                <span className="money font-semibold text-ink">{formatVes(rate)}</span> / $1
              </span>
            </div>
          </div>
        </section>

        <div className="mt-7 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">Productos</h2>
          <span className="text-xs text-ink-muted">Atendido por {stand.ownerName}</span>
        </div>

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
              return (
                <article
                  key={product.id}
                  className="card flex flex-col overflow-hidden p-4"
                  aria-disabled={soldOut}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-paper text-xl">
                      {product.emoji}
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
                  <h3 className="mt-3 font-display text-base font-semibold leading-tight">
                    {product.name}
                  </h3>
                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                    {product.description}
                  </p>
                  <div className="mt-auto pt-3">
                    <p className="money font-display text-lg font-semibold">{formatUsd(product.priceUsd)}</p>
                    <p className="money text-xs text-ink-muted">{formatVes(priceVes)}</p>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        <p className="mt-8 flex items-start gap-2 rounded-xl border border-line bg-surface/70 p-3.5 text-xs leading-relaxed text-ink-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-electric" />
          Precios de referencia mostrados según la tasa del día. La disponibilidad puede cambiar
          durante la jornada; confirma en el stand antes de pagar.
        </p>
      </main>
    </div>
  )
}
