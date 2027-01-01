import { useMemo } from 'react'
import { analyse, compare, METERS, type Analysis, type Comparison } from 'lactatelab'
import { toStepTest, type Session } from '@/state/session'

export interface Pair {
  before: Analysis
  after: Analysis
  result: Comparison
}

/** Both tests are read with the methods of the later one, so that a change of method never looks like a change. */
export function comparePair(a: Session, b: Session, retestCv: number | null): Pair {
  const run = (s: Session) =>
    analyse(toStepTest(s), { lt1: b.lt1, lt2: b.lt2, meter: METERS[s.meter], methods: [b.lt1, b.lt2] })
  const before = run(a)
  const after = run(b)
  return {
    before, after,
    result: compare({ test: toStepTest(a), analysis: before }, { test: toStepTest(b), analysis: after }, { retestCv: retestCv ?? undefined }),
  }
}

export const usePair = (a: Session | undefined, b: Session | undefined, retestCv: number | null) =>
  useMemo(() => (a && b ? comparePair(a, b, retestCv) : null), [a, b, retestCv])
