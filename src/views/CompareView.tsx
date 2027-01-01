import { useState } from 'react'
import { Changes, SameEffortTable } from '@/components/Changes'
import { CompareFigure } from '@/components/CompareFigure'
import { Field, NumberField, type Notify } from '@/components/ui'
import { t } from '@/i18n'
import { athleteName, dateText } from '@/lib/format'
import { byDate, earlierTest, library } from '@/lib/library'
import { usePair } from '@/lib/useComparison'
import { examples } from '@/state/examples'
import { toStepTest, useStore, type Session } from '@/state/session'

export function CompareView({ tests, reload, notify }: { tests: Session[] | null; reload: () => Promise<void>; notify: Notify }) {
  const { session, prefs, setPrefs } = useStore()
  const [picked, setPicked] = useState<{ a?: string; b?: string }>({})
  const usable = toStepTest(session).stages.length > 3
  const all = [...(usable ? [session] : []), ...[...(tests ?? [])].sort(byDate).filter((s) => !usable || s.id !== session.id)]
  const later = all.find((s) => s.id === picked.b) ?? all[0]
  const earlier = all.find((s) => s.id === picked.a) ?? (later && (earlierTest(all, later) ?? all.find((s) => s.id !== later.id)))
  const pair = usePair(earlier, later, prefs.retestCv)

  const addExamples = async () => {
    const store = await library()
    for (const s of examples()) await store.save({ ...s, savedAt: new Date().toISOString() })
    await reload()
  }

  const title = (s: Session) =>
    [...(usable && s.id === session.id ? [t.compare.current] : []), dateText(s.date), athleteName(s).trim() || t.library.unnamed, t.sport[s.sport]].join(', ')

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl">{t.compare.title}</h1>
      <p className="mt-1 max-w-prose text-ink-2">{t.compare.intro}</p>
      {all.length < 2 || !pair || !earlier || !later ? (
        <div className="mt-6">
          <p className="max-w-prose">{t.compare.empty}</p>
          <button type="button" className="button button-main mt-3" onClick={() => void addExamples().catch(() => notify(t.library.failed))}>{t.compare.addExamples}</button>
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {([['a', t.compare.before, earlier], ['b', t.compare.after, later]] as const).map(([key, label, s]) => (
              <Field key={key} label={label}>
                {(id) => (
                  <select id={id} className="field" value={s.id} onChange={(e) => setPicked({ a: earlier.id, b: later.id, [key]: e.target.value })}>
                    {all.map((o) => <option key={o.id} value={o.id}>{title(o)}</option>)}
                  </select>
                )}
              </Field>
            ))}
          </div>
          <CompareResult pair={pair} earlier={earlier} later={later} />
          <div className="mt-10 max-w-sm">
            <NumberField label={t.compare.own} hint={t.compare.ownHint} value={prefs.retestCv} onChange={(retestCv) => setPrefs({ retestCv })} />
          </div>
        </>
      )}
    </div>
  )
}

function CompareResult({ pair, earlier, later }: { pair: NonNullable<ReturnType<typeof usePair>>; earlier: Session; later: Session }) {
  const { prefs } = useStore()
  const { before, after, result } = pair
  const units = { sport: later.sport, running: prefs.runningUnit }
  const comparable = !result.notes.includes('different-sport')
  return (
    <div className="mt-8 space-y-10">
      {result.notes.length > 0 && (
        <ul className="max-w-prose space-y-2">
          {result.notes.map((n) => <li key={n} className="border-l-4 border-alert pl-3">{t.compareNotes[n]}</li>)}
        </ul>
      )}
      {comparable && (
        <>
          <Changes result={result} units={units} />
          <section aria-label={t.compare.chart}>
            <h2 className="mb-3 text-xl">{t.compare.chart}</h2>
            <CompareFigure before={before} after={after} changes={[result.lt1, result.lt2]} units={units} names={[dateText(earlier.date), dateText(later.date)]} />
            <p className="text-sm text-ink-2">{t.compare.band}</p>
          </section>
          {result.sameEffort.length > 0 && (
            <section aria-label={t.compare.same}>
              <h2 className="text-xl">{t.compare.same}</h2>
              <p className="mt-1 mb-3 max-w-prose text-ink-2">{t.compare.sameText}</p>
              <SameEffortTable rows={result.sameEffort} units={units} />
            </section>
          )}
        </>
      )}
    </div>
  )
}
