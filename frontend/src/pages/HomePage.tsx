import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Check,
  CircleCheck,
  Coins,
  Package,
  ReceiptText,
  ScanBarcode,
  ShieldCheck,
  Sparkles,
  Store,
  WifiOff,
  Zap,
} from 'lucide-react'
import { cn } from '@/lib/cn'

const AeroShards = lazy(() => import('@/components/background/AeroShards'))

const features = [
  {
    icon: ScanBarcode,
    title: 'Caja en segundos',
    text: 'Escanea, cobra y entrega vuelto sin menús eternos. Pensado para filas reales.',
  },
  {
    icon: Package,
    title: 'Inventario vivo',
    text: 'Cada venta descuenta stock al instante y te avisa antes de quedarte sin lo que más vendes.',
  },
  {
    icon: ReceiptText,
    title: 'Reporte del día',
    text: 'Cierre de jornada claro: ventas, medios de pago, productos y ganancia en una sola vista.',
  },
  {
    icon: WifiOff,
    title: 'Funciona sin internet',
    text: 'Sigue vendiendo aunque se caiga la red. Todo se sincroniza solo cuando vuelve la conexión.',
  },
  {
    icon: ArrowLeftRight,
    title: 'Multimoneda',
    text: 'Cobra en bolívares y dólares con la tasa del día y vuelto mixto sin enredos.',
  },
  {
    icon: ShieldCheck,
    title: 'Sin duplicados',
    text: 'Pagos repetidos y ventas idempotentes: tu cierre cuadra, siempre.',
  },
]

const steps = [
  {
    number: '01',
    title: 'Carga lo que vendes',
    text: 'Agrega tus productos, precios y stock. Si ya tienes una lista, la dejas lista en minutos.',
  },
  {
    number: '02',
    title: 'Abre la caja',
    text: 'Vende desde el teléfono o la computadora. La app funciona igual de rápida con o sin internet.',
  },
  {
    number: '03',
    title: 'Cierra tranquilo',
    text: 'Al final del día ves cuánto entró, qué se vendió y qué reponer. Sin cuadernos ni cuentas a mano.',
  },
]

const stats = [
  { value: '3 min', label: 'para empezar a vender' },
  { value: '100%', label: 'offline-first' },
  { value: '0', label: 'instalaciones complicadas' },
]

function ShoppyMark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-accent text-white shadow-lift">
        <Store className="h-[18px] w-[18px]" strokeWidth={2.4} />
        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-electric ring-2 ring-ink" />
      </span>
      <span className="leading-none">
        <span className="block font-display text-[17px] font-semibold tracking-tight">Shoppy</span>
        <span className="block text-[9px] font-medium uppercase tracking-[0.22em] text-paper/55">
          Tu negocio, en orden
        </span>
      </span>
    </span>
  )
}

