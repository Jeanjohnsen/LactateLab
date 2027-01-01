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
hard to measure, and the app says so: see the table below. Baseline + 1.0 is far steadier, but it is not the same
thing. In two studies with 3-minute stages it landed near the power the riders could hold for 30 to 60 minutes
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
above what can be held for an hour, and the app says so for such tests.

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
strip, a late sample, a stage that was not steady.

**The plain result:** with a hand-held meter and one rest sample, LT1 is known to within about 12% and LT2 to within
about 5%. The app shows that instead of hiding it, and suggests what helps: two rest samples averaged, more stages
around the first rise, a laboratory analyser.

### Why the number can sit at the end of its range

Modified Dmax starts its line at the stage before the first rise of 0.4 mmol/L. When one rise is 0.3, a little error in
a sample moves the start one stage down, and the answer jumps with it. The range then reaches much further to one side.
That is a property of the method on that test, not a fault in the range.

### What the interval leaves out

Day-to-day variation: sleep, carbohydrate, heat, the previous days' training. It belongs to the comparison of tests.

## Firm, fair, shaky, no answer

| | Interval | One stage left out moves it | Also |
|---|---|---|---|
| Firm | within ±4% | less than 5% | |
| Fair | within ±10% | less than 15% | 5 stages; a sample that does not fit; lactate fell at the start (LT1); the last stage levelled off |
| Shaky | wider | more | 4 stages; stopped at 4 to 6 mmol/L (Dmax family and LTP2); started above 2 mmol/L (LT1); the method often fails |
| No answer | | | fewer than 4 stages; stopped below 4 mmol/L (Dmax family and LTP2); LT1 above LT2; the method fails in most copies |

These limits are ours.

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
  no open data for running; published values are of a similar size. You can type in your own.
- the sampling error of that very test. A poor test therefore cannot produce a "real" gain.

With two clean tests this means about **12% for Modified Dmax and 19% for Baseline + 0.5**. That is a lot, and it is
why the app also shows lactate and heart rate at the same effort, where smaller changes can be seen, without a verdict.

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
