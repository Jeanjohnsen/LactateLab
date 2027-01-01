import { useState } from 'react'
import { METHODS, type Analysis, type Level, type MethodId, type Threshold } from 'lactatelab'
import { t } from '@/i18n'
import { methodName, range, shortSource, value, withUnit, type Units } from '@/lib/format'
import { useAllMethods } from '@/lib/useAnalysis'
import { useStore } from '@/state/session'
import { levelColor, scale } from '@/lib/chart'
import { LevelKey } from './ui'

/** Every method on one shared ruler, so that the spread between them can be seen and not only read. */
export function Methods({ units }: { units: Units }) {
  const [open, setOpen] = useState(false)
  return (
    <section aria-label={t.methods.title}>
      <details onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="min-h-11 text-xl font-semibold">{t.methods.title}</summary>
        <p className="mt-1 max-w-prose text-ink-2">{t.methods.intro}</p>
        {open && <MethodList units={units} />}
      </details>
    </section>
  )
}

function MethodList({ units }: { units: Units }) {
  const { session, patch } = useStore()
  const analysis = useAllMethods(session)
  if (!analysis.curve) return <p className="mt-3">{t.result.empty}</p>
  const proxy = analysis.fatMaxProxy
  return (
    <div className="mt-4 space-y-8">
      {(['LT1', 'LT2'] as Level[]).map((level) => (
        <div key={level}>
          <h3 className="flex items-baseline gap-2 text-lg"><LevelKey level={level} />{t.level[level].name}</h3>
          <ul>
            {analysis.thresholds.filter((m) => m.level === level).map((m) => (
              <MethodRow key={m.method} m={m} analysis={analysis} units={units}
                used={session[level === 'LT1' ? 'lt1' : 'lt2'] === m.method}
                onUse={(id) => patch({ [level === 'LT1' ? 'lt1' : 'lt2']: id })} />
            ))}
          </ul>
        </div>
      ))}
      {proxy && (
        <div className="max-w-prose">
          <h3 className="text-lg">{t.methods.fatmax}: {withUnit(proxy.intensity, units)}</h3>
          <p className="text-ink-2">
            {t.methods.fatmaxText}{' '}
            <a className="underline underline-offset-4" href="https://doi.org/10.1055/s-2003-45231" target="_blank" rel="noreferrer">Achten, Jeukendrup, 2004</a>
          </p>
        </div>
      )}
    </div>
  )
}

function MethodRow({ m, analysis, units, used, onUse }: {
  m: Threshold; analysis: Analysis; units: Units; used: boolean; onUse: (id: MethodId) => void
}) {
  const info = METHODS[m.method]
  const { stages } = analysis
  const x = scale(stages[0].intensity, stages[stages.length - 1].intensity, 0, 100)
  return (
    <li className="grid gap-x-5 gap-y-1 border-b border-line py-3 sm:grid-cols-[1fr_15rem]">
      <div>
        <p className="font-medium">{methodName(m.method)}</p>
        <p className="text-sm text-ink-2">{t.method[m.method]}</p>
        <p className="text-sm text-ink-2">
          {info.reference.doi
            ? <a className="underline underline-offset-4" href={`https://doi.org/${info.reference.doi}`} target="_blank" rel="noreferrer">{shortSource(info.reference.text)}</a>
            : shortSource(info.reference.text)}
        </p>
      </div>
      <div>
        {m.intensity === null ? <p>{t.noAnswer[m.reason ?? 'not-reached']}</p> : (
          <>
            <p><span className="text-lg font-semibold">{withUnit(m.intensity, units)}</span>{m.interval && <span className="text-ink-2"> ({range(m.interval.low, m.interval.high, units)})</span>}</p>
            <svg aria-hidden viewBox="0 0 100 14" preserveAspectRatio="none" className="mt-1 h-3.5 w-full overflow-visible">
              <line x1={0} x2={100} y1={7} y2={7} stroke="var(--line)" vectorEffect="non-scaling-stroke" />
              {m.interval && <rect x={x(m.interval.low)} width={Math.max(0.5, x(m.interval.high) - x(m.interval.low))} y={3} height={8} fill={levelColor(m.level)} opacity={0.3} />}
              <line x1={x(m.intensity)} x2={x(m.intensity)} y1={0} y2={14} stroke={levelColor(m.level)} strokeWidth={3} vectorEffect="non-scaling-stroke" />
            </svg>
            <p className="flex justify-between text-sm text-ink-2" aria-hidden><span>{value(stages[0].intensity, units)}</span><span>{value(stages[stages.length - 1].intensity, units)}</span></p>
          </>
        )}
        {used ? <p className="mt-1 font-medium">{t.methods.inUse}</p> : (
          <button type="button" className="button mt-1" onClick={() => onUse(m.method)}>{t.methods.use(methodName(m.method))}</button>
        )}
      </div>
    </li>
  )
}
