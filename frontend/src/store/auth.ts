import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '@/domain/types'

interface AuthState {
  user: User | null
  token: string | null
  login: (user: User, token?: string | null) => void
  logout: () => void
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      login: (user, token = null) => set({ user, token }),
      logout: () => set({ user: null, token: null }),
    }),
    { name: 'iw-feria-auth' },
  ),
)
