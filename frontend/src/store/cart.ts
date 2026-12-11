import { create } from 'zustand'
import type { Product, ProductVariantItem } from '@/domain/types'

export interface CartItem {
  key: string
  productId: string
  productVariantId?: number
  colorName?: string
  name: string
  emoji: string
  priceUsd: number
  stock: number
  quantity: number
}

interface CartState {
  items: CartItem[]
  add: (product: Product, variant?: ProductVariantItem) => void
  setQuantity: (key: string, quantity: number) => void
  remove: (key: string) => void
  clear: () => void
}

export const useCart = create<CartState>((set) => ({
  items: [],

  add: (product, variant) => {
    const availableStock = variant ? variant.stock : product.stock
    if (availableStock <= 0) return

    const key = variant?.id ? `${product.id}:${variant.id}` : product.id
    const unitPrice = variant?.priceUsd ?? product.priceUsd
    const displayName = variant ? `${product.name} (${variant.colorName})` : product.name

    set((state) => {
      const existing = state.items.find((item) => item.key === key)
      if (existing) {
        const nextQuantity = Math.min(existing.quantity + 1, availableStock)
        return {
          items: state.items.map((item) =>
            item.key === key
              ? { ...item, quantity: nextQuantity, stock: availableStock }
              : item,
          ),
        }
      }
      return {
        items: [
          ...state.items,
          {
            key,
            productId: product.id,
            productVariantId: variant?.id,
            colorName: variant?.colorName,
            name: displayName,
            emoji: product.emoji,
            priceUsd: unitPrice,
            stock: availableStock,
            quantity: 1,
          },
        ],
      }
    })
  },

  setQuantity: (key, quantity) =>
    set((state) => ({
      items: state.items
        .map((item) =>
          item.key === key
            ? { ...item, quantity: Math.max(0, Math.min(quantity, item.stock)) }
            : item,
        )
        .filter((item) => item.quantity > 0),
    })),

  remove: (key) =>
    set((state) => ({ items: state.items.filter((item) => item.key !== key) })),

  clear: () => set({ items: [] }),
}))

export function cartTotalUsd(items: CartItem[]): number {
  const total = items.reduce((sum, item) => sum + item.priceUsd * item.quantity, 0)
  return Math.round((total + Number.EPSILON) * 100) / 100
}

export function cartUnits(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0)
}
