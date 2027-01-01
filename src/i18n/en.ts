import type { Check, CompareNote, Grade, Level, MethodId, NoAnswer, Sport, VerdictReason, ZoneModel } from 'lactatelab'

/** Pieces of a sentence that the app formats: an intensity with its unit, a percentage, a stage. */
export interface Say {
  /** "268 W" */
  at: (v: number) => string
  pct: (share: number) => string
  /** Efforts are written as a pace, where a lower number is a harder effort. */
  pace: boolean
}

const mmol = (v: number) => `${v.toFixed(1)} mmol/L`

/** "5% higher or lower", or "up to 28% lower or 8% higher" when the two sides differ. A side that is nothing is left out. */
export function eitherWay(r: { below: number; above: number }, s: Say, [down, up]: [string, string], or: string, upTo: string): string {
  const below = s.pct(r.below)
  const above = s.pct(r.above)
  const none = s.pct(0)
  if (below === above) return `${above} ${up} ${or} ${down}`
  const sides = [below !== none && `${below} ${down}`, above !== none && `${above} ${up}`]
  return `${upTo} ${sides.filter(Boolean).join(` ${or} `)}`
}

const level: Record<Level, { name: string; short: string; plain: string }> = {
  LT1: { name: 'First threshold (LT1)', short: 'LT1', plain: 'Where lactate starts to rise. Easy training stays below it.' },
  LT2: { name: 'Second threshold (LT2)', short: 'LT2', plain: 'Where lactate starts to run away. Above it you tire quickly.' },
}

const noAnswer: Record<NoAnswer | 'stopped-early' | 'crossed', string> = {
  'too-few-stages': 'There are too few stages for this method.',
  'not-reached': 'Lactate never got that high in this test.',
  'below-first-stage': 'The threshold lies below the first stage. Start easier next time.',
  'no-first-rise': 'Lactate did not rise by 0.4 mmol/L early enough in the test.',
  'lines-cross-outside': 'The two lines of this method meet outside the test.',
  'not-convex': 'The curve does not bend upward the way this method needs.',
  'stopped-early': 'The test stopped too early. This method needs an athlete who goes on to near exhaustion.',
  crossed: 'LT1 came out above LT2, which cannot be right. Check the samples.',
}

const grade: Record<Grade, string> = { firm: 'Firm', fair: 'Fair', shaky: 'Shaky', none: 'No answer' }

function reason(r: VerdictReason, s: Say, stages: { intensity: number }[]): string {
  switch (r.code) {
    case 'no-answer':
      return noAnswer[r.reason]
    case 'wide-interval':
      return `It could be ${eitherWay(r, s, s.pace ? ['slower', 'faster'] : ['lower', 'higher'], 'or', 'up to')} from the samples alone.`
    case 'often-fails':
      return `With slightly different samples this method often finds no threshold (${s.pct(r.share)} of the time).`
    case 'one-stage': {
      const at = s.at(stages[r.stage]?.intensity ?? 0)
      return r.without === null
        ? `It rests on one sample: without the one at ${at} there is no answer.`
        : `It leans on one sample: without the one at ${at} it would be ${s.at(r.without)}.`
    }
    case 'few-stages':
      return `Only ${r.stages} stages. Aim for 6 to 8.`
    case 'stopped-early':
      return `The highest lactate was ${mmol(r.peak)}. If the athlete could have gone on, this comes out too low.`
    case 'started-high':
      return 'Lactate was already high at the start, so the first rise is hard to see.'
    case 'early-dip':
      return 'Lactate fell before it rose, so the first rise is hard to place.'
    case 'last-stage-flat':
      return 'Lactate levelled off at the end, which pulls this method off.'
    case 'suspect-sample':
      return `The sample at ${s.at(r.intensity)} does not fit with the others.`
  }
}

