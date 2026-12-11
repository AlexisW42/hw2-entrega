import { cn } from '@/lib/cn'

export function StockBar({
  value,
  max,
  lowThreshold = 0,
  className,
}: {
  value: number
  max: number
  lowThreshold?: number
  className?: string
}) {
  const ratio = max <= 0 ? 0 : Math.max(0, Math.min(1, value / max))
  const tone =
    value <= 0 ? 'bg-danger' : value <= lowThreshold ? 'bg-warning' : 'bg-success'

  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-line/70', className)}>
      <div
        className={cn('h-full rounded-full transition-all', tone)}
        style={{ width: `${Math.round(ratio * 100)}%` }}
      />
    </div>
  )
}
