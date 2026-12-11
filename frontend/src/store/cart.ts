import { create } from 'zustand'
import type { Product } from '@/domain/types'

export interface CartItem {
  productId: string
  name: string
  emoji: string
  priceUsd: number
  stock: number
  quantity: number
}

interface CartState {
  items: CartItem[]
  add: (product: Product) => void
  setQuantity: (productId: string, quantity: number) => void
  remove: (productId: string) => void
  clear: () => void
}

export const useCart = create<CartState>((set) => ({
  items: [],

  add: (product) => {
    if (product.stock <= 0) return
    set((state) => {
      const existing = state.items.find((item) => item.productId === product.id)
      if (existing) {
        const nextQuantity = Math.min(existing.quantity + 1, product.stock)
        return {
          items: state.items.map((item) =>
            item.productId === product.id
              ? { ...item, quantity: nextQuantity, stock: product.stock }
              : item,
          ),
        }
      }
      return {
        items: [
          ...state.items,
          {
            productId: product.id,
            name: product.name,
            emoji: product.emoji,
            priceUsd: product.priceUsd,
            stock: product.stock,
            quantity: 1,
          },
        ],
      }
    })
  },

  setQuantity: (productId, quantity) =>
    set((state) => ({
      items: state.items
        .map((item) =>
          item.productId === productId
            ? { ...item, quantity: Math.max(0, Math.min(quantity, item.stock)) }
            : item,
        )
        .filter((item) => item.quantity > 0),
    })),

  remove: (productId) =>
    set((state) => ({ items: state.items.filter((item) => item.productId !== productId) })),

  clear: () => set({ items: [] }),
}))

export function cartTotalUsd(items: CartItem[]): number {
  const total = items.reduce((sum, item) => sum + item.priceUsd * item.quantity, 0)
  return Math.round((total + Number.EPSILON) * 100) / 100
}

export function cartUnits(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0)
}