function check(c: Check, s: Say): { title: string; text: string } {
  switch (c.code) {
    case 'too-few-stages':
      return { title: `${c.stages} of ${c.needed} stages`, text: `Enter at least ${c.needed} stages with lactate to get an answer. Aim for 6 to 8.` }
    case 'few-stages':
      return { title: `Only ${c.stages} stages`, text: 'The curve has little to rest on. Next time, use smaller steps or start easier, so that you get 6 to 8.' }
    case 'missing-samples':
      return { title: c.count === 1 ? 'One stage has no lactate' : `${c.count} stages have no lactate`, text: 'They are left out.' }
    case 'stopped-early':
      return c.severity === 'stop'
        ? { title: `The test stopped at ${mmol(c.peak)}`, text: 'That is too early for methods that need the whole curve. Next time, go on until the athlete cannot hold the effort. Or choose a method that reads a fixed level.' }
        : { title: `The highest lactate was ${mmol(c.peak)}`, text: 'Did the athlete go on to exhaustion? Then it is probably just their level: in one study half of such tests ended between 4 and 6 mmol/L. If they could have gone on, Dmax methods come out too low.' }
    case 'started-high':
      return { title: `Lactate was ${mmol(c.first)} at the start`, text: 'Food, nerves, a hard warm-up or a hard day before can do that. Start easier, or repeat the first sample.' }
    case 'early-dip':
      return { title: 'Lactate fell at the start', text: `It went from ${mmol(c.first)} to ${mmol(c.lowest)}. This is common when the warm-up was short.` }
    case 'last-stage-flat':
      return { title: 'The last stage looks low', text: `Lactate rose by ${c.rise.toFixed(1)} on the last stage and by ${c.before.toFixed(1)} on the one before. Check the last sample, and that the last stage was completed.` }
    case 'suspect-sample':
      return { title: `Check the sample at ${s.at(c.intensity)}`, text: `It reads ${c.measured.toFixed(1)}. The other samples suggest about ${Math.max(0, c.expected).toFixed(1)}. Sweat on the finger is the usual reason.` }
    case 'curve-bends-back':
      return { title: 'The curve bends down at the end', text: 'Lactate does not do that in a test that gets harder. A sample near the end is probably off.' }
    case 'thresholds-crossed':
      return { title: 'LT1 came out above LT2', text: 'That cannot be right, so no zones are shown. Check the rest sample and the first stages.' }
    case 'no-rest-sample':
      return { title: 'No rest sample', text: 'The first stage is used as the baseline instead. A sample before the warm-up makes LT1 better.' }
    case 'short-stages':
      return c.severity === 'warn'
        ? { title: 'Both thresholds are probably too high', text: `With ${c.minutes}-minute stages lactate does not have time to reach the blood. In one study with 1-minute stages LT1 averaged 244 W, while the riders' breathing put the first threshold at 200 W. Do not use LT1 as the limit for easy days. Use stages of at least 3 minutes, better 4.` }
        : { title: `${c.minutes}-minute stages`, text: 'With 3-minute stages, Modified Dmax has come out 20 to 30 W above what riders could hold for 30 to 60 minutes. LT1 comes out a little higher too.' }
  }
}

const method: Record<MethodId, string> = {
  baseline_plus: 'Where the curve passes the rest sample plus 0.5 mmol/L.',
  baseline_plus_1: 'Where the curve passes the rest sample plus 1.0 mmol/L. Steadier than + 0.5, but higher than the first rise.',
  log_log: 'Two straight lines through the logarithms. LT1 is where they meet.',
  lt_ratio: 'Where lactate per unit of effort is lowest.',
  ltp1: 'Three connected straight lines. LT1 is where the first two meet.',
  fixed_2: 'Where the curve passes 2 mmol/L. The same number for everyone, whatever their baseline.',
  mod_dmax: 'The point furthest below a line from just before the first clear rise to the last sample.',
  dmax: 'The point furthest below a line from the first to the last stage.',
  exp_dmax: 'Dmax on an exponential curve. Very steady, but it follows where the test starts and stops.',
  log_poly_dmax: 'Modified Dmax with the line starting at the Log-log point.',
  log_exp_dmax: 'The same on an exponential curve.',
  iat: '1.5 mmol/L above the lowest lactate per unit of effort.',
  ltp2: 'Three connected straight lines. LT2 is where the last two meet.',
  baseline_plus_15: 'Where the curve passes the rest sample plus 1.5 mmol/L.',
  fixed_3: 'Where the curve passes 3 mmol/L.',
  fixed_4: 'Where the curve passes 4 mmol/L. The oldest rule, and the same number for everyone.',
}

