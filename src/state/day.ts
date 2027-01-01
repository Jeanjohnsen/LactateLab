// A test in progress. Saved on every change, so a locked phone or a closed tab loses nothing.

import { create } from 'zustand'
import type { Sport } from 'lactatelab'
import { hold, moment, resume, startClock, type DayClock } from '@/lib/day'
import { emptyRow, newSession, type Protocol, type Row, type Session } from './session'

export interface Sample {
  lactate: number | null
  heartRate: number | null
  /** The coach chose to go on without lactate for this stage. */
  skipped: boolean
}

export interface Day {
  sport: Sport
  athlete: string
  plan: Protocol
  rest: number | null
  /** Null until the first stage starts. */
  clock: DayClock | null
  samples: Sample[]
  /** The stage the athlete stopped in and the minutes completed of it. */
  stopped: { stage: number; minutes: number } | null
}

export const noSample: Sample = { lactate: null, heartRate: null, skipped: false }

export const effortOf = (plan: Protocol, stage: number) => Math.round((plan.first + stage * plan.step) * 1000) / 1000

/** The finished test as a session. A last stage without a sample says nothing, so it is dropped. */
export function toSession(day: Day, keep: Partial<Session>): Session {
  const rows = day.samples.map((s, i): Row => ({ ...emptyRow(effortOf(day.plan, i)), lactate: s.lactate, heartRate: s.heartRate }))
  while (rows.length && rows[rows.length - 1].lactate === null) rows.pop()
  const { stopped, plan } = day
  const cut = stopped !== null && stopped.stage === rows.length - 1 && stopped.minutes < plan.minutes - 1 / 60
  return newSession(day.sport, plan, {
    ...keep,
    athlete: day.athlete,
    restLactate: day.rest,
    rows,
    lastStageMinutes: cut ? Math.round(stopped.minutes * 100) / 100 : null,
  })
}

interface DayStore {
  day: Day | null
  setUp: (sport: Sport, athlete: string, plan: Protocol) => void
  setRest: (v: number | null) => void
  begin: (now: number) => void
  setSample: (stage: number, change: Partial<Sample>) => void
  toggleHold: (now: number) => void
  stop: (now: number) => void
  unstop: () => void
  leave: () => void
}

const KEY = 'lactatelab.day'

function saved(): Day | null {
  try {
    const day = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Day | null
    return day?.plan && Array.isArray(day.samples) ? day : null
  } catch {
    return null
  }
}

export const useDay = create<DayStore>((set, get) => {
  const change = (c: Partial<Day>) => {
    const { day } = get()
    if (day) set({ day: { ...day, ...c } })
  }
  return {
    day: saved(),
    setUp: (sport, athlete, plan) => set({ day: { sport, athlete, plan, rest: null, clock: null, samples: [], stopped: null } }),
    setRest: (rest) => change({ rest }),
    begin: (now) => change({ clock: startClock(now) }),
    setSample: (stage, c) => {
      const samples = [...(get().day?.samples ?? [])]
      while (samples.length <= stage) samples.push(noSample)
      samples[stage] = { ...samples[stage], ...c }
      change({ samples })
    },
    toggleHold: (now) => {
      const clock = get().day?.clock
      if (clock) change({ clock: clock.heldAt === null ? hold(clock, now) : resume(clock, now) })
    },
    stop: (now) => {
      const day = get().day
      if (!day?.clock) return
      const m = moment(day.clock, day.plan, now)
      change({ stopped: { stage: m.stage, minutes: m.minutes } })
    },
    unstop: () => change({ stopped: null }),
    leave: () => set({ day: null }),
  }
})

useDay.subscribe(({ day }) => {
  try {
    if (day) localStorage.setItem(KEY, JSON.stringify(day))
    else localStorage.removeItem(KEY)
  } catch {
    // Without storage the test still runs; it is only not safe against a reload.
  }
})
