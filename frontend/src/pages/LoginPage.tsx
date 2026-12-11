import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight,
  ArrowRight,
  Coins,
  ShieldCheck,
  Store,
  WifiOff,
} from 'lucide-react'
import { DEMO_ACCOUNTS, STANDS } from '@/domain/seed'
import type { User } from '@/domain/types'
import { useAuth } from '@/store/auth'
import { Button } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Segmented'
import { cn } from '@/lib/cn'

type Mode = 'emprendedor' | 'organizador'

const standOf = (user: User) => STANDS.find((stand) => stand.id === user.standId)

const features = [
  { icon: WifiOff, title: 'Offline-first', text: 'Sigue vendiendo sin internet y sincroniza al volver.' },
  { icon: ArrowLeftRight, title: 'Multimoneda', text: 'Cobra en bolívares y dólares con la tasa del día.' },
  { icon: Coins, title: 'Vuelto mixto', text: 'Calcula el cambio exacto y transparente.' },
  { icon: ShieldCheck, title: 'Sin duplicados', text: 'Alerta de pagos móviles repetidos y ventas idempotentes.' },
]

export function LoginPage() {
  const navigate = useNavigate()
  const login = useAuth((state) => state.login)
  const [mode, setMode] = useState<Mode>('emprendedor')

  const signIn = (user: User) => {
    login(user)
    navigate(user.role === 'organizador' ? '/o' : '/e/pos', { replace: true })
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-ink p-10 text-paper lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute inset-0 surface-grid opacity-[0.12]" />
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-electric/20 blur-3xl" />

        <div className="relative flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-paper text-ink">
            <span className="font-display text-sm font-bold text-accent">IW</span>
          </span>
          <div className="leading-tight">
            <p className="font-display text-lg font-semibold">IW Feria</p>
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-paper/60">
              Punto de venta
            </p>
          </div>
        </div>

        <div className="relative my-10 max-w-lg">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-paper/15 bg-paper/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
            Industrial Week
          </p>
          <h1 className="font-display text-4xl font-semibold leading-[1.05] text-balance xl:text-5xl">
            La feria no se detiene cuando se cae el internet.
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-paper/70">
            Caja, inventario y cierre de jornada para cada stand. Cobra en bolívares y dólares,
            entrega vuelto mixto y mantén el control aunque la red falle.
          </p>

          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="rounded-xl border border-paper/10 bg-paper/[0.04] p-3.5"
              >
                <feature.icon className="h-5 w-5 text-accent" />
                <p className="mt-2 text-sm font-semibold">{feature.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-paper/60">{feature.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center justify-between text-[11px] uppercase tracking-[0.18em] text-paper/45">
          <span>HelloWorld Cup 2</span>
          <span>Edición Feria IW</span>
        </div>
      </aside>

      <main className="flex min-h-dvh flex-col justify-center px-4 py-10 sm:px-8 lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-paper">
              <span className="font-display text-sm font-bold text-accent">IW</span>
            </span>
            <div className="leading-tight">
              <p className="font-display text-lg font-semibold">IW Feria</p>
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-ink-muted">
                HelloWorld Cup 2
              </p>
            </div>
          </div>

          <div className="card card-pad animate-fade-in sm:p-6">
            <h2 className="font-display text-2xl font-semibold">Entra a tu stand</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Elige un perfil de demostración. Todo se guarda en este dispositivo.
            </p>

            <div className="mt-5">
              <Segmented<Mode>
                ariaLabel="Tipo de usuario"
                value={mode}
                onChange={setMode}
                className="w-full"
                options={[
                  { value: 'emprendedor', label: 'Emprendedor' },
                  { value: 'organizador', label: 'Organizador' },
                ]}
              />
            </div>

            {mode === 'emprendedor' ? (
              <div className="mt-4 space-y-2">
                {DEMO_ACCOUNTS.entrepreneurs.map((user) => {
                  const stand = standOf(user)
                  return (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => signIn(user)}
                      className="group flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-3 text-left transition hover:border-accent/40 hover:bg-accent-soft/40"
                    >
                      <span
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-lg"
                        style={{ backgroundColor: `${stand?.accent ?? '#FF5A1F'}1a` }}
                      >
                        {stand?.emoji ?? '🛍️'}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {stand?.name ?? user.name}
                        </span>
                        <span className="block truncate text-xs text-ink-muted">
                          {user.name} · {stand?.category ?? 'Emprendedor'}
                        </span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-accent" />
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="mt-4">
                <div className="flex items-center gap-3 rounded-xl border border-line bg-paper/60 p-4">
                  <span className="grid h-12 w-12 place-items-center rounded-xl bg-ink text-sm font-bold text-paper">
                    {DEMO_ACCOUNTS.organizer.initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{DEMO_ACCOUNTS.organizer.name}</p>
                    <p className="text-xs text-ink-muted">Organizador general de la feria</p>
                  </div>
                </div>
                <ul className="mt-4 space-y-2 text-sm text-ink-soft">
                  <li className="flex items-center gap-2">
                    <Store className="h-4 w-4 text-accent" /> Supervisa todos los stands
                  </li>
                  <li className="flex items-center gap-2">
                    <ArrowLeftRight className="h-4 w-4 text-accent" /> Define la tasa del día
                  </li>
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-accent" /> Controla el cierre y la
                    sincronización
                  </li>
                </ul>
                <Button
                  fullWidth
                  size="lg"
                  className="mt-5"
                  onClick={() => signIn(DEMO_ACCOUNTS.organizer)}
                  icon={<ArrowRight className="h-4 w-4" />}
                >
                  Entrar como organizador
                </Button>
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between rounded-xl border border-line bg-surface/70 px-4 py-3">
            <div>
              <p className="text-sm font-semibold">¿Eres visitante?</p>
              <p className="text-xs text-ink-muted">Explora el catálogo de los stands.</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate('/feria')}>
              Ver feria
            </Button>
          </div>

          <p
            className={cn(
              'mt-6 text-center text-[11px] leading-relaxed text-ink-muted',
              'px-2',
            )}
          >
            Demo local: no se envía información a ningún servidor real. Los datos viven en
            IndexedDB y se sincronizan contra un backend simulado.
          </p>
        </div>
      </main>
    </div>
  )
}