export function HomePage() {
  const [gpuFailed, setGpuFailed] = useState(false)

  return (
    <div className="min-h-dvh bg-ink text-paper">
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-ink">
        <div
          aria-hidden
          className="absolute inset-0 -z-30 bg-[radial-gradient(900px_600px_at_18%_28%,rgba(47,75,255,0.20),transparent_62%),radial-gradient(800px_560px_at_82%_22%,rgba(255,90,31,0.16),transparent_60%),linear-gradient(180deg,#0F1115_0%,#11131A_58%,#0F1115_100%)]"
        />
        <div aria-hidden className="absolute inset-0 -z-20 opacity-90">
          <Suspense fallback={null}>
            {!gpuFailed && (
              <AeroShards
                shardColor="#2F4BFF"
                accentColor="#FF5A1F"
                placement="full"
                material="glass"
                markers="plus"
                count={1250}
                shardSize={1.05}
                spread={1.15}
                speed={0.85}
                depthOfField={0.8}
                glow={0.45}
                grain={0.05}
                vignette={0.45}
                mouseInteraction
                mouseStrength={0.55}
                parallax={0.6}
                pulseOnClick
                holdToGather
                style={{ height: '100%' }}
                onError={(error) => {
                  console.warn('[Shoppy] AeroShards no pudo iniciar:', error)
                  setGpuFailed(true)
                }}
              />
            )}
          </Suspense>
        </div>
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-gradient-to-r from-ink via-ink/65 to-ink/10"
        />
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 -z-10 h-48 bg-gradient-to-t from-ink to-transparent"
        />

        <header className="relative z-20 mx-auto flex h-20 max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
          <Link to="/" aria-label="Shoppy, inicio">
            <ShoppyMark />
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-paper/65 md:flex">
            <a className="transition hover:text-paper" href="#producto">
              Producto
            </a>
            <a className="transition hover:text-paper" href="#como-funciona">
              Cómo funciona
            </a>
            <Link className="transition hover:text-paper" to="/feria">
              La feria
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="hidden h-10 items-center rounded-xl border border-paper/15 bg-paper/[0.04] px-4 text-sm font-semibold text-paper/80 backdrop-blur transition hover:border-paper/30 hover:text-paper sm:inline-flex"
            >
              Entrar
            </Link>
            <Link
              to="/login"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-semibold text-white shadow-lift transition hover:bg-accent/90"
            >
              Abrir caja
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </header>

        <div className="relative z-10 mx-auto flex min-h-[calc(100svh_-_5rem)] max-w-[1200px] flex-col justify-center px-5 pb-16 pt-10 sm:px-8 sm:pb-24 sm:pt-16">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-paper/15 bg-paper/[0.06] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-paper/75 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              Hecho para el pequeño negocio del día a día
            </p>

            <h1 className="mt-6 font-display text-[clamp(2.6rem,7vw,4.9rem)] font-semibold leading-[0.98] tracking-[-0.03em] text-balance">
              Tu negocio,
              <br />
              <span className="bg-gradient-to-r from-accent via-[#FFB08A] to-electric bg-clip-text text-transparent">
                en orden.
              </span>
              <br />
              Todos los días.
            </h1>

            <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-paper/70 sm:text-[17px]">
              Shoppy es la caja, el inventario y el reporte de tu negocio en una sola app.
              Vende rápido, controla lo que tienes y cierra el día con números claros — incluso
              si se cae el internet.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/login"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-accent px-6 text-[15px] font-semibold text-white shadow-lift transition hover:bg-accent/90 active:scale-[0.98]"
              >
                Empezar gratis
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/feria"
                className="inline-flex h-12 items-center gap-2 rounded-xl border border-paper/20 bg-paper/[0.05] px-6 text-[15px] font-semibold text-paper/85 backdrop-blur transition hover:border-paper/35 hover:text-paper"
              >
                Ver la feria
              </Link>
            </div>

            <p className="mt-4 flex items-center gap-1.5 text-xs text-paper/50">
              <CircleCheck className="h-4 w-4 text-success" />
              Sin tarjeta. Sin instalaciones. Empieza a vender hoy.
            </p>

            <dl className="mt-12 grid max-w-lg grid-cols-3 gap-3 border-t border-paper/10 pt-7">
              {stats.map((stat) => (
                <div key={stat.label}>
                  <dt className="font-display text-2xl font-semibold tracking-tight text-paper">
                    {stat.value}
                  </dt>
                  <dd className="mt-1 text-[11px] leading-snug text-paper/50">{stat.label}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {gpuFailed && (
          <div className="pointer-events-none absolute right-8 top-1/2 hidden w-[330px] -translate-y-1/2 xl:right-14 xl:block">
            <div className="rounded-3xl border border-paper/10 bg-paper/[0.06] p-5 shadow-lift backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-paper/50">
                  Cierre de hoy
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" />
                  En vivo
                </span>
              </div>
              <p className="mt-3 font-display text-3xl font-semibold tracking-tight">$ 248,50</p>
              <p className="text-[11px] text-paper/45">18 ventas · 6 productos</p>

              <div className="mt-5 space-y-3">
                {[
                  { name: 'Café americano', units: '12', width: '78%', tone: 'bg-accent' },
                  { name: 'Pan de masa madre', units: '9', width: '58%', tone: 'bg-electric' },
                  { name: 'Jugo natural', units: '7', width: '43%', tone: 'bg-paper/70' },
                ].map((item) => (
                  <div key={item.name}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-paper/70">{item.name}</span>
                      <span className="tabular-nums text-paper/40">{item.units} u.</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper/10">
                      <div className={cn('h-full rounded-full', item.tone)} style={{ width: item.width }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-xl border border-paper/10 bg-ink/40 p-3">
                <div className="flex items-center justify-between text-[11px] text-paper/50">
                  <span>Efectivo</span>
                  <span className="tabular-nums text-paper/75">$ 142,00</span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-paper/50">
                  <span>Pago móvil</span>
                  <span className="tabular-nums text-paper/75">$ 106,50</span>
                </div>
              </div>
            </div>

            <div className="absolute -bottom-16 right-4 rounded-2xl border border-paper/10 bg-ink/80 px-3.5 py-2.5 shadow-lift backdrop-blur-xl">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-paper/55">
                <Package className="h-3.5 w-3.5 text-accent" />
                Stock bajo
              </p>
              <p className="mt-0.5 text-xs font-semibold text-paper/85">2 productos por reponer</p>
            </div>
          </div>
        )}
      </section>

      {/* Trust strip */}
      <div className="border-y border-line bg-paper">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted sm:px-8">
          <span className="inline-flex items-center gap-2">
            <Coins className="h-4 w-4 text-accent" /> Bolívares y dólares
          </span>
          <span className="inline-flex items-center gap-2">
            <Zap className="h-4 w-4 text-accent" /> Cobro en segundos
          </span>
          <span className="inline-flex items-center gap-2">
            <WifiOff className="h-4 w-4 text-accent" /> Sigue sin conexión
          </span>
          <span className="inline-flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-accent" /> Cierre automático
          </span>
        </div>
      </div>

      {/* Features */}
      <section id="producto" className="relative bg-paper text-ink">
        <div className="pointer-events-none absolute inset-0 surface-grid opacity-40" />
        <div className="relative mx-auto max-w-[1200px] px-5 py-20 sm:px-8 sm:py-28">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
              Todo en un solo lugar
            </p>
            <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-5xl">
              Menos planillas. Más tiempo para vender.
            </h2>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink-muted sm:text-base">
              Shoppy reúne lo que un negocio pequeño usa todos los días, sin funciones que nunca
              vas a tocar. Simple donde debe ser simple, completo donde importa.
            </p>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <article
                key={feature.title}
                className="group rounded-2xl border border-line bg-surface p-6 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:border-accent/30 hover:shadow-lift"
              >
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent-soft text-accent-ink transition group-hover:bg-accent group-hover:text-white">
                  <feature.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 font-display text-lg font-semibold tracking-tight">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{feature.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="como-funciona" className="border-t border-line bg-[#FBFAF6] text-ink">
        <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 sm:py-28">
          <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
            <div className="lg:sticky lg:top-24">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-electric">
                Así de simple
              </p>
              <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-5xl">
                De cero a caja abierta en una tarde.
              </h2>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-muted">
                No necesitas un sistema contable ni un curso. Si sabes usar WhatsApp, sabes usar
                Shoppy.
              </p>
              <Link
                to="/login"
                className="mt-7 inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-5 text-sm font-semibold text-paper shadow-soft transition hover:bg-ink-soft"
              >
                Probar la demo
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <ol className="grid gap-4">
              {steps.map((step) => (
                <li
                  key={step.number}
                  className="flex gap-5 rounded-2xl border border-line bg-surface p-6 shadow-soft"
                >
                  <span className="font-display text-2xl font-semibold tabular-nums text-accent">
                    {step.number}
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-semibold tracking-tight">
                      {step.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative isolate overflow-hidden bg-ink text-paper">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(700px_420px_at_20%_20%,rgba(255,90,31,0.22),transparent_65%),radial-gradient(700px_460px_at_85%_70%,rgba(47,75,255,0.22),transparent_65%)]"
        />
        <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 sm:py-28">
          <div className="grid items-center gap-10 rounded-3xl border border-paper/10 bg-paper/[0.04] p-8 backdrop-blur sm:p-12 lg:grid-cols-[1.2fr_auto]">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-paper/15 bg-paper/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-paper/70">
                <Store className="h-3.5 w-3.5 text-accent" /> Shoppy
              </p>
              <h2 className="mt-4 max-w-xl font-display text-4xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-5xl">
                Tu próximo día de ventas puede ser más tranquilo.
              </h2>
              <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-paper/65">
                Abre tu caja, registra una venta y mira cómo se ordena el resto. Sin costo y sin
                compromiso.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <Link
                to="/login"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent px-7 text-[15px] font-semibold text-white shadow-lift transition hover:bg-accent/90 active:scale-[0.98]"
              >
                Empezar gratis
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/feria"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-paper/20 px-7 text-[15px] font-semibold text-paper/85 transition hover:border-paper/35 hover:text-paper"
              >
                Explorar la feria
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-paper/10 bg-ink text-paper">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-5 py-10 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <ShoppyMark />
          </div>
          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-paper/55">
            <a className="transition hover:text-paper" href="#producto">
              Producto
            </a>
            <a className="transition hover:text-paper" href="#como-funciona">
              Cómo funciona
            </a>
            <Link className="transition hover:text-paper" to="/feria">
              La feria
            </Link>
            <Link className="transition hover:text-paper" to="/login">
              Acceso comercios
            </Link>
          </nav>
          <p className="text-xs text-paper/40">
            © {new Date().getFullYear()} Shoppy · Hecho para negocios reales.
          </p>
        </div>
      </footer>
    </div>
  )
}
