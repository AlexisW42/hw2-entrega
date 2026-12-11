import { useState } from 'react'
import { AlertTriangle, RefreshCw, Wifi, WifiOff } from 'lucide-react'
import { cn } from '@/lib/cn'
import { syncNow } from '@/lib/sync'
import { useConnectivity } from '@/store/connectivity'
import { Spinner } from '@/components/ui/Spinner'

export function ConnectionStatus() {
  const isOnline = useConnectivity((state) => state.isOnline)
  const syncing = useConnectivity((state) => state.syncing)
  const pendingCount = useConnectivity((state) => state.pendingCount)
  const conflictCount = useConnectivity((state) => state.conflictCount)
  const toggleOffline = useConnectivity((state) => state.toggleOffline)
  const [busy, setBusy] = useState(false)

  const handleSync = async () => {
    setBusy(true)
    await syncNow()
    setBusy(false)
  }

  return (
    <div className="flex items-center gap-1.5">
      <span
        className={cn(
          'inline-flex items-center gap-2 rounded-full border px-2.5 py-1.5 text-xs font-semibold sm:px-3',
          syncing
            ? 'border-electric/20 bg-electric-soft text-electric'
            : isOnline
              ? 'border-success/25 bg-success-soft text-success'
              : 'border-warning/30 bg-warning-soft text-warning',
        )}
        role="status"
        aria-live="polite"
      >
        {syncing ? (
          <Spinner className="h-3.5 w-3.5" />
        ) : isOnline ? (
          <Wifi className="h-3.5 w-3.5" />
        ) : (
          <WifiOff className="h-3.5 w-3.5" />
        )}
        <span className="hidden sm:inline">
          {syncing ? 'Sincronizando' : isOnline ? 'Online' : 'Sin conexión'}
        </span>
      </span>

      {pendingCount > 0 && (
        <button
          type="button"
          onClick={handleSync}
          disabled={!isOnline || busy}
          title="Sincronizar ventas pendientes"
          className="inline-flex items-center gap-1.5 rounded-full border border-electric/20 bg-electric-soft px-2.5 py-1.5 text-xs font-semibold text-electric transition hover:bg-electric/10 disabled:opacity-60"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', busy && 'animate-spin')} />
          <span className="money">{pendingCount}</span>
          <span className="hidden md:inline">por subir</span>
        </button>
      )}

      {conflictCount > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-danger/20 bg-danger-soft px-2.5 py-1.5 text-xs font-semibold text-danger">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span className="money">{conflictCount}</span>
          <span className="hidden md:inline">conflicto(s)</span>
        </span>
      )}

      <button
        type="button"
        onClick={toggleOffline}
        title={isOnline ? 'Simular caída de internet (demo)' : 'Reconectar'}
        aria-label={isOnline ? 'Simular caída de internet' : 'Reconectar'}
        className="grid h-8 w-8 place-items-center rounded-full border border-line bg-surface text-ink-muted transition hover:border-ink/25 hover:text-ink"
      >
        {isOnline ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
      </button>
    </div>
  )
}
