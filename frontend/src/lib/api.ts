import { useAuth } from '@/store/auth'

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export class ApiError extends Error {
  status: number
  data: unknown

  constructor(status: number, message: string, data?: unknown) {
    super(message)
    this.status = status
    this.data = data
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {},
): Promise<T> {
  const { skipAuth, headers, ...rest } = options
  const token = skipAuth ? null : useAuth.getState().token

  const isFormData = typeof FormData !== 'undefined' && rest.body instanceof FormData
  const mergedHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...(rest.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(headers as Record<string, string> | undefined),
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...rest,
    headers: mergedHeaders,
  })

  if (response.status === 204) {
    return undefined as T
  }

  const text = await response.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }

  if (!response.ok) {
    const message =
      (data && typeof data === 'object' && 'message' in data && typeof (data as { message?: unknown }).message === 'string'
        ? (data as { message: string }).message
        : `Error HTTP ${response.status}`)

    if (response.status === 401 && !skipAuth && token) {
      useAuth.getState().logout()
    }

    throw new ApiError(response.status, message, data)
  }

  return data as T
}
