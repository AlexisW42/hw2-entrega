import { create } from 'zustand'
import { db } from '@/lib/db'

interface ConnectivityState {
  isOnline: boolean
  syncing: boolean
  pendingCount: number
  conflictCount: number
  lastSyncAt: number | null
  setOnline: (value: boolean) => void
  setSyncing: (value: boolean) => void
  setLastSyncAt: (ts: number) => void
  refreshCounts: () => Promise<void>
  toggleOffline: () => void
}

export const useConnectivity = create<ConnectivityState>((set, get) => ({
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  syncing: false,
  pendingCount: 0,
  conflictCount: 0,
  lastSyncAt: null,

  setOnline: (value) => set({ isOnline: value }),
  setSyncing: (value) => set({ syncing: value }),
  setLastSyncAt: (ts) => set({ lastSyncAt: ts }),

  refreshCounts: async () => {
    try {
      const pendingSales = await db.sales.where('status').anyOf('pending', 'syncing').count()
      const pendingOutbox = await db.outbox.count()
      const conflict = await db.sales.where('status').equals('conflict').count()
      set({ pendingCount: pendingSales + pendingOutbox, conflictCount: conflict })
    } catch {
      // La base todavía no está lista; se reintenta en el siguiente ciclo.
    }
  },

  toggleOffline: () => {
    const next = !get().isOnline
    set({ isOnline: next })
    if (next) {
      void import('@/lib/sync').then((mod) => mod.syncNow())
    }
  },
}))
