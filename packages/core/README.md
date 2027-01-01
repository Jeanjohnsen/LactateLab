# lactatelab

Lactate thresholds from a step test, with an interval on each and checks that say when not to believe them.
TypeScript, no dependencies, no text in any language: it returns numbers and codes.

Not published on npm yet. Build it with `npm run build` or pack it with `npm pack`.

```js
import { analyse } from 'lactatelab'

const result = analyse({
  sport: 'cycling', // or 'running' (km/h) or 'rowing' (W)
  restLactate: 1.0,
  stageMinutes: 4,
  stages: [
    { intensity: 100, lactate: 1.0, heartRate: 112 },
    { intensity: 140, lactate: 1.1, heartRate: 124 },
    { intensity: 180, lactate: 1.3, heartRate: 137 },
    { intensity: 220, lactate: 1.8, heartRate: 150 },
    { intensity: 260, lactate: 2.9, heartRate: 163 },
    { intensity: 300, lactate: 5.2, heartRate: 175 },
    { intensity: 340, lactate: 9.6, heartRate: 186 },
  ],
})

result.lt2.intensity // watts
result.lt2.interval // { low, high, sd, failed }, 90%
result.lt2.influence // the stage it leans on
result.verdicts.lt2 // { grade: 'firm' | 'fair' | 'shaky' | 'none', reasons: [...] }
result.checks // [{ code: 'suspect-sample', ... }]
result.thresholds // all 16 methods
```

Also: `compare` (did the athlete change?), `zones`, `parseTable` (paste from a spreadsheet), `parseRunning`, and
`METHODS` with the reference for every method.

Definitions, evidence and limits: [docs/methods.md](../../docs/methods.md). MIT.
