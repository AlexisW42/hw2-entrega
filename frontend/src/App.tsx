import { useEffect, useState } from 'react'
import { RouterProvider } from 'react-router-dom'
import { router } from './router'
import { initDb } from './lib/db'
import { hydrateFromServer, verifyAuthSession } from './lib/apiSync'
import { syncNow } from './lib/sync'
import { useConnectivity } from './store/connectivity'
import { Logo } from './components/ui/Logo'
import { Spinner } from './components/ui/Spinner'
import { Toaster } from './components/ui/Toaster'

function BootScreen() {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="flex flex-col items-center gap-5 text-center">
        <Logo />
        <Spinner className="h-6 w-6 text-accent" />
        <div>
          <p className="text-sm font-semibold">Preparando la caja local…</p>
          <p className="mt-1 text-xs text-ink-muted">Inicializando inventario y tasa del día.</p>
        </div>
      </div>
    </div>
  )
}

export function App() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let active = true
    initDb()
      .then(async () => {
        if (!active) return
        if (useConnectivity.getState().isOnline) {
          await verifyAuthSession()
          await hydrateFromServer()
        }
        await useConnectivity.getState().refreshCounts()
        setReady(true)
      })
      .catch((error) => {
        console.error('No se pudo inicializar la base local', error)
        if (active) setReady(true)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const setOnline = useConnectivity.getState().setOnline
    const onOnline = () => {
      setOnline(true)
      void syncNow().then(() => hydrateFromServer())
    }
    const onOffline = () => setOnline(false)

    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)

    const interval = window.setInterval(() => {
      const state = useConnectivity.getState()
      if (state.isOnline && state.pendingCount > 0 && !state.syncing) {
        void syncNow()
      }
    }, 15000)

    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.clearInterval(interval)
    }
  }, [])

  if (!ready) return <BootScreen />

  return (
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>
  )
}
