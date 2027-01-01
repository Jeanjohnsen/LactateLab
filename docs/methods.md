# Methods, evidence and choices

Every number LactateLab shows is described here: where the definition comes from, how well it holds, and where we
made a choice. The code is in [packages/core/src](../packages/core/src).

## The methods

Checked against the numbers lactater 1.0 publishes for its demo data: all 16 methods agree to the rounded watt
([the test](../packages/core/test/lactater.test.ts)).

| Method | How it is read | Paper |
|---|---|---|
| **Baseline + 0.5** (default LT1), + 1.0, + 1.5 | where the curve rises through the rest sample plus that amount; without a rest sample, the first stage | [Zoladz et al., 1995](https://doi.org/10.1113/jphysiol.1995.sp020959) |
| Log-log | two connected straight lines through log lactate against log intensity; the point where they meet | [Beaver et al., 1985](https://doi.org/10.1152/jappl.1985.59.6.1936) |
| Lowest lactate/intensity | where lactate divided by intensity is lowest, on a natural spline | [Dickhuth et al., 1999](https://doi.org/10.1055/s-2007-971105) |
| Individual threshold (IAT) | 1.5 mmol/L above the lactate at that point | same |
| LTP1, LTP2 | three connected straight lines; the two places where they meet | [Hofmann et al., 1997](https://doi.org/10.1097/00005768-199706000-00005) |
| Dmax | the point of the cubic furthest from the line between its two ends | [Cheng et al., 1992](https://doi.org/10.1055/s-2007-1021309) |
| **Modified Dmax** (default LT2) | the same, but the line starts at the stage before the first rise of 0.4 mmol/L or more | [Bishop et al., 1998](https://doi.org/10.1097/00005768-199808000-00014) |
| Exponential Dmax | Dmax on a constant plus an exponential | [Hughson et al., 1987](https://doi.org/10.1152/jappl.1987.62.5.1975) |
| Log-log Modified Dmax, Log-log Exponential Dmax | the line starts at the Log-log point | [Jamnick et al., 2018](https://doi.org/10.1371/journal.pone.0199794) |
| Fixed 2, 3, 4 mmol/L | where the curve rises through that value | [Kindermann et al., 1979](https://doi.org/10.1007/BF00421101); [Heck et al., 1985](https://doi.org/10.1055/s-2008-1025824) |

### Where the papers leave room, and what we do

- **The curve** is a cubic through the exercise stages, or a parabola with only four. The rest sample sets the baseline
  and never shapes the curve: it was not taken at an intensity.
- **A curve that is not monotonic.** A cubic can dip at the start or bend over at the end. A fixed level is therefore
  read at the *last* place where the curve rises through it. In the Dmax family only points below the line, on a part
  that bends upward, count. If there is none, the method gives no answer.
- **An answer outside the test is no answer.** Nothing is extrapolated or forced back into the range.
- **An unfinished last stage** is placed by the minutes completed ([Kuipers et al., 2003](https://doi.org/10.1055/s-2003-42020)).

### Where we differ from lactater 1.0

| Difference | Why |
|---|---|
| LTP needs 7 stages; lactater accepts 6 | three connected lines have 6 unknowns, so 6 stages are always fitted perfectly |
| No LTP2 when lactate slows down at the end; lactater gives 335 W for its plateau example | a turn point is where lactate starts to rise *faster* |
| lactater can put the rest sample into the curve (`include_baseline`); we never do | see above |
| No Stegmann, Keul, Simon, and no free choice of curve | see the [design](design-web-first.md) |

## Why these two defaults

**LT1 = Baseline + 0.5.** It is what most people mean by "the first rise", and lactater's default too. It is also
hard to measure, and the app says so: see the table below. It can also come out
[too high for a first threshold](#against-what-the-athlete-could-hold), as it did with one-minute stages.

Baseline + 1.0 is far steadier, but it is not the same thing. In two studies with 3-minute stages it landed near the power
the riders could hold for 30 to 60 minutes
([Płoszczyca et al., 2020](https://doi.org/10.1186/s13102-020-00219-3): 6.7 W below the maximal lactate steady state;
Bishop et al., 1998: 179 W against 183 W for one hour). As a ceiling for easy training it would be too high.

**LT2 = Modified Dmax.** The evidence is mixed:

| Study | What it found |
|---|---|
| [Heuberger et al., 2018](https://doi.org/10.1371/journal.pone.0206846), 48 cyclists, repeated tests | recommended for its repeatability and its link to performance (r = 0.94 with a time trial), but about 30 W away from it |
| Jamnick et al., 2018, 17 trained cyclists, 4-min stages | within 8 W of the maximal lactate steady state; Log-log Modified Dmax was closest (1 W) |
| Płoszczyca et al., 2020, 12 elite cyclists, 3-min stages | 32 W *above* the steady state; Dmax was 2 W below |
| Bishop et al., 1998, 24 women, 3-min stages | 212 W, against 183 W held for one hour; Dmax 179 W |

So Modified Dmax is a good yardstick to follow an athlete with. With stages shorter than 4 minutes it tends to lie
above what can be held for an hour, and the app says so for such tests. In our own check it came within 5% of the steady
state with stages of 4 to 10 minutes, but lay 7 to 8% above a 45-minute time trial with stages of 5: see
[below](#against-what-the-athlete-could-hold).

## How sure is the number?

### What goes in

The error of the meter, as sd = √(constant² + (share × lactate)²):

| | constant | share | at 1 / 4 / 8 mmol/L | based on |
|---|---|---|---|---|
| Hand-held | 0.10 | 5% | 0.11 / 0.22 / 0.41 | [Mentzoni et al., 2024](https://doi.org/10.1007/s00421-024-05572-6): 0.15 to 0.22 across 0.9 to 4.9 mmol/L; [Bonaventura et al., 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4306774/); [Tanner et al., 2010](https://doi.org/10.1007/s00421-010-1379-9): 0.1 below 4 and 0.5 above 8 for the Lactate Pro |
| Laboratory | 0.04 | 2% | 0.04 / 0.09 / 0.16 | Mentzoni et al., 2024: 0.06 between two stationary analysers |

The scatter of the test itself then raises or lowers that error. The published error counts as four samples, so a
single lucky fit cannot make the interval vanish and a messy test still widens it.

The test is re-sampled 400 times with that error, every method is run on each copy, and the middle 90% is shown.

### Does it hold?

Made-up athletes with a known curve, "measured" with that error
([the script](../packages/core/scripts/simulate.ts), 300 tests each). The interval should contain the true value 90
times out of 100.

| | inside, hand-held | typical width | inside, laboratory | typical width | inside, if the meter is 60% worse than assumed |
|---|---|---|---|---|---|
| Baseline + 0.5 | 90% | ±12% | 91% | ±4% | 82% |
| Baseline + 1.0 | 90% | ±5% | 91% | ±2% | 82% |
| Log-log | 94% | ±10% | 93% | ±6% | 87% |
| Lowest lactate/intensity | 92% | ±15% | 95% | ±7% | 84% |
| LTP1 | 95% | ±12% | 96% | ±6% | 91% |
| Fixed 2 | 91% | ±3% | 90% | ±2% | 82% |
| Modified Dmax | 95% | ±5% | 97% | ±3% | 86% |
| Dmax | 93% | ±3% | 96% | ±1% | 88% |
| Exponential Dmax | 91% | ±2% | 93% | ±1% | 83% |
| Log-log Modified Dmax | 92% | ±4% | 94% | ±2% | 86% |
| IAT | 92% | ±5% | 94% | ±2% | 85% |
| LTP2 | 96% | ±5% | 97% | ±2% | 92% |
| Fixed 4 | 92% | ±2% | 95% | ±1% | 83% |

"True value" means what the same method gives without measurement error. The simulation cannot say which method is
right about the body, only how much the samples blur it. Real tests have errors it does not know about: sweat on the
strip, a late sample, a stage that was not steady. [Real tests](#the-error-of-the-meters) scatter more than these, and the
range probably holds the true value 8 to 9 times in 10.

**The plain result:** with a hand-held meter and one rest sample, LT1 is known to within about 12% and LT2 to within
about 5%. The app shows that instead of hiding it, and suggests what helps: two rest samples averaged, more stages
around the first rise, a laboratory analyser.

### Why the number can sit at the end of its range

Modified Dmax starts its line at the stage before the first rise of 0.4 mmol/L. When one rise is 0.3, a little error in
a sample moves the start one stage down, and the answer jumps with it. The range then reaches much further to one side.
That is a property of the method on that test, not a fault in the range.

### What the interval leaves out

Day-to-day variation: sleep, carbohydrate, heat, the previous days' training. It belongs to the comparison of tests. In
real tests the threshold of the next test was [outside the range about half the time](#the-range-next-to-the-difference-between-two-tests).

## Firm, fair, shaky, no answer

| | Interval | One stage left out moves it | Also |
|---|---|---|---|
| Firm | within ±4% | less than 5% | |
| Fair | within ±10% | less than 15% | 5 stages; a sample that does not fit; lactate fell at the start (LT1); the last stage levelled off |
| Shaky | wider | more | 4 stages; stopped at 4 to 6 mmol/L (Dmax family and LTP2); started above 2 mmol/L (LT1); the method often fails |
| No answer | | | fewer than 4 stages; stopped below 4 mmol/L (Dmax family and LTP2); LT1 above LT2; the method fails in most copies |

These limits are ours. In real tests a better grade did [repeat better](#the-range-next-to-the-difference-between-two-tests).

**Stopping early.** The Dmax family always gives a number, also for an athlete who stopped halfway. Compared with the
same athlete going to 7 to 13 mmol/L, the simulation gives:

| Peak lactate | 3 | 4 | 5 | 6 | 8 |
|---|---|---|---|---|---|
| Modified Dmax | −14% | −10% | −9% | −7% | −3% |
| Dmax | −20% | −15% | −11% | −9% | −4% |
| IAT, Baseline + 1.5, Fixed 4 | 0 to −1% | | | | |

**The last stage.** For the same reason the Dmax family leans on the last stage: without it Modified Dmax drops by 8%
in a typical test. That is how the method works and does not lower the grade, but the app shows it.

**A sample that does not fit** is one that disagrees with two different curves through all the other samples. In 400
ordinary simulated tests this was raised in 0.5%. A sample 1 mmol/L too high was found in 96%, one 0.5 mmol/L too high
in only 25%.

## Comparing two tests

A change counts when it is larger than 1.645 × √(error₁² + error₂²): the size that two tests of an unchanged athlete
exceed one time in ten. Each error is the larger of

- the test-retest variation of the method. The values come from lactater, which computed them from the open data of
  Heuberger et al. (2018): 5.1% for Modified Dmax and 8.2% for Baseline + 0.5. They are for trained cyclists. We found
  no open data for running; published values are of a similar size. You can type in your own. A second set of data gave
  [8.0% and 7.0%](#two-tests-of-the-same-athlete).
- the sampling error of that very test. A poor test therefore cannot produce a "real" gain.

With two clean tests this means about **12% for Modified Dmax and 19% for Baseline + 0.5**. That is a lot, and it is
why the app also shows lactate and heart rate at the same effort, where smaller changes can be seen, without a verdict.

## Checked against real athletes

Everything above about ranges rests on made-up athletes. Here the same code is run on published step tests of 80 trained
men on bicycles ([the script](../packages/core/scripts/validate.ts)). The raw data are not in this repository.

| Data | Athletes | Tests | What we use it for |
|---|---|---|---|
| [Heuberger et al., 2018](https://doi.org/10.1371/journal.pone.0206846), [data](https://doi.org/10.6084/m9.figshare.7240571) (CC BY 4.0) | 49 | 218: up to five each in ten weeks, 5-min stages, hand-held meter | two tests of one athlete; a 45-min time trial and a race |
| [Pallarés et al., 2016](https://doi.org/10.1371/journal.pone.0163389) (CC BY 4.0) | 14 | 28: two each, 2 to 5 days apart, 25 W every minute, hand-held meter | two tests of one athlete; steady state for 13 |
| [Jamnick et al., 2018](https://doi.org/10.1371/journal.pone.0199794), [data](https://osf.io/293ns/) (no licence stated) | 17 | 68: four each, stages of 3, 4, 7 and 10 min, laboratory analyser | measured maximal lactate steady state |
| [Biosen and Lactate Scout](https://doi.org/10.6084/m9.figshare.28263428), 2025 (CC BY 4.0) | 15 | 125 moments with double samples | the error of the meters |

Numbers in brackets are 90% ranges, made by drawing the athletes again at random.

**What holds**

- The test-retest values that `compare` uses fit what we see.
- `compare` rarely calls an unchanged athlete changed: 15 of 272 comparisons, 6%.
- With stages of 4 to 10 minutes, Modified Dmax is on average within 5% of the measured steady state.
- A better grade means a steadier answer.

**What does not hold, or only partly**

- The range on a single test is *not* the range for the athlete. The next test lands outside it about half the time.
- The error we assume for the meters is probably too small. In real tests the 90% ranges cover the sampling error
  perhaps 8 to 9 times in 10, not 9 or more.
- Modified Dmax lies 7 to 8% *above* the power held in a 45-min time trial, also with 5-min stages.
- Baseline + 0.5 can come out far too high for a first threshold. In two of the three sets it was within 2% of the steady
  state or the 45-min power, and there it is no ceiling for easy training.

### Two tests of the same athlete

Typical error between tests, against the value in `retestCv`:

| | assumed | Heuberger | Pallarés |
|---|---|---|---|
| Baseline + 0.5 | 8.2% | 8.1% (6.5 to 9.4) | 8.0% (4.7 to 9.9) |
| Modified Dmax | 5.1% | 5.0% (4.2 to 5.5) | 7.0% (4.6 to 8.8) |
| Modified Dmax, where the app gives an answer | | 4.2% (3.8 to 4.5) | 7.0% (4.6 to 8.8) |

The agreement with Heuberger is no independent proof: lactater computed the assumed values from the same file. Pallarés
is independent, but small, and its one-minute stages are not what we recommend. In Heuberger two of the other methods came
out a little steadier than assumed: LTP2 (4.8% against 6.0%) and Lowest lactate/intensity (8.3% against 9.4%), and the
difference did not grow with the time between the tests, from 2 to 10 weeks. In Pallarés Fixed 2 mmol/L was useless (30%).

Half of Heuberger's riders were given erythropoietin during the study, and the file does not say who. All are used here.
Real changes make the differences larger on average, so the numbers are if anything too high.

### How often is an unchanged athlete called changed?

| | Baseline + 0.5 | Modified Dmax |
|---|---|---|
| Heuberger, each test and the next | 10 of 133, 7.5% (3.9 to 11.6) | 3 of 111, 2.7% (0 to 5.3) |
| Pallarés, 2 to 5 days apart | 0 of 14 | 2 of 14 |

Of the 13 changes in Heuberger 12 were upward, so some may be real. The price is caution: half of the comparisons needed
a change of at least 19% (Baseline + 0.5) or 12% (Modified Dmax), and in 36 and 58 of Heuberger's 169 pairs the app said
that it cannot tell. Alone, 11% of his tests gave no LT1 and 20% no LT2.

### Against what the athlete could hold

Threshold minus the yardstick, mean over the riders (the percentage is the mean of each rider's own):

| Stages | Yardstick | Modified Dmax | Baseline + 0.5 |
|---|---|---|---|
| 1 min (Pallarés, 13 riders) | steady state | **+48 W, +20%** | −4 W, −2% |
| 3 min (Jamnick, 16 and 17) | steady state | **+20 W, +8%** (14 to 27 W) | −29 W, −11% |
| 4 min (Jamnick, 17) | steady state | **+5 W, +2%** (0 to 10 W) | −36 W, −13% |
| 7 min (Jamnick, 16 and 17) | steady state | **−10 W, −4%** (−15 to −5 W) | −37 W, −14% |
| 10 min (Jamnick, 14 and 16) | steady state | **−13 W, −5%** (−20 to −5 W) | −43 W, −16% |
| 5 min (Heuberger, 29 and 37) | 45-min time trial a week later, start of the study | **+19 W, +7%** (16 to 23 W) | −6 W, −2% |
| 5 min (Heuberger, 40 and 43) | 45-min time trial a week later, end of the study | **+21 W, +8%** (17 to 26 W) | 0 W |
| 5 min (Heuberger, 31 and 32) | uphill race of about 100 min | **+24 W, +10%** (14 to 33 W) | −2 W, +1% |

- **Longer stages give a lower Modified Dmax.** Four minutes came closest to the steady state. Log-log Modified Dmax was
  closer still (+1 W at 4 min), as the authors found.
- **For one rider it is less exact.** Around the mean the riders spread with an sd of 12 to 17 W in Jamnick and in the
  first time trial 11 W. A miss of 20 W is not unusual.
- **The steady state is not one hour of racing.** That may be why the same method fits one yardstick and lies above the
  other. Whoever wants the power for an hour should expect it below LT2.
- **Baseline + 0.5 is meant to lie well below both**, as it does in Jamnick. In the two others it does not. Heuberger took
  no rest sample and started at 175 W, Pallarés had one-minute stages, but we do not know if that is the reason.
- **Against a measured first threshold there is only one average.** Pallarés et al. put the first ventilatory threshold, read
  from the breath, at 200 W, the steady state at 255 W and the second ventilatory threshold at 304 W. In the same tests our
  Baseline + 0.5 is 244 W on average, and Modified Dmax 295 W. The authors found the same: 0.5 mmol/L
  above the first rise matches the steady state, not the first threshold. That is with one-minute stages. With longer ones
  LT1 is unchecked.

Pallarés' file does not hold every steady-state trial. We take the highest one in it that rose by less than 1 mmol/L,
which gives 248 W on average against 255 W in the paper.

### The range next to the difference between two tests

The sd of one test, in percent, for pairs where the app gave an answer:

| | Seen between two tests | Sampling error alone, as the app computes it | Second test inside the first range |
|---|---|---|---|
| Baseline + 0.5, Heuberger | 7.9 | 5.4 (median 3.4) | 41% |
| Modified Dmax, Heuberger | 4.2 | 3.0 (median 2.4) | 55% |
| Baseline + 0.5, Pallarés | 7.7 | 11.1 (median 6.3) | 50% |
| Modified Dmax, Pallarés | 6.8 | 5.4 (median 4.8) | 57% |

If the samples were the only error, the last column would say about 75%. The rest is the athlete's day and the test
itself. This is why `compare` uses the larger of the two errors, and why the range must not be read as "next time you
will be in here". Half of the ranges were narrower than ±4.1% for LT1 and ±3.7% for LT2 in Heuberger, and than ±8.2% and
±6.7% in Pallarés.

The grades sort the tests as they should (sd of one test, by the worse grade of the two):

| | Firm | Fair | Shaky |
|---|---|---|---|
| Baseline + 0.5 | too few (3 pairs) | 4.8% | 10.2% |
| Modified Dmax | 2.8% | 4.1% | 5.8% |

### The error of the meters

Real samples lie further from a smooth curve than our made-up ones. The median scatter, as a multiple of the error we
assume, with made-up tests as the scale:

| | Real tests | Made up, true error 1 × | 1.5 × | 2 × |
|---|---|---|---|---|
| Hand-held | 1.59 (Heuberger), 1.16 (Pallarés) | 0.94 | 1.34 | 1.74 |
| Laboratory | 1.82 (Jamnick) | 1.21 | 1.59 | 1.95 |

That looks like a true error of 1.3 to 1.8 times the assumed one. Some of it can be that real curves have another shape
than ours, and this cannot be told apart. Double samples point the same way. Two hand-held readings from the same finger
differed by a typical 0.21 mmol/L (sd of one reading) at 2 to 4 mmol/L, where we assume 0.17, and now and then by far
more. Samples from two fingers in a laboratory analyser gave 0.16, where we assume 0.07, which is the error of the
analyser alone. The file has no legend, so which column is which finger is our reading of it.

In the simulation a true error 1.3 times the assumed one leaves 85% (LT1) and 89% (LT2) inside the hand-held range, and
2 times leaves 81% of both. With a laboratory analyser, 2 times leaves 79% and 92%. It is not worse because the app
already widens the range when the samples of a test scatter.

**The assumed errors have not been changed.** With 0.15 and 7.5% for hand-held meters, the typical range in Heuberger would
grow from ±4.1 to ±5.1% for LT1 and from ±3.7 to ±4.2% for LT2, and `compare` would call just as many athletes changed.

### Stopped early, or just low lactate?

The app takes a peak below 6 mmol/L as a sign that the athlete stopped early. In Jamnick, where the tests were maximal, 35
of 68 ended at 4 to 6 mmol/L and 5 below 4, most often with long stages. The former missed the steady state by about as
much as the others (4-min stages: +2% against +1%). In the repeated tests, though, pairs with such a low peak differed
more: 5.5% (4.5 to 6.3) against 4.2% (3.5 to 4.7). So the lower grade has something to it, but the reason the app gives
can be wrong: some athletes never get above 6.

### What this does not tell you

- All are trained men on bicycles. There is nothing here about women, running, rowing, beginners or young athletes.
- The steady state rests on 17 and 13 riders.
- No file has a measured first threshold for each rider, nor a race of exactly one hour.
- An open set of 835 tests from [Trinity College Dublin](https://doi.org/10.5281/zenodo.10841412), 284 of them running,
  has not been looked at. By its description it has no repeated tests and no steady state, so it could not answer these
  questions.

### Do it again

Download the four files to a folder outside the repository and run

```bash
node packages/core/scripts/validate.ts <folder>
```

It takes less than half a minute and prints every number above, and the other 14 methods. The coverage numbers come from
`simulate.ts coverage handheld 1.3`, `handheld 2` and `laboratory 2`.

## Zones

- **Five zones** (default): zone 3 lies between LT1 and LT2, as in [Seiler, 2010](https://doi.org/10.1123/ijspp.5.3.276).
  The cut between zones 1 and 2 is 75% of the power at LT1, or 80% of the speed when running. Zone 5 starts halfway
  between LT2 and the last stage. No marker in the blood separates these, so both cuts are approximations.
- **Three zones**: below LT1, between, above LT2.
- **Coggan's seven power zones**, cycling only, with LT2 in the place of functional threshold power. They are not the
  same thing. Modified Dmax often lies higher, and the zones then come out too hard.

The zones of the old app in percent of threshold speed and threshold heart rate are gone: we found no source for them.

## FatMax is a proxy

Where fat burning peaks can only be measured from breath. In 33 trained people it lay at 63% of maximal oxygen uptake
on average, and the first rise in lactate at 61% ([Achten and Jeukendrup, 2004](https://doi.org/10.1055/s-2003-45231)).
The app shows the lowest lactate/intensity point as a stand-in and calls it a proxy. It is not used for zones.
