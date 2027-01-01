// The test on screen, and how it is kept between visits.

import { create } from 'zustand'
import {
  DEFAULT_LT1, DEFAULT_LT2, type MethodId, type RunningUnit, type Sport, type StepTest, type ZoneModel,
} from 'lactatelab'
import { setLanguage, type Language } from '@/i18n'
import { exampleCycling } from './examples'

export interface Row {
  intensity: number | null
  lactate: number | null
  heartRate: number | null
  rpe: number | null
}

export type Meter = 'handheld' | 'laboratory'

export interface Session {
  id: string
  /** Invented data, so that nobody mistakes it for a person. */
  example: boolean
  athlete: string
  /** yyyy-mm-dd */
  date: string
  sport: Sport
  massKg: number | null
  restLactate: number | null
  rows: Row[]
  stageMinutes: number | null
  lastStageMinutes: number | null
  meter: Meter
  lt1: MethodId
  lt2: MethodId
  zoneModel: ZoneModel
  notes: string
  /** When it was last saved to the library; null while it never was. */
  savedAt: string | null
}

export interface Protocol {
  first: number
  step: number
  stages: number
  minutes: number
  /** Seconds to stand still and sample between stages; 0 when the sample is taken on the go. */
  pause: number
}

export interface Prefs {
  /** Null until someone chooses: then the app follows the browser. */
  language: Language | null
  runningUnit: RunningUnit
  /** The athlete's or coach's own test-retest variation in percent. */
  retestCv: number | null
  protocols: Record<Sport, Protocol>
  sound: boolean
}

export const DEFAULT_PROTOCOLS: Record<Sport, Protocol> = {
  cycling: { first: 100, step: 30, stages: 7, minutes: 4, pause: 0 },
  running: { first: 10, step: 1, stages: 7, minutes: 4, pause: 30 },
  rowing: { first: 100, step: 30, stages: 7, minutes: 4, pause: 30 },
}

export const emptyRow = (intensity: number | null = null): Row => ({ intensity, lactate: null, heartRate: null, rpe: null })

export const today = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

const tidy = (v: number) => Math.round(v * 1000) / 1000

export function plannedRows({ first, step, stages }: Protocol): Row[] {
  return Array.from({ length: stages }, (_, i) => emptyRow(tidy(first + i * step)))
}

/** randomUUID only exists on https and localhost; a page opened over plain http on the home network needs an id too. */
export const newId = () =>
  crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

export function newSession(sport: Sport, protocol: Protocol, keep: Partial<Session> = {}): Session {
  return {
    id: newId(), example: false, athlete: '', date: today(), sport, massKg: null, restLactate: null,
    rows: plannedRows(protocol), stageMinutes: protocol.minutes, lastStageMinutes: null, meter: 'handheld',
    lt1: DEFAULT_LT1, lt2: DEFAULT_LT2, zoneModel: 'five', notes: '', savedAt: null, ...keep,
  }
}

/** The form the calculations take. Planned stages after the last sample were never started, so they are left out. */
export function toStepTest(s: Session): StepTest {
  const last = s.rows.findLastIndex((r) => r.lactate !== null)
  return {
    sport: s.sport,
    restLactate: s.restLactate ?? undefined,
    stageMinutes: s.stageMinutes ?? undefined,
    lastStageMinutes: s.lastStageMinutes ?? undefined,
    stages: s.rows.slice(0, last + 1).map((r) => ({
      intensity: r.intensity ?? NaN,
      lactate: r.lactate ?? NaN,
      ...(r.heartRate !== null && { heartRate: r.heartRate }),
      ...(r.rpe !== null && { rpe: r.rpe }),
    })),
  }
}

/** The next row continues the staircase of the two before it. */
export function nextIntensity(rows: Row[], protocol: Protocol): number {
  const known = rows.map((r) => r.intensity).filter((v) => v !== null)
  if (!known.length) return protocol.first
  const last = known[known.length - 1]
  const step = known.length > 1 ? last - known[known.length - 2] : protocol.step
  return tidy(last + (step > 0 ? step : protocol.step))
}

const DRAFT = 'lactatelab.draft'
const PREFS = 'lactatelab.prefs'

function read<T>(key: string): Partial<T> | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    return value && typeof value === 'object' ? (value as Partial<T>) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private windows may refuse storage. The test on screen still works.
  }
}

interface Store {
  session: Session
  prefs: Prefs
  /** What the last destructive step replaced, for undo. */
  replaced: Session | null
  patch: (change: Partial<Session>) => void
  setRow: (index: number, change: Partial<Row>) => void
  addRow: () => void
  removeRow: (index: number) => void
  setSport: (sport: Sport) => void
  /** Put another test on screen; the current one can be brought back once. */
  replace: (session: Session) => void
  undo: () => void
  forget: () => void
  setPrefs: (change: Partial<Prefs>) => void
}

const savedPrefs = read<Prefs>(PREFS)
setLanguage(savedPrefs?.language ?? null)

export const useStore = create<Store>((set, get) => {
  const change = (session: Session) => set({ session })
  const draft = read<Session>(DRAFT)
  return {
    session: draft?.rows && draft.sport ? { ...newSession(draft.sport, DEFAULT_PROTOCOLS[draft.sport]), ...draft } : exampleCycling(),
    prefs: {
      language: null, runningUnit: 'pace', retestCv: null, sound: true, ...savedPrefs,
      protocols: { ...DEFAULT_PROTOCOLS, ...savedPrefs?.protocols },
    },
    replaced: null,
    patch: (c) => change({ ...get().session, ...c }),
    setRow: (index, c) =>
      get().patch({ rows: get().session.rows.map((r, i) => (i === index ? { ...r, ...c } : r)) }),
    addRow: () => {
      const { session, prefs } = get()
      get().patch({ rows: [...session.rows, emptyRow(nextIntensity(session.rows, prefs.protocols[session.sport]))] })
    },
    removeRow: (index) => get().patch({ rows: get().session.rows.filter((_, i) => i !== index) }),
    setSport: (sport) => {
      const { session, prefs } = get()
      if (sport === session.sport) return
      const protocol = prefs.protocols[sport]
      const zoneModel = session.zoneModel === 'coggan' ? 'five' : session.zoneModel
      // Watts mean nothing as km/h, so a started test is not converted; it is replaced and can be brought back.
      if (session.rows.some((r) => r.lactate !== null)) {
        set({
          replaced: session,
          session: newSession(sport, protocol, {
            athlete: session.example ? '' : session.athlete, massKg: session.example ? null : session.massKg,
            meter: session.meter, lt1: session.lt1, lt2: session.lt2, zoneModel,
          }),
        })
      } else get().patch({ sport, rows: plannedRows(protocol), stageMinutes: protocol.minutes, zoneModel })
    },
    replace: (session) => set({ replaced: get().session, session }),
    undo: () => {
      const { replaced } = get()
      if (replaced) set({ session: replaced, replaced: null })
    },
    forget: () => set({ replaced: null }),
    setPrefs: (c) => set({ prefs: { ...get().prefs, ...c } }),
  }
})

useStore.subscribe((state, before) => {
  // Runs before React hears of the change, because it subscribed first. So the screens find the new texts in place.
  if (state.prefs.language !== before.prefs.language) setLanguage(state.prefs.language)
  if (state.session !== before.session) write(DRAFT, state.session)
  if (state.prefs !== before.prefs) write(PREFS, state.prefs)
})
