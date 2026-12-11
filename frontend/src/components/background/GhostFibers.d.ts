import type { CSSProperties } from 'react'

export type GhostFibersGradient = 'depth' | 'along' | 'across'
export type GhostFibersStyle = 'dots' | 'dashes' | 'lines'
export type GhostFibersHover = 'focus' | 'part' | 'none'

export interface GhostFibersProps {
  glowColor?: string
  lineColor?: string
  secondaryColor?: string
  gradient?: GhostFibersGradient
  layers?: number
  waves?: number
  twist?: number
  volume?: number
  spread?: number
  scale?: number
  rotation?: number
  perspective?: number
  threads?: number
  density?: number
  thickness?: number
  fiberStyle?: GhostFibersStyle
  tips?: number
  foldGlow?: number
  speed?: number
  flow?: number
  rollSpeed?: number
  depthOfField?: number
  focusDepth?: number
  particles?: number
  sparkle?: number
  glow?: number
  brightness?: number
  vignette?: number
  grain?: number
  mouseInteraction?: boolean
  hoverEffect?: GhostFibersHover
  mouseStrength?: number
  pulseOnClick?: boolean
  intro?: boolean
  lightMode?: boolean
  paused?: boolean
  dpr?: number
  className?: string
  style?: CSSProperties
  onError?: (error: Error) => void
}

export default function GhostFibers(props: GhostFibersProps): JSX.Element
