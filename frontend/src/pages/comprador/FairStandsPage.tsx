import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, MapPin, Sparkles } from 'lucide-react'
import { hydrateFromServer } from '@/lib/apiSync'
import { db } from '@/lib/db'
import { formatDateLong, formatMoney } from '@/lib/format'
import { useConnectivity } from '@/store/connectivity'
import { PublicHeader } from '@/components/layout/PublicHeader'

export function FairStandsPage() {
  const stands = useLiveQuery(() => db.stands.toArray(), []) ?? []
  const products = useLiveQuery(() => db.products.toArray(), []) ?? []

  useEffect(() => {
    if (useConnectivity.getState().isOnline) {
      void hydrateFromServer()
    }
  }, [])

  return (
    <div className="min-h-dvh">
      <PublicHeader subtitle={formatDateLong()} />

      <main className="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6">
        <section className="relative overflow-hidden rounded-3xl border border-line bg-ink p-6 text-paper sm:p-9">
          <div className="pointer-events-none absolute inset-0 surface-grid opacity-[0.12]" />
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-accent/30 blur-3xl" />
          <div className="relative">
            <p className="inline-flex items-center gap-2 rounded-full border border-paper/15 bg-paper/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
              <Sparkles className="h-3.5 w-3.5" /> Catálogo de la feria
            </p>
            <h1 className="mt-4 max-w-xl font-display text-3xl font-semibold leading-tight sm:text-4xl">
              Descubre qué venden los stands de la Industrial Week.
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-paper/70">
              Consulta disponibilidad y precios de referencia en bolívares y dólares. La compra se
              realiza directamente en cada stand.
            </p>
            <p className="mt-5 inline-flex items-center gap-2 text-xs text-paper/60">
              <MapPin className="h-4 w-4 text-accent" /> Hall principal · {stands.length} stands
              activos
            </p>
          </div>
        </section>

        <div className="mt-7 grid gap-4 sm:grid-cols-2">
          {stands.map((stand) => {
            const standProducts = products.filter(
              (product) => product.standId === stand.id && product.active,
            )
            const available = standProducts.filter((product) => product.stock > 0)
            const fromPrice = available.length
              ? Math.min(...available.map((product) => product.priceUsd))
              : null

            return (
              <Link
                key={stand.id}
                to={`/stand/${stand.qrCode}`}
                className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lift"
              >
                <div
                  className="flex items-center gap-4 p-5"
                  style={{ background: `linear-gradient(120deg, ${stand.accent}14, transparent)` }}
                >
                  <span
                    className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-surface text-2xl shadow-soft"
                    aria-hidden="true"
                  >
                    {stand.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                      {stand.category}
                    </p>
                    <h2 className="font-display text-xl font-semibold leading-tight">{stand.name}</h2>
                    <p className="mt-0.5 truncate text-xs text-ink-muted">{stand.tagline}</p>
                  </div>
                </div>

                <div className="mt-auto flex items-center justify-between gap-3 border-t border-line px-5 py-3.5">
                  <div className="text-xs text-ink-muted">
                    <span className="font-semibold text-ink">{available.length}</span> disponibles
                    {fromPrice !== null && (
                      <>
                        {' · '}
                        desde{' '}
                        <span className="money font-semibold text-ink">
                          {formatMoney(fromPrice, 'USD')}
                        </span>
                      </>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-accent">
                    Ver catálogo
                    <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>

        <p className="mt-8 text-center text-xs text-ink-muted">
          Los precios son de referencia y pueden variar según la tasa del día del stand.
        </p>
      </main>
    </div>
  )
}
