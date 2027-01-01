import type { ReactNode } from 'react'
import { ArrowLeft, Printer } from 'lucide-react'
import { METHODS, zones as zonesOf, type Analysis, type Threshold, type Verdict } from 'lactatelab'
import { Changes } from '@/components/Changes'
import { Figure } from '@/components/Figure'
import { ZoneTable } from '@/components/Zones'
import { t } from '@/i18n'
import { athleteName, dateText, editable, methodName, mmol, number, percent, range, shortSource, unitName, withUnit, type Units } from '@/lib/format'
import { earlierTest } from '@/lib/library'
import { usePair } from '@/lib/useComparison'
import { useStore, type Session } from '@/state/session'

/** Two pages for the athlete: the answer first, how it was found last. */
export function ReportView({ analysis, units, tests }: { analysis: Analysis; units: Units; tests: Session[] | null }) {
  const { session, prefs } = useStore()
  const earlier = earlierTest(tests ?? [], session)
  const pair = usePair(earlier, session, prefs.retestCv)
  const { lt1, lt2, verdicts, curve, stages, baseline } = analysis
  if (!curve || !lt1 || !lt2) {
    return <div className="p-6"><p>{t.report.missing}</p><a className="button mt-3" href="#/test">{t.report.back}</a></div>
  }
  const say = { at: (v: number) => withUnit(v, units), pct: (s: number) => percent(s) }
  const zones = verdicts.lt2.grade === 'none' ? null : zonesOf({
    model: session.zoneModel, sport: session.sport, stages,
    lt1: verdicts.lt1.grade === 'none' ? null : lt1.intensity, lt2: lt2.intensity,
  })
  const pairs: [Threshold, Verdict][] = [[lt1, verdicts.lt1], [lt2, verdicts.lt2]]
  const advice = analysis.checks.filter((c) => c.code !== 'missing-samples')
  const hasRpe = stages.some((s) => s.rpe !== undefined)
  const hasHr = stages.some((s) => s.heartRate !== undefined)

  return (
    <div className="bg-sheet print:bg-white">
      <div className="no-print mx-auto flex max-w-[210mm] flex-wrap gap-2 px-4 py-4">
        <button type="button" className="button button-main" onClick={() => window.print()}><Printer size={18} aria-hidden />{t.report.print}</button>
        <a className="button" href="#/test"><ArrowLeft size={18} aria-hidden />{t.report.back}</a>
      </div>
      <article className="mx-auto max-w-[210mm] bg-paper px-5 py-8 sm:px-[15mm] print:max-w-none print:p-0 print:text-[10.5pt]">
        <header className="flex flex-wrap items-baseline justify-between gap-x-6 border-b-2 border-ink pb-3">
          <h1 className="text-3xl print:text-[20pt]">{athleteName(session).trim() || t.report.title}</h1>
          <p className="text-ink-2">{t.sport[session.sport]}, {dateText(session.date)}</p>
          {session.example && <p className="w-full font-medium text-alert">{t.example.tag}</p>}
        </header>

        <Part title={t.report.summary}>
          <div className="space-y-2 text-lg print:text-[12pt]">
            {pairs.map(([th, v]) => {
              if (v.grade === 'none' || th.intensity === null) return <p key={th.level}>{t.report.none(th.level)} {v.reasons[0] && t.reason(v.reasons[0], say, stages)}</p>
              const hr = th.heartRate === null ? null : t.result.hr(th.heartRate)
              return <p key={th.level}>{(th.level === 'LT1' ? t.report.lt1 : t.report.lt2)(withUnit(th.intensity, units), hr)}</p>
            })}
          </div>
        </Part>

        <div className="keep mt-5"><Figure analysis={analysis} units={units} zones={zones} still /></div>

        {zones && (
          <Part title={t.report.zones}>
            <ZoneTable zones={zones} model={session.zoneModel} units={units} />
            <p className="mt-1.5 text-sm text-ink-2 print:text-[9pt]">{t.zoneNames[session.zoneModel].note}</p>
          </Part>
        )}

        <div className="new-page" />
        <Part title={t.report.sure}>
          <ul className="space-y-1.5">
            {pairs.map(([th, v]) => v.grade !== 'none' && th.interval && (
              <li key={th.level}>{t.report.likely(th.level, range(th.interval.low, th.interval.high, units))} {t.report.sureText[v.grade]}</li>
            ))}
            <li>{t.report.days}</li>
          </ul>
        </Part>

        {earlier && pair && !pair.result.notes.includes('different-sport') && (
          <Part title={t.report.since(dateText(earlier.date))}><Changes result={pair.result} units={units} /></Part>
        )}

        <Part title={t.report.next}>
          <ul className="space-y-1.5">
            {advice.map((c) => {
              const { title, text } = t.check(c, say)
              return <li key={c.code}><span className="font-medium">{title}.</span> {text}</li>
            })}
            <li>{t.report.same}</li>
          </ul>
        </Part>

        <Part title={t.report.data}>
          <table className="table max-w-xl">
            <thead>
              <tr>
                <th>{units.sport === 'running' && units.running !== 'speed' ? t.sheet.pace : t.zones.effort}, {unitName(units)}</th>
                <th>{t.sheet.lactate}, {t.units.mmol}</th>
                {hasHr && <th>{t.sheet.heartRate}, {t.units.bpm}</th>}
                {hasRpe && <th>{t.sheet.rpe}</th>}
              </tr>
            </thead>
            <tbody>
              {baseline?.source === 'rest' && <tr><td>{t.sheet.rest}</td><td>{mmol(baseline.value)}</td>{hasHr && <td />}{hasRpe && <td />}</tr>}
              {stages.map((s) => (
                <tr key={s.intensity}>
                  <td>{editable(s.intensity, units)}</td><td>{mmol(s.lactate)}</td>
                  {hasHr && <td>{s.heartRate !== undefined && number(s.heartRate)}</td>}{hasRpe && <td>{s.rpe !== undefined && number(s.rpe)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {session.notes.trim() && <p className="mt-3 whitespace-pre-line"><span className="font-medium">{t.report.notes}:</span> {session.notes}</p>}
        </Part>

        <Part title={t.report.how}>
          <p>{t.report.protocol(session.stageMinutes, t.sheet.meters[session.meter])}</p>
          {pairs.map(([th]) => <p key={th.level}>{t.report.methodLine(th.level, methodName(th.method), shortSource(METHODS[th.method].reference.text))}</p>)}
        </Part>
        <footer className="mt-6 border-t border-line pt-3 text-sm text-ink-2 print:text-[9pt]">
          <p>{t.report.medical}</p>
          <p>{t.report.made}</p>
        </footer>
      </article>
    </div>
  )
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="keep mt-6"><h2 className="mb-2 text-xl print:text-[13pt]">{title}</h2>{children}</section>
)
