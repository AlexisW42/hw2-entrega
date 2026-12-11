import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Tone = 'accent' | 'success' | 'electric' | 'warning' | 'neutral'

const toneStyles: Record<Tone, string> = {
  accent: 'bg-accent-soft text-accent-ink',
  success: 'bg-success-soft text-success',
  electric: 'bg-electric-soft text-electric',
  warning: 'bg-warning-soft text-warning',
  neutral: 'bg-paper text-ink-soft',
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'accent',
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  tone?: Tone
}) {
  return (
    <div className="card card-pad">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          {label}
        </p>
        {icon && (
          <span className={cn('grid h-8 w-8 place-items-center rounded-lg', toneStyles[tone])}>
            {icon}
          </span>
        )}
      </div>
      <div className="money mt-2 font-display text-2xl font-semibold leading-none">{value}</div>
      {hint && <p className="mt-1.5 text-xs text-ink-muted">{hint}</p>}
    </div>
  )
}
