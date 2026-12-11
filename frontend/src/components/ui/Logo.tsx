import { cn } from '@/lib/cn'

export function Logo({ className, showWordmark = true }: { className?: string; showWordmark?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-ink text-paper shadow-soft">
        <span className="font-display text-sm font-bold tracking-tight text-accent">S</span>
        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-accent ring-2 ring-paper" />
      </span>
      {showWordmark && (
        <span className="leading-none">
          <span className="block font-display text-[15px] font-semibold leading-tight">
            Shoppy
          </span>
          <span className="block text-[10px] font-medium uppercase tracking-[0.18em] text-ink-muted">
            Tu negocio, en orden
          </span>
        </span>
      )}
    </span>
  )
}
