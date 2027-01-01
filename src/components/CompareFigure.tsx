import type { Analysis, Change } from 'lactatelab'
import { en as t } from '@/i18n'
import { unitName, type Units } from '@/lib/format'
import { lactateTicks, levelColor, sampleCurve, scale, useWidth } from '@/lib/chart'
import { StageTicks } from './StageTicks'

interface Props {
  before: Analysis
  after: Analysis
  changes: Change[]
  units: Units
  names: [before: string, after: string]
  still?: boolean
}

const LEFT = 34
const RIGHT = 12

/**
 * Both curves, and under them one row per threshold: the grey band is what two tests of an unchanged athlete can
 * differ, so a filled dot outside it is a change worth believing.
 */
export function CompareFigure({ before, after, changes, units, names, still = false }: Props) {
  const [ref, measured] = useWidth(680)
  if (!before.curve || !after.curve) return null
  const width = still ? 680 : measured
  const all = [...before.stages, ...after.stages]
  const low = Math.min(...all.map((s) => s.intensity))
  const high = Math.max(...all.map((s) => s.intensity))
  const pad = (high - low) * 0.05
  const x = scale(low - pad, high + pad, LEFT, width - RIGHT)
  const TOP = 48
  const bottom = TOP + 210
  const top = Math.max(...all.map((s) => s.lactate)) * 1.06
  const y = scale(0, top, bottom, TOP)
  const rows = changes.filter((c) => c.before?.intensity != null && c.after?.intensity != null && c.needed !== null)
  const rowY = (i: number) => bottom + 30 + i * 38
  const axis = bottom + 18 + rows.length * 38
  const inside = (v: number) => Math.min(width - RIGHT, Math.max(LEFT, v))
  return (
    <div ref={ref}>
      <svg role="img" aria-label={`${t.compare.chart}. ${names[0]}, ${names[1]}.`} viewBox={`0 0 ${width} ${axis + 44}`}
        width={still ? '100%' : width} height={still ? undefined : axis + 44} className="block max-w-full">
        <g className="fill-ink text-[14px]">
          <line x1={0} x2={18} y1={8} y2={8} stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="5 3" />
          <circle cx={9} cy={8} r={4} fill="var(--paper)" stroke="var(--ink-2)" strokeWidth={2} />
          <text x={25} y={13}>{names[0]}</text>
          <line x1={width / 2} x2={width / 2 + 18} y1={8} y2={8} stroke="var(--ink)" strokeWidth={2} />
          <circle cx={width / 2 + 9} cy={8} r={4.5} fill="var(--ink)" />
          <text x={width / 2 + 25} y={13}>{names[1]}</text>
        </g>
        <text x={0} y={36} className="fill-ink-2 text-[13px]">{t.chart.lactate}</text>
        {lactateTicks(top).map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} stroke="var(--line)" />
            <text x={LEFT - 8} y={y(v) + 4} textAnchor="end" className="fill-ink-2 text-[13px]">{v}</text>
          </g>
        ))}
        <path d={sampleCurve(before.curve.predict, before.curve.xMin, before.curve.xMax, x, y, 0)} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="5 3" />
        <path d={sampleCurve(after.curve.predict, after.curve.xMin, after.curve.xMax, x, y, 0)} fill="none" stroke="var(--ink)" strokeWidth={2} />
        {before.stages.map((s) => <circle key={s.intensity} cx={x(s.intensity)} cy={y(s.lactate)} r={4} fill="var(--paper)" stroke="var(--ink-2)" strokeWidth={2} />)}
        {after.stages.map((s) => <circle key={s.intensity} cx={x(s.intensity)} cy={y(s.lactate)} r={4.5} fill="var(--ink)" stroke="var(--paper)" strokeWidth={2} />)}

        {rows.map((c, i) => {
          const a = c.before!.intensity!
          const b = c.after!.intensity!
          const from = inside(x(a * (1 - c.needed!)))
          const to = inside(x(a * (1 + c.needed!)))
          return (
            <g key={c.level}>
              <rect x={from} width={to - from} y={rowY(i) - 11} height={22} fill="var(--line)" />
              <line x1={x(a)} x2={x(b)} y1={rowY(i)} y2={rowY(i)} stroke={levelColor(c.level)} strokeWidth={2} />
              <circle cx={x(a)} cy={rowY(i)} r={5} fill="var(--paper)" stroke={levelColor(c.level)} strokeWidth={2} />
              <circle cx={x(b)} cy={rowY(i)} r={6} fill={levelColor(c.level)} stroke="var(--paper)" strokeWidth={2} />
              <text x={0} y={rowY(i) + 5} className="fill-ink text-[14px] font-medium">{t.level[c.level].short}</text>
            </g>
          )
        })}
        <line x1={LEFT} x2={width - RIGHT} y1={axis} y2={axis} stroke="var(--ink-2)" />
        <StageTicks at={[...new Set(all.map((s) => s.intensity))].sort((p, q) => p - q)} x={x} y={axis} units={units} />
        <text x={width - RIGHT} y={axis + 38} textAnchor="end" className="fill-ink-2 text-[13px]">
          {units.sport === 'running' && units.running !== 'speed' ? t.sheet.pace : t.sheet.effort[units.sport]}, {unitName(units)}
        </text>
      </svg>
    </div>
  )
}
