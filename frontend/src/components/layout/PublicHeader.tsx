import { Link } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import { Logo } from '@/components/ui/Logo'
import { Button } from '@/components/ui/Button'

export function PublicHeader({ subtitle }: { subtitle?: string }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/feria" aria-label="Catálogo de la feria">
          <Logo />
        </Link>
        <div className="flex items-center gap-3">
          {subtitle && <span className="hidden text-xs text-ink-muted sm:inline">{subtitle}</span>}
          <Link to="/login">
            <Button variant="outline" size="sm" icon={<LogIn className="h-4 w-4" />}>
              Acceso comercios
            </Button>
          </Link>
        </div>
      </div>
    </header>
  )
}
