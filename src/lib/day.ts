// The clock of a test day. Everything follows from when it started, so a phone that slept or reloaded is still right.

import type { Protocol } from '@/state/session'

/** Seconds before the end of a stage when it is time to get the lancet out. */
export const GET_READY = 30

export interface DayClock {
  /** Epoch milliseconds when the first stage began. */
  startedAt: number
  /** Epoch milliseconds when the clock was held; null while it runs. */
  heldAt: number | null
  /** Milliseconds held so far. */
  held: number
}

export type Phase = 'work' | 'ready' | 'pause'

export interface Moment {
  /** Index of the stage that is running, or that was just finished during a pause. */
  stage: number
  phase: Phase
  /** Whole seconds left of the phase the athlete is in: the stage, or the pause. */
  left: number
  /** Share of the current stage or pause that has passed. */
  progress: number
  /** Minutes completed of the current stage. */
  minutes: number
}

export const startClock = (now: number): DayClock => ({ startedAt: now, heldAt: null, held: 0 })
export const hold = (c: DayClock, now: number): DayClock => (c.heldAt === null ? { ...c, heldAt: now } : c)
export const resume = (c: DayClock, now: number): DayClock =>
  c.heldAt === null ? c : { ...c, heldAt: null, held: c.held + now - c.heldAt }

export function moment(c: DayClock, plan: Protocol, now: number): Moment {
  const elapsed = Math.max(0, (c.heldAt ?? now) - c.startedAt - c.held) / 1000
  const work = plan.minutes * 60
  const cycle = work + plan.pause
  const stage = Math.floor(elapsed / cycle)
  const within = elapsed - stage * cycle
  if (within < work) {
    const left = work - within
    return { stage, phase: left <= GET_READY ? 'ready' : 'work', left: Math.ceil(left), progress: within / work, minutes: within / 60 }
  }
  return { stage, phase: 'pause', left: Math.ceil(cycle - within), progress: (within - work) / plan.pause, minutes: plan.minutes }
}

/** The stages whose sample is due: all finished ones. */
export const finishedStages = (m: Moment) => (m.phase === 'pause' ? m.stage + 1 : m.stage)

/** Meters show one decimal, so digits are enough: 1 8 is 1.8, and 1 1 2 is 11.2. */
export const fromDigits = (digits: string): number | null => (digits === '' ? null : Number(digits) / 10)
