import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Analysis, Level, Threshold, Zone } from 'lactatelab'
import { t } from '@/i18n'
import { mmol, unitName, withUnit, type Units } from '@/lib/format'
import { lactateTicks, levelColor, line, sampleCurve, scale, useWidth, zoneStep } from '@/lib/chart'
import { StageTicks } from './StageTicks'

interface Props {
  analysis: Analysis
  units: Units
  zones: Zone[] | null
  /** Draw the lines each method used. */
  how?: boolean
  /** For paper: a fixed width and no pointer. */
  still?: boolean
}

interface Stop {
  x: number
  title: string
  lines: [name: string, value: string][]
}

const LEFT = 34
const RIGHT = 12
const TOP = 50
const FLOOR = 0

/**
 * Curve, heart rate and zones over one shared axis, with each threshold running through all of them as a band. The
 * width of the band is the point: a threshold from a few drops of blood is a range, not a line.
 */
export function Figure({ analysis, units, zones, how = false, still = false }: Props) {
  const [ref, measured] = useWidth(680)
  const [active, setActive] = useState<number | null>(null)
  const { stages, curve, baseline, verdicts } = analysis
  if (!curve) return null
  const width = still ? 680 : measured
  // Lower on paper, so that the chart and seven zones share the first page with a long name and a warning.
  const plot = still ? 160 : width < 480 ? 210 : 270
  const bottom = TOP + plot
  const withHr = stages.filter((s) => s.heartRate !== undefined)
  const hrHeight = withHr.length > 1 ? 64 : 0
  const hrTop = bottom + 30
  const zoneTop = hrHeight ? hrTop + hrHeight + 12 : bottom + 12
  const zoneHeight = zones ? 26 : 0
  const axis = zoneTop + zoneHeight + (zones ? 2 : -10)
  const height = axis + 44

  const first = stages[0].intensity
  const last = stages[stages.length - 1].intensity
  const pad = (last - first) * 0.05
  const x = scale(first - pad, last + pad, LEFT, width - RIGHT)
  const top = Math.max(...stages.map((s) => s.lactate), baseline?.value ?? 0) * 1.06
  const y = scale(FLOOR, top, bottom, TOP)
  const hrs = withHr.map((s) => s.heartRate!)
  const hrLow = Math.min(...hrs)
  const hrHigh = Math.max(...hrs)
  const yHr = scale(hrLow, hrHigh, hrTop + hrHeight - 8, hrTop + 8)
  const suspect = analysis.checks.find((c) => c.code === 'suspect-sample')

  const marks = [analysis.lt1, analysis.lt2].filter(
    (m): m is Threshold & { intensity: number } => !!m && m.intensity !== null && verdicts[m.level === 'LT1' ? 'lt1' : 'lt2'].grade !== 'none',
  )
  const text = (level: Level) => {
    const m = marks.find((v) => v.level === level)
    return m ? withUnit(m.intensity, units) : t.grade.none
  }

  const stops: Stop[] = [
    ...stages.map((s, i): Stop => ({
      x: s.intensity,
      title: `${t.sheet.stage(i + 1)}: ${withUnit(s.intensity, units)}`,
      lines: [
        [t.chart.sample, `${mmol(s.lactate)} ${t.units.mmol}`],
        [t.chart.curve, mmol(Math.max(FLOOR, curve.predict(s.intensity)))],
        ...(s.heartRate !== undefined ? [[t.sheet.heartRate, `${Math.round(s.heartRate)} ${t.units.bpm}`] as [string, string]] : []),
      ],
    })),
    ...marks.map((m): Stop => ({
      x: m.intensity,
      title: `${t.level[m.level].short}: ${withUnit(m.intensity, units)}`,
      lines: [
        [t.sheet.lactate, `${mmol(m.lactate ?? 0)} ${t.units.mmol}`],
        ...(m.heartRate !== null ? [[t.sheet.heartRate, `${Math.round(m.heartRate)} ${t.units.bpm}`] as [string, string]] : []),
      ],
    })),
  ].sort((a, b) => a.x - b.x)
  const stop = active === null ? null : stops[Math.min(active, stops.length - 1)]

  const point = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    let best = 0
    stops.forEach((s, i) => {
      if (Math.abs(x(s.x) - px) < Math.abs(x(stops[best].x) - px)) best = i
    })
    setActive(best)
  }
  const step = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (e.key === 'Escape') setActive(null)
    if (!d) return
    e.preventDefault()
    setActive((a) => Math.min(stops.length - 1, Math.max(0, a === null ? 0 : a + d)))
  }

  return (
    <div ref={ref} className="relative">
      <svg
        role="img"
        aria-label={t.chart.describe(text('LT1'), text('LT2'))}
        viewBox={`0 0 ${width} ${height}`}
        width={still ? '100%' : width}
        height={still ? undefined : height}
        tabIndex={still ? undefined : 0}
        className="block max-w-full touch-pan-y select-none"
        {...(!still && { onPointerMove: point, onPointerDown: point, onPointerLeave: () => setActive(null), onKeyDown: step, onBlur: () => setActive(null) })}
      >
        {/* Likely ranges, through every strip */}
        {marks.map((m) => m.interval && (
          <rect key={m.level} data-band={m.level} x={x(m.interval.low)} width={Math.max(2, x(m.interval.high) - x(m.interval.low))}
            y={TOP - 4} height={zoneTop - TOP - 4} fill={levelColor(m.level)} opacity={0.14} />
        ))}

        {lactateTicks(top).map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} stroke="var(--line)" />
            <text x={LEFT - 8} y={y(v) + 4} textAnchor="end" className="fill-ink-2 text-[13px]">{v}</text>
          </g>
        ))}
        <text x={0} y={12} className="fill-ink-2 text-[13px]">{t.chart.lactate}</text>

        {/* Thresholds */}
        {marks.map((m, i) => {
          const px = x(m.intensity)
          const label = `${t.level[m.level].short} ${withUnit(m.intensity, units)}`
          const room = label.length * 8 + 12
          // LT1 steps to the left of its line when LT2 comes too close on the right.
          const next = m.level === 'LT1' ? marks.find((v) => v.level === 'LT2') : undefined
          const flip = px + room > (next && x(next.intensity) > px ? x(next.intensity) : width) && px - room > LEFT
          const row = m.level === 'LT1' ? 42 : 24
          return (
            <g key={m.level} data-i={i}>
              <line x1={px} x2={px} y1={row - 12} y2={zoneTop - 4} stroke={levelColor(m.level)} strokeWidth={2} />
              <text x={flip ? px - 7 : px + 7} y={row} textAnchor={flip ? 'end' : 'start'} className="fill-ink text-[15px] font-semibold"
                stroke="var(--paper)" strokeWidth={4} paintOrder="stroke">{label}</text>
            </g>
          )
        })}

        {how && marks.flatMap((m) => (m.construction?.lines ?? []).map((points, k) => (
          <path key={`${m.level}${k}`} d={line(points.map(([a, b]) => [x(a), y(b)]))} fill="none" stroke={levelColor(m.level)}
            strokeWidth={1.5} strokeDasharray="6 4" />
        )))}

        <path d={sampleCurve(curve.predict, curve.xMin, curve.xMax, x, y, FLOOR)} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" />
        {baseline?.source === 'rest' && (
          <g>
            <circle cx={LEFT} cy={y(baseline.value)} r={4} fill="var(--paper)" stroke="var(--ink)" strokeWidth={2} />
            {y(baseline.value) - y(stages[0].lactate) > -40 && (
              <text x={LEFT + 9} y={y(baseline.value) - 10} className="fill-ink-2 text-[13px]">{t.chart.rest(mmol(baseline.value))}</text>
            )}
          </g>
        )}
        {stages.map((s) => (
          <circle key={s.intensity} cx={x(s.intensity)} cy={y(s.lactate)} r={4.5} fill="var(--ink)" stroke="var(--paper)" strokeWidth={2} />
        ))}
        {suspect && (
          <circle cx={x(suspect.intensity)} cy={y(suspect.measured)} r={11} fill="none" stroke="var(--alert)" strokeWidth={2} />
        )}

        {hrHeight > 0 && (
          <g>
            <text x={0} y={hrTop - 8} className="fill-ink-2 text-[13px]" stroke="var(--paper)" strokeWidth={4} paintOrder="stroke">{t.chart.heartRate}</text>
            {[hrLow, hrHigh].map((v) => (
              <g key={v}>
                <line x1={LEFT} x2={width - RIGHT} y1={yHr(v)} y2={yHr(v)} stroke="var(--line)" />
                <text x={LEFT - 8} y={yHr(v) + 4} textAnchor="end" className="fill-ink-2 text-[13px]">{Math.round(v)}</text>
              </g>
            ))}
            <path d={line(withHr.map((s) => [x(s.intensity), yHr(s.heartRate!)]))} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeLinejoin="round" />
          </g>
        )}

        {zones?.map((z) => {
          const from = Math.max(first - pad, z.from ?? -Infinity)
          const to = Math.min(last + pad, z.to ?? Infinity)
          if (to <= from) return null
          const w = x(to) - x(from) - 2
          const shade = zoneStep(z.number, zones.length)
          return (
            <g key={z.number}>
              <rect x={x(from) + 1} y={zoneTop} width={Math.max(0, w)} height={zoneHeight} fill={`var(--zone-${shade})`} />
              {w > 16 && (
                <text x={x(from) + 1 + w / 2} y={zoneTop + 18} textAnchor="middle" fill={`var(--on-zone-${shade})`} className="text-[14px] font-medium">{z.number}</text>
              )}
            </g>
          )
        })}

        <line x1={LEFT} x2={width - RIGHT} y1={axis} y2={axis} stroke="var(--ink-2)" />
        <StageTicks at={stages.map((s) => s.intensity)} x={x} y={axis} units={units} />
        <text x={width - RIGHT} y={axis + 38} textAnchor="end" className="fill-ink-2 text-[13px]">
          {units.sport === 'running' && units.running !== 'speed' ? t.sheet.pace : t.sheet.effort[units.sport]}, {unitName(units)}
        </text>

        {stop && <line x1={x(stop.x)} x2={x(stop.x)} y1={TOP} y2={axis} stroke="var(--ink)" strokeWidth={1} />}
      </svg>
      {stop && (
        <div
          className="pointer-events-none absolute top-16 z-10 w-max max-w-60 rounded-sm bg-ink px-3 py-2 text-sm text-paper"
          style={x(stop.x) > width / 2 ? { right: width - x(stop.x) + 10 } : { left: x(stop.x) + 10 }}
        >
          <p className="font-semibold">{stop.title}</p>
          <dl className="grid grid-cols-[auto_auto] gap-x-3">
            {stop.lines.map(([name, v]) => (
              <div key={name} className="contents"><dt className="opacity-80">{name}</dt><dd className="text-right font-medium">{v}</dd></div>
            ))}
          </dl>
        </div>
      )}
    </div>
  )
}
