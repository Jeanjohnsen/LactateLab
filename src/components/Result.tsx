import { Printer } from 'lucide-react'
import { METHOD_IDS, METHODS, type Analysis, type Level, type MethodId } from 'lactatelab'
import { t } from '@/i18n'
import { methodName, mmol, number, range, sayIn, shortStages, unitName, value, withUnit, type Units } from '@/lib/format'
import { useStore } from '@/state/session'
import { GradeMark, LevelKey } from './ui'

const LEVELS: Level[] = ['LT1', 'LT2']

export function Result({ analysis, units }: { analysis: Analysis; units: Units }) {
  const { session, patch } = useStore()
  if (!analysis.curve) {
    return <p className="max-w-prose text-lg text-ink-2">{t.result.empty}</p>
  }
  const say = sayIn(units)
  return (
    <div>
      <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {LEVELS.map((level) => {
          const key = level === 'LT1' ? 'lt1' : 'lt2'
          const th = analysis[key]!
          const verdict = analysis.verdicts[key]
          const ok = verdict.grade !== 'none' && th.intensity !== null
          const choose = (id: MethodId) => patch({ [key]: id })
          const info = METHODS[th.method]
          const tooHigh = ok ? shortStages(analysis, level) : null
          return (
            <section key={level} aria-label={t.level[level].name} data-level={level}>
              <h2 className="flex items-baseline gap-2 text-lg"><LevelKey level={level} />{t.level[level].name}</h2>
              <p className="text-ink-2">{t.level[level].plain}</p>
              {ok ? (
                <>
                  <p className="mt-2 text-[3.5rem] leading-none font-semibold tracking-tight" data-testid={`${key}-value`}>
                    {value(th.intensity!, units)}<span className="ml-1.5 text-2xl font-medium tracking-normal">{unitName(units)}</span>
                  </p>
                  {th.interval && <p className="mt-2 text-lg">{t.result.likely(range(th.interval.low, th.interval.high, units))}</p>}
                  <p className="mt-0.5 text-ink-2">
                    {[
                      th.heartRate !== null && t.result.hr(th.heartRate),
                      session.massKg && units.sport !== 'running' && `${number(th.intensity! / session.massKg, 1)} ${t.units.wattsPerKg}`,
                      th.lactate !== null && `${mmol(th.lactate)} ${t.units.mmol}`,
                    ].filter(Boolean).join(t.listSeparator)}
                  </p>
                </>
              ) : null}
              <div className="mt-3"><GradeMark grade={verdict.grade} /></div>
              <ul className="mt-1 space-y-1">
                {verdict.reasons.map((r, i) => <li key={i}>{t.reason(r, say, analysis.stages)}</li>)}
                {tooHigh && <li className="font-medium">{tooHigh}</li>}
                {verdict.grade === 'firm' && !tooHigh && <li>{t.result.firm}</li>}
                {!tooHigh && level === 'LT1' && verdict.grade === 'shaky' && th.interval && th.interval.low > analysis.stages[0].intensity * 1.02 && (
                  <li>{t.result.easyTip(withUnit(th.interval.low, units))}</li>
                )}
                {ok && info.needsMaximal && th.influence?.withoutLast && (
                  <li className="text-ink-2">{t.result.lastStage(withUnit(th.influence.withoutLast, units))}</li>
                )}
              </ul>
              <label className="mt-3 block text-sm text-ink-2">
                {t.methods.method}
                <select className="field mt-1" value={th.method} onChange={(e) => choose(e.target.value as MethodId)}>
                  {METHOD_IDS.filter((id) => METHODS[id].level === level).map((id) => <option key={id} value={id}>{methodName(id)}</option>)}
                </select>
              </label>
            </section>
          )
        })}
      </div>
      <p className="mt-5 max-w-prose text-sm text-ink-2">{t.result.interval}</p>
      <a className="button button-main mt-4" href="#/report"><Printer size={18} aria-hidden />{t.result.report}</a>
    </div>
  )
}

export function Checks({ analysis, units }: { analysis: Analysis; units: Units }) {
  const say = sayIn(units)
  return (
    <section aria-label={t.checks.title}>
      <h2 className="text-xl">{t.checks.title}</h2>
      {analysis.checks.length === 0 ? (
        <p className="mt-2">{t.checks.good}</p>
      ) : (
        <ul className="mt-3 max-w-prose space-y-3">
          {analysis.checks.map((c) => {
            const { title, text } = t.check(c, say)
            return (
              <li key={c.code} className={`border-l-4 pl-3 ${c.severity === 'note' ? 'border-line' : 'border-alert'}`}>
                <p className="font-medium">{title}</p>
                <p className="text-ink-2">{text}</p>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
