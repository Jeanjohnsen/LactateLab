import { beforeEach, describe, expect, it } from 'vitest'
import { toSession, type Day } from './day'
import { emptyRow, newSession, nextIntensity, toStepTest, useStore, DEFAULT_PROTOCOLS } from './session'

const plan = { first: 100, step: 30, stages: 7, minutes: 4, pause: 0 }
const sample = (lactate: number | null, heartRate: number | null = null) => ({ lactate, heartRate, skipped: lactate === null })
const day: Day = {
  sport: 'cycling', athlete: 'Example', plan, rest: 1, clock: null, stopped: { stage: 4, minutes: 2.5 },
  samples: [sample(1, 110), sample(1.2), sample(null), sample(2.9), sample(6.1)],
}

describe('a test day becomes a test', () => {
  it('keeps the gap in the middle and the minutes of the last stage', () => {
    const s = toSession(day, {})
    expect(s.rows.map((r) => [r.intensity, r.lactate])).toEqual([[100, 1], [130, 1.2], [160, null], [190, 2.9], [220, 6.1]])
    expect(s).toMatchObject({ athlete: 'Example', restLactate: 1, stageMinutes: 4, lastStageMinutes: 2.5 })
  })
  it('drops a last stage without a sample, and its minutes with it', () => {
    const s = toSession({ ...day, samples: [...day.samples.slice(0, 4), sample(null)] }, {})
    expect(s.rows).toHaveLength(4)
    expect(s.lastStageMinutes).toBeNull()
  })
  it('a stage finished to the end is not a partial one', () => {
    expect(toSession({ ...day, stopped: { stage: 4, minutes: 4 } }, {}).lastStageMinutes).toBeNull()
  })
})

describe('the test on screen', () => {
  beforeEach(() => useStore.setState({ session: newSession('cycling', plan), replaced: null }))

  it('leaves out planned stages nobody rode', () => {
    useStore.getState().setRow(0, { lactate: 1 })
    useStore.getState().setRow(2, { lactate: 2 })
    expect(toStepTest(useStore.getState().session).stages).toHaveLength(3)
  })
  it('continues the staircase', () => {
    expect(nextIntensity([emptyRow(150), emptyRow(175)], plan)).toBe(200)
    expect(nextIntensity([emptyRow(10.1), emptyRow(10.2)], plan)).toBe(10.3)
    expect(nextIntensity([], plan)).toBe(100)
  })
  it('brings a replaced test back', () => {
    const before = useStore.getState().session
    useStore.getState().replace(newSession('running', DEFAULT_PROTOCOLS.running))
    expect(useStore.getState().session.sport).toBe('running')
    useStore.getState().undo()
    expect(useStore.getState().session).toEqual(before)
  })
})
