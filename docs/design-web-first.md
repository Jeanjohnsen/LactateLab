# Design: LactateLab, web first

*1 January 2027. Written before the build and corrected after it. Every decision marked **Call** was made by the
builder, not by the project owner, and is meant to be overruled if it is wrong.*

## What we are making

A web page where an athlete or a coach types or pastes a lactate step test and at once sees the two thresholds, how
sure they are, and the training zones. It works on a phone, works offline after the first visit, needs no account,
and never sends the test anywhere. The same code still builds the desktop app.

The bar set by the owner: **considerably better than [lactater](https://github.com/fmmattioni/lactater)** for the
people who actually run step tests.

## Who it is for

1. **The coach at the trainer or the track**, phone in one hand and lancet in the other. Needs the timer, the cue to
   sample, and big buttons.
2. **The athlete afterwards**, who wants to know "how hard is easy, how hard is hard, and can I trust it?"
3. **The coach three months later**, who wants to know whether the change is real.

Researchers who write papers are *not* the target. lactater serves them better, and the README says so.

## What the research changed

The brief assumed that lactater's analysis needs R. That is not quite right. Its author hosts
[exphyslab.com/lactate](https://www.exphyslab.com/lactate), a web form that runs the analysis on a server. We tried
it on its own cycling demo on 1 January 2027:

- It returned 17 thresholds after about 7 seconds. The test is posted to a server.
- The numbers are those of an older lactater: Log-log 83.7 W and LTP2 149.2 W, where version 1.0 gives 101 W and
  160 W for the same test. lactater's own release notes say 1.0 corrected several calculations.
- No intervals, no data checks, no zones, no saving, no comparison.

There are also free phone apps with a stage timer and automatic thresholds (for example Lact8 on iOS) and simple web
calculators. So "a web page that finds LT2" is not new. What we found nowhere in one free, open place is: **current
method definitions, live uncertainty, and plain words about when not to believe the number, without the test leaving
the phone.** That is the angle we keep.

## Compared with lactater 1.0

| | lactater 1.0 | LactateLab | Who is better |
|---|---|---|---|
| Number of methods | 20+ variants, incl. Stegmann, Keul, Simon | 16, the ones used in practice | lactater |
| Sports | cycling, running, swimming, rowing | cycling, running, rowing | lactater |
| Definitions from the original papers | yes | yes, and checked against lactater's published numbers | equal |
| To a first result | install R and the package, write code; or an older version on a server | open a page | **LactateLab** |
| On a phone, offline | recording only | everything | **LactateLab** |
| Privacy | local in R; the hosted form sends the test to a server | never leaves the device, enforced by the page's security policy | **LactateLab** over the form, equal to R |
| Uncertainty | on request (`ci = TRUE`), a few seconds | always on, updates as you type | **LactateLab** |
| What the interval is built on | scatter around the curve, widened for few stages | known meter error combined with the scatter | **LactateLab**, see "Uncertainty" |
| Rests on one stage? | full diagnostics, for those who read them | one sentence on the threshold itself | different audiences |
| "This test cannot tell you" | a list of checks; numbers are still printed | the number is withheld or marked, with what to do next time | **LactateLab** |
| Test day | form that records, .xlsx to R | timer, sample cue, one-hand keypad, result when you stop | **LactateLab** |
| Compare two tests | 18 methods against test-retest noise, curve-shape test | the two chosen thresholds, same noise, widened when a test was poor | lactater for depth, **LactateLab** for use |
| Series of tests, own test-retest noise | yes | own noise can be typed in; no trends | lactater |
| Report for the athlete | two-page PDF and web page | two printed pages | equal |
| Regression diagnostics, curve comparison | six panels | none beyond the stage check | lactater |
| MLSS, VLamax, race prediction, training load, population norms | yes | no | lactater |
| Teaching material with sources | excellent | short method notes with references | lactater |
| Reuse from code | R | TypeScript / JavaScript package without dependencies | depends on your language |

## Left out on purpose

- **Stegmann, Keul, Simon.** Stegmann needs samples in recovery; Keul and Simon fixed their slope on a 5% treadmill
  grade with 2 km/h stages. Few field tests meet that.
- **MLSS, VLamax, race prediction, training load, population norms.** Each is a product of its own. lactater has them.
- **Accounts, sync, sharing links.** They would break the privacy promise.
- **FTP as a name for LT2.** The old app called the two the same thing. They are not, so the app now says LT2.
- **FatMax as a zone.** It stays as a labelled proxy in the method list. A guess should not shape training zones.

## Decisions

### The methods

**Call:** Each method follows its original paper, with the reference in the code and in the app. What was wrong before:

| Method | Before | Now |
|---|---|---|
| Modified Dmax (the default) | line from the stage *after* the first rise | from the stage *before* it, as Bishop et al. (1998) wrote |
| Dmax | line between the measured end values; could pick a point above the line | line between the curve's ends (Cheng et al., 1992); only points below the line |
| IAT | lowest lactate + 1.5 | lactate at the lowest lactate/intensity ratio + 1.5 (Dickhuth et al., 1999) |
| Log-log | segments of two points allowed; crossing forced into the range | at least three stages per line; no answer when the lines cross outside the test |
| Segmented | three separate lines, clamped | one connected three-part line, exact optimum (LTP1, LTP2) |
| Fixed lactate | first crossing, also a falling one | last crossing where lactate rises, so an early dip cannot win |
| Baseline + 0.5 | from the lowest sample | from the rest sample, otherwise the first stage |

**Call: default pair.** LT1 = Baseline + 0.5. LT2 = Modified Dmax. Reasons and numbers are in
[methods.md](methods.md). The user can switch, and the choice is saved with the test.

### Uncertainty

A step test has 5 to 9 samples and the cubic uses 4 of its degrees of freedom. The scatter around the curve is
therefore a very poor estimate of the error: with 5 stages, one lucky fit gives a falsely narrow interval.

**Call:** start from what is known about the meter, and let the scatter of the test raise or lower it. The error
of hand-held meters comes from Mentzoni et al. (2024) and Bonaventura et al. (2015), raised after a check against
real tests ([methods.md](methods.md#the-error-of-the-samples)). The test is then re-sampled
several hundred times with that error, every method is run again, and the middle 90% is shown.

**Call:** one level, 90%, everywhere in the app.

The interval covers the samples only. Day-to-day variation is larger and belongs to the comparison of two tests. The
app says this next to the number.

**Call:** every default method leans on the last stage, so "without the last stage it would be X" is shown as a fact and not
used to lower the grade. The grade counts how much the answer moves when one of the *other* stages is left out.

### When the test cannot carry a conclusion

Dmax-type methods always return a number, also for a test that stopped at 2.5 mmol/L. **Call:** the app judges each
threshold as *firm*, *fair*, *shaky* or *no answer*, says why in one sentence, and says what to do next time.

### Comparing

**Call:** change against `1.645 x sqrt(SE1² + SE2²)`, where each SE is the larger of the method's known test-retest
error and the sampling error of that very test. So a poor test cannot produce a "real" gain.

### Storage

**Call:** IndexedDB in the browser, the existing SQLite file on the desktop, behind one interface. Backup to a file
and back on both. The page tells the user that browsers may clear storage and that a backup is theirs to take.

### What the page can do with a test

**Call:** the built web page carries a content policy that lets it contact its own address only. "Nothing leaves this
device" is then something the browser enforces, and Playwright tests it, not just something we write.

### Test day

**Call:** the clock is worked out from when it started, never counted up, so it is right after the phone has slept. The
keypad puts the decimal point in itself, because meters show one decimal and wet fingers miss small keys. A sample that
is due always comes before heart rate in the entry field.

### Dropped from the first version

- The simulated sensor and its button. It never read a real meter. The Rust command is still there.
- Renaming or deleting an athlete in one go. The name now belongs to each test.
- The running (% of threshold speed) and heart-rate (% of LTHR) zones, which had no source.
- Saving a single test as `.lactate.json`. Old files can still be read, and the backup holds every test.

### The package

**Call:** the core moves to `packages/core`, without dependencies and without text in any language. It returns codes,
the app turns them into sentences. All texts live in `src/i18n`, one file per language.

### The name

**Call (proposal):** LactateLab everywhere. It is what the repo is called, and a search found no other app using it.
The desktop identifier is unchanged, so existing libraries are found again.

## Order of work, and what goes first if time runs out

1. Correct numbers. 2. Uncertainty and warnings. 3. Web app with its own library, offline. 4. Compare. 5. Test day.
6. Report. 7. Package. Cut from the bottom.
