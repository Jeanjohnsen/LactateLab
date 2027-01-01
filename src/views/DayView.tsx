import { useEffect, useRef, useState } from 'react'
import { Delete, Pause, Play, Square, X } from 'lucide-react'
import { clock, type Sport } from 'lactatelab'
import { Choice, Dialog, Field, NumberField, type Notify } from '@/components/ui'
import { en as t } from '@/i18n'
import { cue, unlockSound, useScreenOn } from '@/lib/cue'
import { finishedStages, fromDigits, moment, type Moment } from '@/lib/day'
import { editable, parse, withUnit, type Units } from '@/lib/format'
import { effortOf, noSample, toSession, useDay, type Day } from '@/state/day'
import { useStore } from '@/state/session'

export function DayView({ notify }: { notify: Notify }) {
  const { day } = useDay()
  return day ? <Running day={day} notify={notify} /> : <SetUp />
}

const SPORTS: Sport[] = ['cycling', 'running', 'rowing']

function SetUp() {
  const { session, prefs, setPrefs } = useStore()
  const { setUp } = useDay()
  const [sport, setSport] = useState<Sport>(session.sport)
  const [athlete, setAthlete] = useState(session.example ? '' : session.athlete)
  const plan = prefs.protocols[sport]
  const units: Units = { sport, running: prefs.runningUnit }
  const stepUnit = sport === 'running' ? t.units.speed : t.units.watts
  const setPlan = (c: Partial<typeof plan>) => setPrefs({ protocols: { ...prefs.protocols, [sport]: { ...plan, ...c } } })
  const ready = plan.first > 0 && plan.step > 0 && plan.minutes > 0 && plan.pause >= 0
  const stages = ready ? [0, 1, 2].map((i) => withUnit(effortOf(plan, i), units)).join(', ') : ''
  const start = () => {
    unlockSound()
    setUp(sport, athlete, plan)
  }
  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl">{t.day.title}</h1>
      <p className="mt-1 text-ink-2">{t.day.intro}</p>
      <div className="mt-6 space-y-4">
        <Choice label={t.sheet.sport} hideLabel value={sport} options={SPORTS.map((s) => [s, t.sport[s]])} onChange={setSport} />
        <Field label={t.sheet.athlete}>
          {(id) => <input id={id} className="field" value={athlete} placeholder={t.sheet.athletePlaceholder} autoComplete="off" onChange={(e) => setAthlete(e.target.value)} />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <NumberField key={`f${sport}${prefs.runningUnit}`} label={`${t.day.first}, ${sport === 'running' ? t.units[prefs.runningUnit] : t.units.watts}`} value={plan.first || null}
            show={(v) => editable(v, units)} read={(s) => parse(s, units)} onChange={(v) => setPlan({ first: v ?? 0 })} />
          <NumberField key={`s${sport}`} label={`${t.day.step}, ${stepUnit}`} value={plan.step || null} onChange={(v) => setPlan({ step: v ?? 0 })} />
          <NumberField key={`m${sport}`} label={t.day.minutes} value={plan.minutes || null} onChange={(v) => setPlan({ minutes: v ?? 0 })} />
          <NumberField key={`p${sport}`} label={t.day.pause} hint={t.day.pauseHint} value={plan.pause} onChange={(v) => setPlan({ pause: v ?? 0 })} />
        </div>
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5">
          <input type="checkbox" className="size-5 accent-(--action)" checked={prefs.sound} onChange={(e) => setPrefs({ sound: e.target.checked })} />
          {t.day.sound}
        </label>
        {ready && <p className="text-ink-2">{t.day.planText(stages, plan.minutes)}</p>}
        <button type="button" className="button button-main min-h-14 w-full text-lg" disabled={!ready} onClick={start}>{t.day.start}</button>
      </div>
    </div>
  )
}

type Entry = { kind: 'rest' } | { kind: 'lactate' | 'heartRate'; stage: number }

/** What the next number typed is most likely to be: a sample that is due, otherwise the heart rate of this stage. */
function expected(day: Day, now: Moment | null): Entry | null {
  if (!now) return { kind: 'rest' }
  const due = day.stopped ? day.stopped.stage + 1 : finishedStages(now)
  for (let i = 0; i < due; i++) {
    const s = day.samples[i] ?? noSample
    if (s.lactate === null && !s.skipped) return { kind: 'lactate', stage: i }
  }
  if (day.stopped) return null
  const current = day.samples[now.stage] ?? noSample
  return current.heartRate === null ? { kind: 'heartRate', stage: now.stage } : null
}

