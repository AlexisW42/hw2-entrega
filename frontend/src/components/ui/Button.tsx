import { forwardRef } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Spinner } from './Spinner'

type Variant = 'primary' | 'dark' | 'outline' | 'ghost' | 'success' | 'danger' | 'soft'
type Size = 'sm' | 'md' | 'lg' | 'xl'

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-white shadow-soft hover:bg-accent/90',
  dark: 'bg-ink text-paper shadow-soft hover:bg-ink-soft',
  outline: 'border border-line bg-surface text-ink hover:border-ink/25 hover:bg-paper',
  ghost: 'text-ink-soft hover:bg-ink/5',
  success: 'bg-success text-white shadow-soft hover:bg-success/90',
  danger: 'bg-danger text-white shadow-soft hover:bg-danger/90',
  soft: 'bg-accent-soft text-accent-ink hover:bg-accent-soft/70',
}

const sizes: Record<Size, string> = {
  sm: 'h-9 gap-1.5 px-3 text-sm',
  md: 'h-11 gap-2 px-4 text-sm',
  lg: 'h-12 gap-2 px-6 text-base',
  xl: 'h-14 gap-2.5 px-7 text-lg',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  icon?: ReactNode
  fullWidth?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    icon,
    fullWidth = false,
    className,
    children,
    disabled,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center rounded-xl font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading ? <Spinner className="h-4 w-4" /> : icon}
      {children}
    </button>
  )
})