/** The names come with the calculations. Here are those that are called something else in this language. */
const methodNames: Partial<Record<MethodId, string>> = {}

const zoneNames: Record<ZoneModel, { name: string; note: string; zones: [name: string, feel: string][] }> = {
  five: {
    name: 'Five zones',
    note: 'Zone 3 lies between LT1 and LT2. The cuts between 1 and 2 and between 4 and 5 are rules of thumb, not something blood can show.',
    zones: [
      ['Very easy', 'Recovery. You could go on all day.'],
      ['Easy', 'Long, steady training. You can talk in full sentences.'],
      ['Moderate', 'Between the thresholds. Short sentences only.'],
      ['Hard', 'Intervals of 4 to 10 minutes. A word at a time.'],
      ['Very hard', 'Short, hard intervals. No talking.'],
    ],
  },
  three: {
    name: 'Three zones',
    note: 'Below LT1, between the thresholds, and above LT2.',
    zones: [
      ['Easy', 'You can talk in full sentences.'],
      ['Moderate', 'Short sentences only.'],
      ['Hard', 'A word at a time, or none.'],
    ],
  },
  coggan: {
    name: 'Power zones (Coggan)',
    note: 'Made for functional threshold power (FTP). LT2 is used in its place here. They are not the same: if Modified Dmax comes out above your hour power, these zones are too hard.',
    zones: [
      ['Active recovery', 'Very easy spinning.'],
      ['Endurance', 'All-day pace.'],
      ['Tempo', 'Brisk group ride.'],
      ['Threshold', 'Efforts of 10 to 30 minutes.'],
      ['VO2max', 'Intervals of 3 to 8 minutes.'],
      ['Anaerobic', 'Efforts of half a minute to 3 minutes.'],
      ['Neuromuscular', 'Sprints.'],
    ],
  },
}

const compareNotes: Record<CompareNote, string> = {
  'different-sport': 'The two tests are from different sports and cannot be compared.',
  'different-method': 'The two tests used different methods. Both are read with the method of the later one here.',
  'different-stage-length': 'The stages had different lengths. That alone can move the thresholds.',
  'different-steps': 'The steps had different sizes. That alone can move the thresholds.',
  'different-start': 'The tests started at different efforts. That moves Dmax methods.',
}