function Running({ day, notify }: { day: Day; notify: Notify }) {
  const { prefs, session, replace, undo } = useStore()
  const { setRest, begin, setSample, toggleHold, stop, unstop, leave } = useDay()
  const [now, setNow] = useState(() => Date.now())
  const [chosen, setChosen] = useState<Entry | null>(null)
  const [digits, setDigits] = useState('')
  const [leaving, setLeaving] = useState(false)
  const units: Units = { sport: day.sport, running: prefs.runningUnit }
  const { plan, stopped } = day
  const m = day.clock ? moment(day.clock, plan, now) : null
  const held = day.clock?.heldAt != null

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(timer)
  }, [])
  useScreenOn(true)

  // Cues on every change of phase: one beep to get ready, three to sample, one long one to go.
  const key = m && !stopped ? `${m.stage} ${m.phase}` : null
  const before = useRef(key)
  useEffect(() => {
    if (key === before.current) return
    const first = before.current === null
    before.current = key
    if (!key || !prefs.sound || first) return
    const phase = key.split(' ')[1]
    if (phase === 'ready') cue(1)
    else if (phase === 'pause' || plan.pause === 0) cue(3)
    else cue(1, 0.6)
  }, [key, plan.pause, prefs.sound])

  const entry = chosen ?? expected(day, m)
  const effort = (stage: number) => withUnit(effortOf(plan, stage), units)
  const isHr = entry?.kind === 'heartRate'
  const typed = digits === '' ? null : isHr ? Number(digits) : fromDigits(digits)
  const shown = typed === null ? '' : isHr ? String(typed) : typed.toFixed(1)
  const sensible = typed !== null && typed > 0 && (isHr ? typed >= 30 && typed <= 250 : typed <= 35)

  const done = (act: () => void) => {
    act()
    setDigits('')
    setChosen(null)
  }
  const save = () => {
    if (!entry || !sensible) return
    done(() => {
      if (entry.kind === 'rest') setRest(typed)
      else if (entry.kind === 'lactate') setSample(entry.stage, { lactate: typed, skipped: false })
      else setSample(entry.stage, { heartRate: typed })
    })
  }
  /** First tap: the lactate of that stage. Second: its heart rate. Third: back to what is due. */
  const pick = (stage: number) => {
    setDigits('')
    setChosen((c) => (c?.kind === 'lactate' && c.stage === stage ? { kind: 'heartRate', stage } : c?.kind === 'heartRate' && c.stage === stage ? null : { kind: 'lactate', stage }))
  }
  const press = (d: string) => setDigits((v) => (v.length < 3 ? v + d : v))

  // The same keypad on a laptop.
  const keys = useRef({ press, save })
  useEffect(() => {
    keys.current = { press, save }
  })
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      if (/^\d$/.test(e.key)) keys.current.press(e.key)
      else if (e.key === 'Backspace') setDigits((v) => v.slice(0, -1))
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) keys.current.save()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])

  const finish = () => {
    const { day: latest } = useDay.getState()
    if (!latest) return
    const keep = session.example ? {} : { massKg: session.massKg }
    replace(toSession(latest, { ...keep, meter: session.meter, lt1: session.lt1, lt2: session.lt2 }))
    leave()
    notify(t.day.replaces, undo)
    location.hash = '#/test'
  }

  const taken = day.samples.filter((s) => s.lactate !== null).length
  const due = entry?.kind === 'lactate' && !chosen && !stopped
  const banner = !m || stopped ? null : due ? t.day.sampleNow(entry.stage + 1) : held ? t.day.held : t.day.phase[m.phase]
  const urgent = !held && m !== null && !stopped && (due || m.phase !== 'work')

  return (
    <div className="mx-auto flex h-dvh max-w-lg flex-col gap-2 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate pl-1 font-medium">{day.athlete || t.day.title}</p>
        <button type="button" className="button button-plain" onClick={() => setLeaving(true)}><X size={18} aria-hidden />{t.day.abandon}</button>
      </div>

      {!m ? (
        <div>
          <h1 className="text-2xl">{t.day.restTitle}</h1>
          <p className="text-ink-2">{t.day.restText}</p>
          <p className="mt-2">{t.day.next(effort(0))}</p>
        </div>
      ) : stopped ? (
        <div>
          <h1 className="text-2xl">{t.day.stopTitle}</h1>
          <p>{t.day.stopText(stopped.stage + 1, clock(stopped.minutes * 60), clock(plan.minutes * 60))}</p>
        </div>
      ) : (
        <div className={`-mx-3 px-4 py-2 ${urgent ? 'bg-alert text-paper' : 'bg-sheet'}`}>
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="text-xl">{t.day.stageOf(m.stage + 1, effort(m.stage))}</h1>
            <p className="text-sm">{t.day.next(effort(m.stage + 1))}</p>
          </div>
          <div className="flex items-end justify-between gap-3">
            <p className="text-[4.5rem] leading-none font-semibold tracking-tight" role="timer" aria-label={m.phase === 'pause' ? t.day.leftPause : t.day.left}>{clock(m.left)}</p>
            <p className={`pb-1.5 text-right text-lg font-semibold ${urgent ? 'cue' : ''}`} role="status">{banner}</p>
          </div>
          <div className="mt-2 h-1.5 bg-current/25"><div className="h-full bg-current" style={{ width: `${m.progress * 100}%` }} /></div>
        </div>
      )}

      {day.samples.length > 0 && (
        <ul className="-mx-3 flex shrink-0 gap-1.5 overflow-x-auto px-3 py-0.5" aria-label={t.day.soFar}>
          {day.samples.map((s, i) => (
            <li key={i}>
              <button type="button" aria-label={t.day.change(i + 1)} onClick={() => pick(i)}
                className={`min-h-12 min-w-17 rounded-sm border px-2 text-left leading-tight ${chosen && chosen.kind !== 'rest' && chosen.stage === i ? 'border-ink border-2' : 'border-line'}`}>
                <span className="block text-xs text-ink-2">{effort(i)}</span>
                <span className="font-semibold">{s.lactate === null ? '\u2013' : s.lactate.toFixed(1)}</span>
                {s.heartRate !== null && <span className="text-sm text-ink-2"> {s.heartRate}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex min-h-0 flex-1 flex-col justify-end gap-2">
        {entry ? (
          <>
            <div className="flex min-h-14 items-end justify-between border-b-2 border-ink pb-1">
              <p className="pb-1 text-lg leading-tight font-medium">
                {entry.kind === 'rest' ? t.day.enterLactate(t.sheet.rest.toLowerCase())
                  : entry.kind === 'lactate' ? t.day.enterLactate(effort(entry.stage)) : t.day.enterHr(effort(entry.stage))}
              </p>
              <output className="text-5xl leading-none font-semibold" aria-live="polite" data-testid="entry">{shown || (entry.kind === 'rest' && day.rest !== null ? day.rest.toFixed(1) : '\u2013')}</output>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-4 gap-2" style={{ maxHeight: '22rem' }}>
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <Key key={d} onPress={() => press(d)}>{d}</Key>)}
              <Key label={t.day.erase} onPress={() => setDigits((v) => v.slice(0, -1))}><Delete size={30} aria-hidden /></Key>
              <Key onPress={() => press('0')}>0</Key>
              {entry.kind === 'lactate'
                ? <Key small onPress={() => done(() => setSample(entry.stage, { lactate: null, skipped: true }))}>{t.day.skip}</Key>
                : chosen ? <Key small onPress={() => done(() => undefined)}>{t.cancel}</Key> : <span />}
            </div>
            <button type="button" className="button button-main min-h-16 w-full text-2xl font-semibold" disabled={!sensible} onClick={save}>{t.day.save(shown)}</button>
          </>
        ) : !stopped && <p className="py-4 text-center text-ink-2">{t.day.waiting}</p>}

        {!m && (
          <button type="button" className={`button min-h-14 w-full text-lg ${day.rest !== null && !digits ? 'button-main' : ''}`}
            onClick={() => { unlockSound(); setDigits(''); setNow(Date.now()); begin(Date.now()); if (prefs.sound) cue(1, 0.6) }}>
            <Play size={20} aria-hidden />{t.day.begin}
          </button>
        )}
        {m && !stopped && (
          <>
            <p className="text-center text-sm text-ink-2">{taken >= 4 ? t.day.enough : t.day.more(4 - taken)}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="button min-h-14" onClick={() => toggleHold(Date.now())}>
                {held ? <Play size={20} aria-hidden /> : <Pause size={20} aria-hidden />}{held ? t.day.resume : t.day.hold}
              </button>
              <button type="button" className="button min-h-14" onClick={() => { setDigits(''); setChosen(null); stop(Date.now()) }}>
                <Square size={18} aria-hidden />{t.day.stop}
              </button>
            </div>
          </>
        )}
        {stopped && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="button min-h-14" onClick={unstop}>{t.day.resume}</button>
            <button type="button" className={`button min-h-14 ${entry ? '' : 'button-main'}`} onClick={finish}>{entry ? t.day.finishWithout : t.day.finish}</button>
          </div>
        )}
      </div>

      {leaving && (
        <Dialog title={t.day.abandon} onClose={() => setLeaving(false)}>
          <p>{t.day.abandonText}</p>
          <div className="mt-4 flex gap-2">
            <button type="button" className="button button-main" onClick={leave}>{t.day.abandon}</button>
            <button type="button" className="button" onClick={() => setLeaving(false)}>{t.day.resume}</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

function Key({ children, label, small, onPress }: { children: React.ReactNode; label?: string; small?: boolean; onPress: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onPress}
      className={`grid min-h-12 touch-manipulation place-items-center rounded-md bg-sheet font-medium select-none active:bg-action active:text-on-action ${small ? 'text-base' : 'text-3xl'}`}>
      {children}
    </button>
  )
}
