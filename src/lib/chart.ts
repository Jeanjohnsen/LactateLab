// The arithmetic both charts share.

import { useEffect, useRef, useState } from 'react'
import type { Level } from 'lactatelab'

/** The width of the element, so that text in the chart keeps its size on a phone. */
export function useWidth(initial: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(initial)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(260, Math.round(entry.contentRect.width))))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

export type Scale = (v: number) => number

export const scale = (d0: number, d1: number, r0: number, r1: number): Scale => (v) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0)

export const line = (points: [number, number][]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('')

export function sampleCurve(predict: (x: number) => number, from: number, to: number, x: Scale, y: Scale, floor: number): string {
  const n = 80
  return line(Array.from({ length: n + 1 }, (_, i) => {
    const v = from + ((to - from) * i) / n
    return [x(v), y(Math.max(floor, predict(v)))]
  }))
}

export const lactateTicks = (max: number) => {
  const step = max <= 6 ? 1 : max <= 13 ? 2 : 4
  return Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step)
}

export const levelColor = (level: Level) => (level === 'LT1' ? 'var(--lt1)' : 'var(--lt2)')

/** One ramp from easy to hard, spread over however many zones there are. */
export const zoneStep = (number: number, count: number) => (count <= 1 ? 1 : Math.round(((number - 1) / (count - 1)) * 4) + 1)
