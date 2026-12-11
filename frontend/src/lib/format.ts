import type { Currency } from '@/domain/types'

export function formatUsd(n: number): string {
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatVes(n: number): string {
  return `Bs ${n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatMoney(amount: number, currency: Currency): string {
  return currency === 'USD' ? formatUsd(amount) : formatVes(amount)
}

export function formatNumber(n: number): string {
  return n.toLocaleString('es-VE')
}

export function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString('es-VE', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })
}

export function formatDateLong(date: Date = new Date()): string {
  const formatted = date.toLocaleDateString('es-VE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}

export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = `${date.getMonth() + 1}`.padStart(2, '0')
  const d = `${date.getDate()}`.padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isToday(ts: number): boolean {
  return localDateKey(new Date(ts)) === localDateKey()
}

export function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`
}
