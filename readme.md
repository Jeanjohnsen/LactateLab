# LactateLab

Type in a lactate step test and see both thresholds, **how sure they are**, and your training zones. For cycling,
running and rowing. It runs in the browser on a phone or a laptop, works offline after the first visit, needs no
account, and never sends your test anywhere.

**Open it: [laktat.hojfrekvens.xyz](https://laktat.hojfrekvens.xyz)**

![A made-up cycling test. LT1 is 218 W, likely 158 to 235 W, and marked as shaky. LT2 is 269 W, likely 256 to 282 W. The curve shows each threshold as a band.](docs/images/test.png)

*The test in the picture is made up.*

## What it does

- **Two thresholds, each with a range.** The range follows every keystroke. Under it, one sentence says what the number
  rests on, and when a test cannot carry a conclusion the app says so instead of printing a number.
- **Entry that fits how tests are written down.** Type, or paste from a spreadsheet, a CSV file or a message. Decimal
  commas, Danish headers and paces like `3:45` are read.
- **Test day.** A stage timer that warns you before each sample, a keypad for one wet thumb, and a result the moment
  the athlete stops. A locked phone or a reload loses nothing.
- **Compare two tests.** Says whether a change is larger than two tests of an unchanged athlete can differ.
- **A report for the athlete.** Two printed pages in plain language.
- **A library on your own device**, with backup to a file.
- **English and Danish.** It starts in Danish in a Danish browser. The button at the top right changes the language, also
  of the report.

<img src="docs/images/test-day.png" width="300" alt="Test day on a phone: the clock, the samples so far, and a large keypad">

## Compared with lactater

[lactater](https://github.com/fmmattioni/lactater) by Felipe Mattioni Maturana is the reference for lactate thresholds in
open source. We test our numbers against the ones it publishes. Which one you want depends on who you are.

**Use LactateLab if** you run step tests and want an answer at the trackside, want to know how far to trust it, or
want to hand the athlete something readable.

**Use lactater if** you do research or work in R, or need something we do not have.

| | lactater 1.0 | LactateLab |
|---|---|---|
| Getting a result | Install R and the package and write code. Its author also hosts a [web form](https://www.exphyslab.com/lactate), which gave the numbers of an older version when we tried it on 1 January 2027 | Open a page |
| Phone, offline | Recording only | Everything |
| Where your test goes | Nowhere in R. The web form sends it to a server | Nowhere |
| Uncertainty | On request | Always on, with a plain sentence |
| A test that cannot answer | A list of checks. Numbers are still printed | The number is withheld, with what to do next time |
| On the day | A form that records | Timer, cue to sample, keypad, result |
| Comparing two tests | **18 methods, curve shape, own test-retest noise** | The two thresholds you chose, own noise can be typed in |
| Methods | **More, incl. Stegmann, Keul and Simon** | 16 |
| Regression diagnostics | **Six panels** | One sentence about the stage it leans on |
| MLSS, VLamax, race prediction, training load, norms, trends | **Yes** | No |
| Swimming | **Yes** | No |
| Teaching material | **Excellent** | Short notes with references |
| From code | R | TypeScript and JavaScript |

Where the two give different numbers for the same test, [docs/methods.md](docs/methods.md) says why.

## How far can you trust it?

- All 16 methods match lactater's published results for its demo test within 0.5 W. That is a test in this repo.
- In simulated tests with a known answer, the 90% ranges held it 89 to 95% of the time with the error we assume for a
  hand-held meter. With an error 60% larger than that, they held it 79 to 93% of the time.
- We ran it on published tests of 80 trained male cyclists. What held: two tests of one rider differed about as much as the
  app assumes, and it called a rider changed in 6% of the comparisons, where little should have changed.
- **The range is for that one test, not for the athlete.** It covers the error of the samples, not good and bad days. The
  next test landed outside it almost half the time.
- **Real samples scatter more than the meters alone explain**, so we have raised the error we assume. With the scatter of the
  real tests the 90% ranges now hold the true value 85 to 96% of the time. The price is wider ranges: with a hand-held meter
  LT1 is often called shaky.
- **LT2 is not the power you can hold for an hour.** With stages of 4 to 10 minutes it was on average within 5% of the
  measured maximal lactate steady state (17 riders), but 7 to 8% above the power of a 45-minute time trial. With shorter
  stages it came out 8 to 20% above the steady state. One rider can be 20 W off the average.
- **LT1 can come out too high.** In tests with one-minute stages it averaged 244 W, where the study measured the first
  threshold in the breath at 200 W. The app warns about this when stages are under 3 minutes. With longer stages LT1 has not
  been checked against a measured first threshold.
- **It has not been checked** for women, runners, rowers or beginners.
- The defaults are LT1 = Baseline + 0.5 mmol/L and LT2 = Modified Dmax. The evidence for and against them is in
  [docs/methods.md](docs/methods.md).

This is training guidance, not a medical test. FatMax is shown as a lactate proxy only, because fat burning can only be
measured from breath.

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # a static site in dist/, for any web host or folder
npm run preview    # the built site at http://localhost:4173, with offline support
```

`dist/` uses relative paths, so it can be put in any folder on any static host. Offline use needs https or localhost.
Every change to `main` is published to [laktat.hojfrekvens.xyz](https://laktat.hojfrekvens.xyz) when all tests pass.

### Desktop app

The same app in a native window, with the library in a SQLite file. It reads tests saved by the first version.

```bash
npm run tauri dev
npm run tauri build
```

This needs Rust through [rustup](https://rustup.rs). `src-tauri/rust-toolchain.toml` pins 1.85.0, because some newer
versions broke a Tauri dependency; the locked dependencies here also build with 1.96.1. `release.yml` builds
installers for Windows, macOS and Linux as a draft release when a `v*` tag is pushed.

## Use the calculations in your own code

The core is a package of its own in [packages/core](packages/core): TypeScript, no dependencies, nothing about screens.

```js
import { analyse } from 'lactatelab'

const { lt1, lt2, verdicts } = analyse({ sport: 'cycling', restLactate: 1.0, stages })
lt2.intensity // watts, or km/h for running
lt2.interval // { low, high, ... }
verdicts.lt2 // { grade: 'fair', reasons: [...] }
```

It is not on npm yet. See [its README](packages/core/README.md).

## Work on it

```bash
npm run lint
npm test                            # Vitest: the calculations, the storage, the screens
npm run test:e2e                    # Playwright against the built site
PW_CHANNEL=msedge npm run test:e2e  # the same in an installed Edge
npm run test:e2e:desktop            # optional, needs the setup described in wdio.conf.ts
```

| Path | What is in it |
|---|---|
| `packages/core` | The calculations and their tests |
| `src/views`, `src/components` | The screens |
| `src/i18n` | Every text in the app, one file per language. A new one is a copy of `da.ts`, listed in `index.ts` |
| `src/lib/library.ts` | Saved tests: IndexedDB in the browser, SQLite on the desktop |
| `vite-web.ts` | The offline worker, and the policy that keeps the page from contacting other servers |
| `src-tauri` | The desktop shell |
| `docs/methods.md` | Every method with its source, the error model, the simulations, the check against real athletes |
| `docs/design-web-first.md` | Why it is built this way |

## Licence

[MIT](LICENSE). The demo data in `packages/core/test/fixtures/lactater.ts` come from lactater, also MIT, with its notice.
