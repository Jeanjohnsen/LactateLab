import { describe, expect, it } from 'vitest'
import { finishedStages, fromDigits, hold, moment, resume, startClock } from './day'

const plan = { first: 100, step: 30, stages: 7, minutes: 4, pause: 30 }
const T0 = 1_800_000_000_000
const at = (seconds: number, clock = startClock(T0)) => moment(clock, plan, T0 + seconds * 1000)

describe('the clock of a test day', () => {
  it('runs work, a warning, a pause and the next stage', () => {
    expect(at(0)).toMatchObject({ stage: 0, phase: 'work', left: 240 })
    expect(at(209.9)).toMatchObject({ stage: 0, phase: 'work', left: 31 })
    expect(at(210)).toMatchObject({ stage: 0, phase: 'ready', left: 30 })
    expect(at(240)).toMatchObject({ stage: 0, phase: 'pause', left: 30, minutes: 4 })
    expect(at(270)).toMatchObject({ stage: 1, phase: 'work', left: 240, minutes: 0 })
  })
  it('asks for a sample as soon as a stage is finished', () => {
    expect(finishedStages(at(239))).toBe(0)
    expect(finishedStages(at(241))).toBe(1)
    expect(finishedStages(at(271))).toBe(1)
  })
  it('needs no pause', () => {
    expect(moment(startClock(T0), { ...plan, pause: 0 }, T0 + 240_000)).toMatchObject({ stage: 1, phase: 'work', left: 240 })
  })
  it('is right after the phone has slept for ten minutes', () => {
    expect(at(600)).toMatchObject({ stage: 2, phase: 'work', left: 180 })
  })
  it('does not count the time it was held', () => {
    const held = hold(startClock(T0), T0 + 60_000)
    expect(moment(held, plan, T0 + 500_000).left).toBe(180)
    const on = resume(held, T0 + 500_000)
    expect(moment(on, plan, T0 + 510_000).left).toBe(170)
    expect(hold(held, T0 + 90_000)).toBe(held)
  })
})

it('puts the decimal point in for wet fingers', () => {
  expect(fromDigits('')).toBeNull()
  expect(fromDigits('8')).toBe(0.8)
  expect(fromDigits('18')).toBe(1.8)
  expect(fromDigits('112')).toBe(11.2)
})
