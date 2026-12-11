import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line bg-paper/40 px-6 py-12 text-center',
        className,
      )}
    >
      {icon && (
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface text-ink-muted shadow-soft">
          {icon}
        </span>
      )}
      <div>
        <p className="font-display text-base font-semibold">{title}</p>
        {description && <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">{description}</p>}
      </div>
      {action}
    </div>
  )
}
