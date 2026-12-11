import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight,
  ArrowRight,
  Coins,
  ShieldCheck,
  Store,
  WifiOff,
} from 'lucide-react'
import type { Role, User } from '@/domain/types'
import { apiFetch, ApiError } from '@/lib/api'
import { hydrateFromServer, type ApiStand } from '@/lib/apiSync'
import { useAuth } from '@/store/auth'
import { Button } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Segmented'
import { cn } from '@/lib/cn'

type Mode = 'emprendedor' | 'organizador'

interface LoginResponse {
  access_token: string
  token_type: string
  expires_in: number
  user: {
    id: number
    name: string
    email: string
    roles: Array<{ id: number; name: string }>
  }
}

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
  const [isRegister, setIsRegister] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('emprendedor@example.com')
  const [password, setPassword] = useState('password')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleModeChange = (next: Mode) => {
    setMode(next)
    setError(null)
    if (!isRegister) {
      setEmail(next === 'organizador' ? 'organizador@example.com' : 'emprendedor@example.com')
      setPassword('password')
    }
  }

  const toggleRegister = () => {
    const next = !isRegister
    setIsRegister(next)
    setError(null)
    if (next) {
      setName('')
      setEmail('')
      setPassword('')
    } else {
      setEmail(mode === 'organizador' ? 'organizador@example.com' : 'emprendedor@example.com')
      setPassword('password')
    }
  }

  const performAuth = async () => {
    setLoading(true)
    setError(null)
    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login'
      const body = isRegister
        ? { name: name.trim(), email: email.trim(), password, role: mode }
        : { email: email.trim(), password }

      const res = await apiFetch<LoginResponse>(endpoint, {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify(body),
      })

      const roleName = (res.user.roles?.[0]?.name ?? mode) as Role
      let standId: string | undefined

      if (roleName === 'emprendedor') {
        const standsRes = await apiFetch<{ data: ApiStand[] }>(
          `/api/stands?user_id=${res.user.id}&per_page=1`,
          { skipAuth: true },
        ).catch(() => null)
        if (standsRes?.data?.[0]) {
          standId = String(standsRes.data[0].id)
        } else if (isRegister) {
          const createdStand = await apiFetch<ApiStand>('/api/stands', {
            method: 'POST',
            headers: { Authorization: `Bearer ${res.access_token}` },
            body: JSON.stringify({ name: `Stand de ${res.user.name}` }),
          }).catch(() => null)
          if (createdStand) {
            standId = String(createdStand.id)
          }
        }
      }

      const initials = res.user.name
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('')

      const mappedUser: User = {
        id: String(res.user.id),
        name: res.user.name,
        email: res.user.email,
        role: roleName,
        standId,
        initials: initials || 'IW',
      }

      login(mappedUser, res.access_token)
      await hydrateFromServer()
      navigate(roleName === 'organizador' ? '/o' : '/e/pos', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo conectar con la API.')
    } finally {
      setLoading(false)
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void performAuth()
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
            <h2 className="font-display text-2xl font-semibold">
              {isRegister ? 'Crear cuenta' : 'Entra a tu stand'}
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              {isRegister
                ? 'Regístrate con JWT seleccionando tu rol.'
                : 'Inicia sesión con tu cuenta JWT o selecciona un perfil rápido.'}
            </p>

            <div className="mt-5">
              <Segmented<Mode>
                ariaLabel="Tipo de usuario"
                value={mode}
                onChange={handleModeChange}
                className="w-full"
                options={[
                  { value: 'emprendedor', label: 'Emprendedor' },
                  { value: 'organizador', label: 'Organizador' },
                ]}
              />
            </div>

            <form onSubmit={onSubmit} className="mt-4 space-y-3">
              {isRegister && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-soft" htmlFor="login-name">
                    Nombre
                  </label>
                  <input
                    id="login-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Tu nombre"
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-soft" htmlFor="login-email">
                  Correo
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-soft" htmlFor="login-password">
                  Contraseña
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  minLength={isRegister ? 8 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
                />
              </div>

              {error && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </p>
              )}

              <Button
                type="submit"
                fullWidth
                size="lg"
                disabled={loading}
                icon={<ArrowRight className="h-4 w-4" />}
              >
                {loading
                  ? 'Conectando…'
                  : isRegister
                    ? `Registrarme como ${mode}`
                    : `Entrar como ${mode}`}
              </Button>
            </form>

            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={toggleRegister}
                className="text-xs font-medium text-accent hover:underline"
              >
                {isRegister ? '¿Ya tienes cuenta? Inicia sesión' : '¿No tienes cuenta? Regístrate'}
              </button>
            </div>

            {mode === 'organizador' && (
              <ul className="mt-4 space-y-2 text-sm text-ink-soft">
                <li className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-accent" /> Supervisa todos los stands
                </li>
                <li className="flex items-center gap-2">
                  <ArrowLeftRight className="h-4 w-4 text-accent" /> Define la tasa del día
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-accent" /> Controla el cierre y la sincronización
                </li>
              </ul>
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
            Conectado a la API Laravel con JWT y caché offline en IndexedDB.
          </p>
        </div>
      </main>
    </div>
  )
}
