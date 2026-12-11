import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Printer, Receipt as ReceiptIcon, Store } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import type { ApiSale } from '@/lib/apiSync'
import { formatDateTime, formatUsd, formatVes } from '@/lib/format'
import { PAYMENT_METHOD_LABEL } from '@/domain/types'
import { PublicHeader } from '@/components/layout/PublicHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Spinner } from '@/components/ui/Spinner'

export function ReceiptPage() {
  const { token } = useParams<{ token: string }>()
  const [sale, setSale] = useState<ApiSale | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!token) {
      setError(true)
      setLoading(false)
      return
    }
    setLoading(true)
    apiFetch<ApiSale>(`/api/receipts/${encodeURIComponent(token)}`, { skipAuth: true })
      .then((res) => {
        setSale(res)
        setError(false)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [token])

  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner className="h-6 w-6 text-accent" />
      </div>
    )
  }

  if (error || !sale) {
    return (
      <div className="min-h-dvh">
        <PublicHeader subtitle="Recibo de compra" />
        <div className="mx-auto max-w-md px-4 py-16">
          <EmptyState
            icon={<ReceiptIcon className="h-6 w-6" />}
            title="Recibo no encontrado"
            description="El enlace puede haber expirado o ser incorrecto."
            action={
              <Link to="/feria">
                <Button variant="dark" icon={<ArrowLeft className="h-4 w-4" />}>
                  Ir al catálogo
                </Button>
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  const totalUsd = Number(sale.total_usd)
  const totalBs = Number(sale.total_bs)
  const totalCop = sale.total_cop ? Number(sale.total_cop) : 0
  const changeUsd = Number(sale.change_usd)
  const changeBs = Number(sale.change_bs)
  const changeCop = sale.change_cop ? Number(sale.change_cop) : 0

  return (
    <div className="min-h-dvh pb-14">
      <PublicHeader subtitle="Comprobante de venta" />

      <main className="mx-auto max-w-lg px-4 pt-6">
        <div className="mb-4 flex items-center justify-between print:hidden">
          {sale.stand?.slug ? (
            <Link
              to={`/stand/${sale.stand.slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" /> Volver a {sale.stand.name}
            </Link>
          ) : (
            <span />
          )}
          <Button
            variant="dark"
            size="sm"
            icon={<Printer className="h-4 w-4" />}
            onClick={() => window.print()}
          >
            Imprimir recibo
          </Button>
        </div>

        <article className="card overflow-hidden p-6">
          <div className="flex items-start justify-between gap-3 border-b border-dashed border-line pb-4">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-paper text-accent">
                <Store className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  {sale.stand?.category ?? 'Feria IW'}
                </p>
                <h1 className="font-display text-xl font-semibold">
                  {sale.stand?.name ?? `Stand #${sale.stand_id}`}
                </h1>
              </div>
            </div>
            <Badge tone="success">Pagado</Badge>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-ink-muted">
            <div>
              <p>Comprobante</p>
              <p className="font-mono font-semibold text-ink">#{sale.id}</p>
            </div>
            <div className="text-right">
              <p>Fecha</p>
              <p className="font-semibold text-ink">{formatDateTime(new Date(sale.sold_at).getTime())}</p>
            </div>
            {sale.user?.name && (
              <div>
                <p>Atendido por</p>
                <p className="font-semibold text-ink">{sale.user.name}</p>
              </div>
            )}
            <div className="text-right">
              <p>Tasa aplicada</p>
              <p className="money font-semibold text-ink">
                {formatVes(Number(sale.exchange_rate))}
                {sale.exchange_rate_cop &&
                  ` · COP ${Number(sale.exchange_rate_cop).toLocaleString('es-CO')}`}
              </p>
            </div>
          </div>

          <div className="mt-5 border-t border-dashed border-line pt-4">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Detalle
            </p>
            <ul className="space-y-2">
              {sale.items.map((item, idx) => (
                <li key={idx} className="flex items-start justify-between gap-2 text-sm">
                  <div>
                    <p className="font-medium">
                      {item.quantity}× {item.product_name}
                      {item.color_name ? ` (${item.color_name})` : ''}
                    </p>
                    <p className="money text-xs text-ink-muted">
                      {formatUsd(Number(item.unit_price_usd))} c/u
                    </p>
                  </div>
                  <span className="money font-semibold">{formatUsd(Number(item.subtotal_usd))}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-5 border-t border-dashed border-line pt-4">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Pagos
            </p>
            <ul className="space-y-1.5 text-xs">
              {sale.payments.map((pay, idx) => (
                <li key={idx} className="flex items-center justify-between">
                  <span>
                    {PAYMENT_METHOD_LABEL[pay.method]}
                    {pay.reference && <span className="ml-1.5 text-ink-muted">· Ref {pay.reference}</span>}
                  </span>
                  <span className="money font-semibold">
                    {pay.currency === 'USD'
                      ? formatUsd(Number(pay.amount))
                      : pay.currency === 'COP'
                        ? `COP ${Number(pay.amount).toLocaleString('es-CO')}`
                        : formatVes(Number(pay.amount))}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-5 space-y-1.5 rounded-xl bg-paper/70 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Total pagado</span>
              <span className="money font-display text-xl font-bold">{formatUsd(totalUsd)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Equivalente</span>
              <span className="money">
                {formatVes(totalBs)}
                {totalCop > 0 && ` · COP ${totalCop.toLocaleString('es-CO')}`}
              </span>
            </div>
            {(changeUsd > 0 || changeBs > 0 || changeCop > 0) && (
              <div className="flex items-center justify-between border-t border-line pt-2 text-xs">
                <span className="text-ink-muted">Vuelto entregado</span>
                <span className="money font-semibold text-success">
                  {[
                    changeUsd > 0 ? formatUsd(changeUsd) : null,
                    changeBs > 0 ? formatVes(changeBs) : null,
                    changeCop > 0 ? `COP ${changeCop.toLocaleString('es-CO')}` : null,
                  ]
                    .filter(Boolean)
                    .join(' + ')}
                </span>
              </div>
            )}
          </div>
        </article>
      </main>
    </div>
  )
}
