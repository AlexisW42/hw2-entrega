import { lazy, Suspense, useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import type { LucideIcon } from 'lucide-react'
import { CloudOff, ExternalLink, LogOut } from 'lucide-react'
import { cn } from '@/lib/cn'
import { db } from '@/lib/db'
import { useAuth } from '@/store/auth'
import { logoutFromServer } from '@/lib/apiSync'
import { useConnectivity } from '@/store/connectivity'
import { Logo } from '@/components/ui/Logo'
import { ConnectionStatus } from './ConnectionStatus'

const GhostFibers = lazy(() => import('@/components/background/GhostFibers'))

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

function OfflineBanner({ pending }: { pending: number }) {
  return (
    <div className="border-b border-warning/25 bg-warning-soft">
      <div className="mx-auto flex max-w-[1400px] items-center gap-2 px-4 py-2 text-xs font-medium text-warning sm:px-6">
        <CloudOff className="h-4 w-4 shrink-0" />
        <span>
          Estás trabajando sin conexión.{' '}
          {pending > 0
            ? `${pending} venta(s) se sincronizarán automáticamente al reconectar.`
            : 'Puedes seguir vendiendo con total normalidad.'}
        </span>
      </div>
    </div>
  )
}

export function AppShell({ nav, children }: { nav: NavItem[]; children: ReactNode }) {
  const user = useAuth((state) => state.user)
  const logout = useAuth((state) => state.logout)
  const navigate = useNavigate()
  const isOnline = useConnectivity((state) => state.isOnline)
  const pendingCount = useConnectivity((state) => state.pendingCount)
  const stand = useLiveQuery(
    () => (user?.standId ? db.stands.get(user.standId) : undefined),
    [user?.standId],
  )
  const catalogPath =
    user?.role === 'emprendedor' && stand?.qrCode ? `/stand/${stand.qrCode}` : '/feria'
  const [fxFailed, setFxFailed] = useState(false)

  const handleLogout = async () => {
    await logoutFromServer()
    logout()
    navigate('/login')
  }

  const roleLabel = user?.role === 'organizador' ? 'Organizador' : 'Emprendedor'

  return (
    <div className="relative isolate min-h-dvh">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <Suspense fallback={null}>
          {!fxFailed && (
            <GhostFibers
              glowColor="#FF5A1F"
              secondaryColor="#7A2506"
              gradient="depth"
              lightMode
              layers={3}
              threads={44}
              density={0.7}
              fiberStyle="dots"
              thickness={0.9}
              volume={0.55}
              spread={1.15}
              twist={1.05}
              waves={0.85}
              rotation={16}
              perspective={0.7}
              depthOfField={0.9}
              focusDepth={0.05}
              scale={1.05}
              speed={0.3}
              flow={0.25}
              rollSpeed={0.12}
              particles={0.35}
              sparkle={0.55}
              foldGlow={0.8}
              vignette={0.22}
              grain={0.04}
              brightness={0.9}
              intro
              mouseInteraction={false}
              dpr={1.5}
              className="opacity-60"
              style={{ height: '100%' }}
              onError={() => setFxFailed(true)}
            />
          )}
        </Suspense>
        <div className="absolute inset-0 bg-paper/30" />
      </div>

      <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-2 px-3 sm:gap-3 sm:px-6">
          <Link to="/" className="shrink-0" aria-label="Inicio">
            <Logo showWordmark={false} className="sm:hidden" />
            <Logo className="hidden sm:inline-flex" />
          </Link>

          <div className="hidden h-6 w-px bg-line lg:block" />

          <nav className="scrollbar-none flex flex-1 items-center gap-1 overflow-x-auto px-1">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-semibold transition sm:px-3',
                    isActive
                      ? 'bg-ink text-paper shadow-soft'
                      : 'text-ink-muted hover:bg-ink/5 hover:text-ink',
                  )
                }
              >
                <item.icon className="h-4 w-4" />
                <span className="hidden md:inline">{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              to={catalogPath}
              target="_blank"
              rel="noopener noreferrer"
              title="Abrir catálogo público"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-xs font-semibold text-ink transition hover:border-accent/40 hover:text-accent"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Catálogo público</span>
            </Link>
            <ConnectionStatus />

            {user && (
              <div className="hidden items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3 sm:flex">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-[11px] font-bold text-paper">
                  {user.initials}
                </span>
                <span className="leading-tight">
                  <span className="block text-xs font-semibold leading-tight">{user.name}</span>
                  <span className="block text-[10px] leading-tight text-ink-muted">{roleLabel}</span>
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="grid h-8 w-8 place-items-center rounded-full border border-line bg-surface text-ink-muted transition hover:border-danger/30 hover:text-danger"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {!isOnline && <OfflineBanner pending={pendingCount} />}

      <main className="mx-auto max-w-[1400px] px-3 py-5 sm:px-6 sm:py-8">{children}</main>
    </div>
  )
}
