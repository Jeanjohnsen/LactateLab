import type { Scale } from '@/lib/chart'
import { value, type Units } from '@/lib/format'

/** The stages are the ticks: they are the efforts the athlete actually did. Leaves out those that would collide. */
export function StageTicks({ at, x, y, units }: { at: number[]; x: Scale; y: number; units: Units }) {
  const labels = at.map((v) => ({ v, px: x(v), text: value(v, units) }))
  const space = Math.max(...labels.map((l) => l.text.length)) * 8 + 10
  let free = Infinity
  const shown = new Set<number>()
  for (const l of [...labels].reverse()) {
    if (free - l.px < space) continue
    shown.add(l.v)
    free = l.px
  }
  return (
    <g className="fill-ink-2 text-[13px]">
      {labels.map((l) => (
        <g key={l.v}>
          <line x1={l.px} x2={l.px} y1={y} y2={y + 5} stroke="var(--ink-2)" />
          {shown.has(l.v) && <text x={l.px} y={y + 19} textAnchor="middle">{l.text}</text>}
        </g>
      ))}
    </g>
  )
}