export const en = {
  locale: 'en-GB',
  decimalMark: '.',
  /** Between values on one line. Not a comma where the decimals have one. */
  listSeparator: ', ',
  percent: (v: string) => `${v}%`,
  app: 'LactateLab',
  /** The same as in index.html, which is what shows before the app has started. */
  pageTitle: 'LactateLab: thresholds from a lactate step test',
  to: 'to',
  noDate: 'No date',
  units: { watts: 'W', speed: 'km/h', pace: '/km', 'pace-mile': '/mi', bpm: 'bpm', mmol: 'mmol/L', wattsPerKg: 'W/kg' },
  paceChange: (abs: number, seconds: number, unit: string) => (abs === 0 ? 'No change' : `${abs} s${unit} ${seconds > 0 ? 'faster' : 'slower'}`),
  sport: { cycling: 'Cycling', running: 'Running', rowing: 'Rowing' } satisfies Record<Sport, string>,
  nav: { test: 'Test', day: 'Test day', compare: 'Compare', library: 'Library', report: 'Report', main: 'Main' },
  level, grade, reason, check, noAnswer, method, methodNames, zoneNames, compareNotes,
  undo: 'Undo',
  close: 'Close',
  cancel: 'Cancel',

  example: {
    banner: 'This is a made-up test, so you can see what you get.',
    start: 'Enter my own',
    tag: 'Made-up example',
    /** What the athletes in src/state/examples.ts are called on screen. */
    names: { 'Example rider': 'Example rider', 'Example runner': 'Example runner' } as Partial<Record<string, string>>,
  },

  sheet: {
    title: 'The test',
    sport: 'Sport',
    athlete: 'Athlete',
    athletePlaceholder: 'Name or initials',
    date: 'Date',
    effort: { cycling: 'Power', running: 'Speed', rowing: 'Power' } satisfies Record<Sport, string>,
    pace: 'Pace',
    show: 'Show running as',
    asPace: 'min/km',
    asPaceMile: 'min/mi',
    asSpeed: 'km/h',
    lactate: 'Lactate',
    heartRate: 'Heart rate',
    hrShort: 'HR',
    rpe: 'RPE',
    rest: 'Rest',
    restLabel: 'Lactate at rest',
    stage: (n: number) => `Stage ${n}`,
    cell: (n: number, what: string) => `Stage ${n}, ${what.toLowerCase()}`,
    remove: (n: number) => `Remove stage ${n}`,
    add: 'Add stage',
    paste: 'Paste a table',
    clear: 'New test',
    cleared: 'Started a new test.',
    sportChanged: 'Started a new test for the other sport.',
    decimal: (v: number) => `Did you mean ${(v / 10).toFixed(1)}?`,
    details: 'Details',
    minutes: 'Minutes per stage',
    lastMinutes: 'Minutes completed of the last stage',
    lastMinutesHint: 'Only if it was cut short.',
    mass: 'Body mass, kg',
    meter: 'Lactate meter',
    meters: { handheld: 'Hand-held', laboratory: 'Laboratory analyser' },
    meterHint: 'Sets how much error to expect in each sample.',
    notes: 'Notes',
    notesPlaceholder: 'Sleep, food, heat, hard training the days before',
    csv: 'Save as CSV',
    save: 'Save to library',
    saved: 'Saved on this device.',
    saveChanges: 'Save changes',
    saveFailed: 'This browser refused to save. A private window does that. Your test is still on screen.',
  },

  paste: {
    title: 'Paste a table',
    text: 'Copy the rows from a spreadsheet, a file or a message. Effort first, then lactate, heart rate and RPE. A header row helps but is not needed.',
    label: 'The table',
    placeholder: 'Rest\t1.0\n120\t1.0\t108\n155\t1.1\t120\n190\t1.3\t132',
    found: (n: number, rest: boolean, skipped: number) =>
      `${n} ${n === 1 ? 'stage' : 'stages'}${rest ? ' and a rest sample' : ''} found.${skipped ? ` ${skipped} ${skipped === 1 ? 'line' : 'lines'} could not be read.` : ''}`,
    none: 'No stages found yet.',
    use: 'Use these',
    file: 'Open a file',
    done: 'Pasted over the test that was here.',
  },

  result: {
    show: 'Show the result',
    title: 'The thresholds',
    likely: (range: string) => `Likely ${range}`,
    interval: 'The range covers the error of the samples, and holds the value this method gives on error-free samples 9 times out of 10. It does not cover good and bad days.',
    empty: 'Enter at least 4 stages with lactate. The answer appears here as you type.',
    hr: (bpm: number) => `${Math.round(bpm)} bpm`,
    lastStage: (without: string) => `Without the last stage it would be ${without}. Dmax methods always lean on the last stage, so go to the end every time.`,
    firm: 'The samples agree well. A good test.',
    shortStages: (minutes: number, l: Level) => `With ${minutes}-minute stages ${l} is probably too high.${l === 'LT1' ? ' Keep easy days well below it.' : ''}`,
    easyTip: (v: string) => `For easy days, stay below ${v}, the low end of the range.`,
    report: 'Report to print',
    why: 'Why',
  },

  chart: {
    title: 'Lactate curve',
    describe: (lt1: string, lt2: string) => `Lactate against effort. LT1: ${lt1}. LT2: ${lt2}. Use the arrow keys to read the curve.`,
    lactate: 'Lactate, mmol/L',
    heartRate: 'Heart rate, bpm',
    zones: 'Zones',
    curve: 'Curve',
    sample: 'Sample',
    rest: (v: string) => `Rest ${v}`,
    how: 'Show how each method found it',
    band: 'The coloured bands are the likely ranges.',
  },

  checks: {
    title: 'What to know about this test',
    good: 'Nothing looks wrong with this test.',
  },

  zones: {
    title: 'Training zones',
    model: 'Zones',
    zone: 'Zone',
    effort: 'Effort',
    hr: 'Heart rate',
    hrLimit: (v: string) => `${v} bpm`,
    below: (v: string) => `Below ${v}`,
    above: (v: string) => `Above ${v}`,
    slower: (v: string) => `Slower than ${v}`,
    faster: (v: string) => `Faster than ${v}`,
    between: (a: string, b: string) => `${a} to ${b}`,
    none: 'Zones appear when both thresholds have an answer.',
    shaky: 'LT1 or LT2 is shaky in this test, so the zone limits are too.',
  },

  methods: {
    title: 'All methods',
    intro: 'Different methods draw the line in different places. Pick one and stay with it: a change of method is not a change in the athlete.',
    use: (name: string) => `Use ${name}`,
    inUse: 'In use',
    method: 'Method',
    result: 'Result',
    range: 'Likely range',
    source: 'Source',
    fatmax: 'FatMax, a proxy only',
    fatmaxText: 'Lactate per unit of effort is lowest here, about where fat burning peaks. Only a breath test can measure that. It is not used for the zones.',
  },

  compare: {
    title: 'Compare two tests',
    intro: 'See what moved between two tests, and whether it is more than two tests of an unchanged athlete would differ.',
    before: 'Earlier test',
    after: 'Later test',
    current: 'On screen',
    empty: 'You need two tests to compare. Save the one on screen, or add the made-up examples to try it.',
    addExamples: 'Add made-up examples',
    verdict: {
      higher: (l: string) => `${l} has gone up.`,
      lower: (l: string) => `${l} has gone down.`,
      'within-noise': (l: string) => `${l}: no clear change.`,
      'cannot-tell': (l: string) => `${l}: cannot tell.`,
    },
    why: {
      higher: (needed: string) => `The change is larger than the ${needed} that two tests of an unchanged athlete can differ.`,
      lower: (needed: string) => `The change is larger than the ${needed} that two tests of an unchanged athlete can differ.`,
      'within-noise': (needed: string) => `Two tests of an unchanged athlete can differ by ${needed}. This is inside that.`,
      'cannot-tell': () => 'One of the tests gives no answer for this threshold.',
    },
    limited: 'One of these tests was too unsure to show a smaller change.',
    change: 'Change',
    chart: 'Both curves',
    band: 'Below the curves, the grey band is what two tests of an unchanged athlete can differ. A filled dot outside it is a change worth believing.',
    same: 'At the same effort',
    sameText: 'Smaller changes show here first. Lower lactate and heart rate at the same effort is a good sign, but one low sample proves nothing.',
    lactate: 'Lactate',
    hr: 'Heart rate',
    own: 'My own test-retest variation, %',
    ownHint: 'Leave empty to use the published value for the method. Test the same athlete twice within a week or two to find yours.',
  },

  library: {
    title: 'Saved tests',
    desktop: 'Your tests are in a file on this computer and nowhere else. Take a backup now and then.',
    browser: 'Your tests are in this browser on this device and nowhere else. Browsers can clear their storage, so take a backup now and then.',
    empty: 'No saved tests yet. Save the test on screen, or read a backup.',
    unnamed: 'No name',
    open: 'Open',
    openLabel: (who: string, when: string) => `Open ${who}, ${when}`,
    remove: 'Delete',
    removeLabel: (who: string, when: string) => `Delete ${who}, ${when}`,
    removed: 'Deleted.',
    backup: 'Save a backup',
    restore: 'Read a backup',
    restored: (n: number) => `${n} ${n === 1 ? 'test' : 'tests'} read from the file.`,
    unreadable: 'That file is not a LactateLab backup.',
    examples: 'Add made-up examples',
    failed: 'This browser does not allow saved tests. A private window does that.',
    opened: 'Opened.',
  },

  day: {
    title: 'Test day',
    intro: 'Keeps time, tells you when to sample, and takes the numbers with one thumb.',
    first: 'First stage',
    step: 'Step',
    minutes: 'Minutes per stage',
    pause: 'Pause to sample, seconds',
    pauseHint: '0 if you sample while the athlete keeps going.',
    sound: 'Sound and vibration',
    start: 'Set up the test',
    plan: 'The plan',
    planText: (stages: string, minutes: number) => `${stages}, ${minutes} minutes each, until the athlete cannot go on.`,
    replaces: 'This replaces the test on screen. You can undo it.',
    restTitle: 'Rest sample',
    restText: 'Take it before the warm-up. Wipe off the first drop.',
    begin: 'Start stage 1',
    stageOf: (n: number, effort: string) => `Stage ${n}: ${effort}`,
    next: (effort: string) => `Next: ${effort}`,
    left: 'left of the stage',
    leftPause: 'until the next stage',
    phase: { work: 'Hold the effort', ready: 'Get ready to sample', pause: 'Sample now' },
    sampleNow: (n: number) => `Sample stage ${n} now`,
    enterLactate: (what: string) => `Lactate, ${what}`,
    enterHr: (what: string) => `Heart rate, ${what}`,
    waiting: 'Heart rate now, lactate when the stage ends.',
    save: (v: string) => `Save ${v}`,
    skip: 'No sample',
    erase: 'Erase',
    hold: 'Hold the clock',
    resume: 'Go on',
    held: 'The clock is held',
    stop: 'Athlete stopped',
    stopTitle: 'Athlete stopped',
    stopText: (n: number, done: string, planned: string) => `Stage ${n} ended after ${done} of ${planned}. Take a last sample now.`,
    finish: 'See the result',
    finishWithout: 'Finish without it',
    soFar: 'So far',
    enough: 'Enough for an answer. It gets better until the athlete cannot go on.',
    more: (n: number) => `${n} more ${n === 1 ? 'sample' : 'samples'} before there is an answer.`,
    change: (n: number) => `Change stage ${n}`,
    abandon: 'Leave this test',
    abandonText: 'Leave without a result? What you have typed is thrown away.',
    fit: (what: string, v: string) => `${what} so far: ${v}`,
  },

  report: {
    title: 'Step test report',
    print: 'Print or save as PDF',
    back: 'Back to the test',
    summary: 'In short',
    lt1: (v: string, hr: string | null) => `Your first threshold is at about ${v}${hr ? `, around ${hr}` : ''}. Training below it is easy on the body and can be long.`,
    lt2: (v: string, hr: string | null) => `Your second threshold is at about ${v}${hr ? `, around ${hr}` : ''}. Above it you tire within minutes rather than hours.`,
    none: (l: string) => `This test gives no answer for ${l}.`,
    sure: 'How sure is this?',
    sureText: { firm: 'The samples agree well.', fair: 'Good enough to train by.', shaky: 'Use it as a rough guide.', none: '' } satisfies Record<Grade, string>,
    likely: (l: string, range: string) => `${l} is most likely ${range}.`,
    days: 'The same test on another day can land a few percent higher or lower even when your fitness has not changed.',
    zones: 'Your training zones',
    since: (date: string) => `Since ${date}`,
    next: 'For the next test',
    same: 'Use the same meter, the same stages and the same time of day.',
    data: 'The test',
    how: 'How it was done',
    protocol: (minutes: number | null, meter: string) => `${minutes ? `${minutes}-minute stages. ` : ''}${meter} lactate meter.`,
    methodLine: (l: string, name: string, source: string) => `${l}: ${name}. ${source}.`,
    notes: 'Notes',
    medical: 'This is training guidance from a few drops of blood. It is not a medical test and says nothing about health.',
    made: 'Made with LactateLab, which does everything on your own device.',
    missing: 'There is no test to report yet.',
  },

  footer: {
    privacy: 'Nothing you type leaves this device.',
    methods: 'Methods and sources',
    code: 'Source code',
  },
}

export type Texts = typeof en
