// Made-up athletes with a known lactate curve, for simulate.ts and as the yardstick in validate.ts.

export interface Athlete {
  rest: number
  x: number[]
  lactate: (x: number) => number
}

/** Rest 0.7 to 1.4, peak 7 to 13 mmol/L, 6 to 9 stages. Half the curves are exponential, half a power; none a cubic. */
export function athlete(next: () => number): Athlete {
  const between = (a: number, b: number) => a + (b - a) * next()
  const rest = between(0.7, 1.4)
  const top = between(7, 13)
  const bend = between(3.2, 6.5)
  const drift = between(0, 0.6)
  const first = between(70, 140)
  const last = between(250, 400)
  const n = Math.floor(between(6, 10))
  const x = Array.from({ length: n }, (_, i) => Math.round(first + ((last - first) * i) / (n - 1)))
  const power = between(2.5, 5)
  const exponential = next() < 0.5
  const lactate = (v: number) => {
    const t = Math.max(0, (v - first) / (last - first))
    const shape = exponential ? Math.expm1(bend * t) / Math.expm1(bend) : t ** power
    return rest + drift * t + (top - rest - drift) * shape
  }
  return { rest, x, lactate }
}
