import { Badge } from '@/components/ui/Badge'
import type { SyncStatus } from '@/domain/types'

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'electric'

const config: Record<SyncStatus, { tone: Tone; label: string }> = {
  synced: { tone: 'success', label: 'Sincronizada' },
  pending: { tone: 'electric', label: 'En cola' },
  syncing: { tone: 'electric', label: 'Sincronizando' },
  conflict: { tone: 'danger', label: 'Conflicto' },
}

export function SyncBadge({ status, className }: { status: SyncStatus; className?: string }) {
  const { tone, label } = config[status]
  return (
    <Badge tone={tone} dot className={className}>
      {label}
    </Badge>
  )
}
