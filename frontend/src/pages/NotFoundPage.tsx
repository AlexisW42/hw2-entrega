import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Logo } from '@/components/ui/Logo'

export function NotFoundPage() {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="card card-pad flex max-w-md flex-col items-center gap-4 text-center">
        <Logo />
        <p className="font-display text-6xl font-semibold text-ink">404</p>
        <div>
          <p className="font-display text-lg font-semibold">No encontramos esta página</p>
          <p className="mt-1 text-sm text-ink-muted">
            Puede que el stand o el enlace ya no exista.
          </p>
        </div>
        <Link to="/">
          <Button icon={<ArrowLeft className="h-4 w-4" />}>Volver al inicio</Button>
        </Link>
      </div>
    </div>
  )
}
