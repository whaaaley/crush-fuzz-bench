# crush-fuzz-bench

**How often crush-fuzz finds a planted bug in time, beside other bug finders with the same limit.**

A bug finder tries many inputs on a program until one breaks a rule that should always hold.
[Crush-fuzz](https://github.com/whaaaley/crush-fuzz) is one, and this benchmark gives it and the others the same bugs and the same time.
Its main workload is the information-flow control (IFC) register machine from Hritcu et al., "Testing Noninterference, Quickly", with 38 planted bugs, and the chart shows, for each bug finder, how many of its runs found their bug, over the 36 bugs that none of the starting inputs already fails.

<img src="results.svg" width="100%" alt="Runs that found their bug per strategy, IFC register machine">

## Background

The benchmark is `src/bench.ts`, and each bug finder is a file in `src/strategies/`.
[Workload](#workload) describes the planted bugs, and [Measures](#measures) says what counts as finding one.

## Usage

You need Node, Vite+ (`vp`), pnpm and GNU `timeout`, which the crush-fuzz and Jazzer.js runners call directly.
The benchmark runs every search on one machine, one after another, so leave the machine otherwise idle while it runs.

1. Clone this repository into the same folder as a crush-fuzz checkout, since the benchmark reads crush-fuzz from `../crush-fuzz`.
2. Install crush-fuzz's dependencies with `vp install` in `../crush-fuzz`.
3. Install this repository's dependencies with `vp install` here.
4. Run `vp run bench` here, which runs every strategy on every bug and writes `results.json`.
5. Run `vp run chart` here, which draws `results.svg` from `results.json`. It refuses results that lack a strategy, or where one ran on other bugs or seeds than the rest.

These environment variables change what a run covers:

- `BENCH_RUNS`: the runs per bug, each with its own random seed, 5 by default.
- `BENCH_LIMIT_SECONDS`: the search limit per run, 10 by default.
- `BENCH_STRATEGY`: one strategy to run, by its name in [Strategies](#strategies).
- `BENCH_BUGS`: a comma-separated list of bug indexes to run.
- `BENCH_WORKLOAD=discount`: the second workload instead of the register machine, as [Workload](#workload) describes.

A run replaces only its own rows in `results.json` and keeps the rest, as long as its runs, limit, machine and versions match the file's, which [Measures](#measures) details; so strategies can be run one at a time with `BENCH_STRATEGY`.
The chart in this README comes from 5 runs per bug at 10 seconds each, the defaults, run one strategy at a time.

## Results

These are the register machine's runs in `results.json`, measured on 2026-12-28 on a MacBook with an Apple M2, with crush 0.3.15, Jazzer.js 4.0.0, 5 random seeds per bug and a limit of 10 seconds per run.
All times are in seconds, and [Measures](#measures) says what each column means.
The table and the chart leave out 2 of the 38 bugs, `NOOP#0` and `STORE#1`: one of the seeds already fails each, so the strategies that start from the seeds had nothing to search for.

| Bug finder      | Runs that found their bug | Bugs found | Capped mean | Search mean | Whole-run mean |
| --------------- | ------------------------: | ---------: | ----------: | ----------: | -------------: |
| crush-fuzz      |                 22 of 180 |    9 of 36 |        9.87 |        8.95 |           9.87 |
| hand-written    |                170 of 180 |   34 of 36 |        0.59 |        0.04 |           0.69 |
| FuzzChick+seeds |                 76 of 180 |   17 of 36 |        6.50 |        1.70 |           6.60 |
| FuzzChick       |                 51 of 180 |   18 of 36 |        7.60 |        1.54 |           7.70 |
| Jazzer.js+seeds |                 33 of 180 |    9 of 36 |        8.60 |        2.37 |           9.76 |
| Jazzer.js       |                  0 of 180 |    0 of 36 |       10.00 |        none |          11.34 |
| pure random     |                  0 of 180 |    0 of 36 |       10.00 |        none |          10.10 |

## Takeaways

These follow from [Results](#results) and, for the discount workload, from its rows in `results.json`:

- The paper's hand-written generator finds nearly every register machine bug, far more than any general search, since it builds indistinguishable pairs by construction.
- FuzzChick, with or without the seeds, finds a register machine bug in 2.3 to 3.5 times as many runs as crush-fuzz, so mutating whole states still beats crush-fuzz's field-by-field edits on that machine.
- Crush-fuzz and Jazzer.js started from the seeds each find 9 of the register machine's bugs, and fewer of crush-fuzz's runs find one.
- Pure random and Jazzer.js from an empty corpus find none of these 36 bugs. Pure random found `NOOP#0`, one of the two left out, in one run of five.
- On the discount workload every strategy started from the seeds finds the bug in every run, crush-fuzz within milliseconds, while Jazzer.js from the seeds takes 1.4 seconds on average. FuzzChick without the seeds misses one run of five, Jazzer.js from an empty corpus finds it in only two, and pure random in none.

## Workload

The code every strategy searches lives in `workload/`, which is a crush project of its own.

### Register machine

`workload/src/` ports the `register/` folder of QuickChick's TestingNoninterference: the machine, its table of rules, the indistinguishability relation and the single-step noninterference property `ssni`.
Each bug weakens one rule of the table in one way, as `bugsOf(defaultTable)` derives them, 38 in all.

The seeds every seeded strategy starts from are the inputs of the workload's tests, in `workload/src/holds.cases.ts`.
Each case was written by hand, with its expected verdict worked out from the machine's rules, and is kept only while crush's record shows it catches a change no other test catches.
A bug that one of those inputs already fails is found by the tests rather than by a search, so `results.json` marks it `revealed` for every seeded strategy and gives it as found at time zero, without a run. The chart and the table in [Results](#results) leave such a bug out for every strategy, so each run they count is a search that ran.

### Discount

The second workload, `workload/src/discount.ts`, has `discountOf` give an order its discount behind four nested decisions on its tier, total and item count, and the property `discountHolds` holds while no discount passes 20.
Its one planted bug, `discount#0`, gives a gold order of exactly 100 with more than three items a discount of 21, so a search must hit an exact total and a matching string at once.
Its seeds are the orders the property's tests pass, in `workload/src/discount.cases.ts`, and none of them fails the bug.
Each strategy searches it the same way it searches the register machine, with Jazzer.js's bytes decoded by `src/strategies/discount.codec.ts`.
Its rows sit in `results.json` beside the register machine's, and the chart draws only the register machine.

## Strategies

A strategy is one way of searching for a bug's counterexample, and each is a file in `src/strategies/`:

- `pure random`: draws two states apart under one observer.
- `hand-written`: the paper's hand-tuned generator, which builds an indistinguishable pair by construction.
- `FuzzChick`: coverage-guided mutation of kept inputs, after Lampropoulos et al.'s FuzzChick.
- `FuzzChick+seeds`: FuzzChick started from the seeds.
- `Jazzer.js`: libFuzzer bytes decoded into an input by `src/strategies/codec.ts`, from an empty corpus.
- `Jazzer.js+seeds`: the same, started from the seeds.
- `crush-fuzz`: the plugin as a user installs it, in a fresh project whose test declares one property per bug, each called with every seed. Crush records that project once, then crush-fuzz runs once per random seed over every property, searching each for the limit through its `targetTime` setting, so Vitest starts once per random seed rather than once per bug.

## Measures

The table in [Results](#results) gives these figures for each strategy, and the chart draws the first:

- **Found:** the runs that found their bug, and how many of the bugs any run found. Crush-fuzz stands first, and the others follow by their runs.
- **Capped mean:** the mean search time over all runs, a miss counting as the limit, given beside the found count and never in its place.
- **Search and whole-run time:** the mean search time over the runs that found their bug, and the mean whole-run time over every run. Search time starts when each tool's own budget starts. Whole-run time runs from spawn to exit, so it includes Jazzer.js's process start, and it is kept for a miss too. Crush-fuzz runs every bug in one Vitest process, so its whole-run time is its search time, or the limit on a miss.

### Fairness

- **Same limit:** every strategy gets the same search limit per bug and seed.
- **Best setup:** each strategy runs the way that serves it best, crush-fuzz in one shot and Jazzer.js with its process start outside its limit. One-time setup, such as Jazzer.js's build or crush-fuzz's install and record, runs before the limit starts.
- **Sanity check:** a strategy that fails the correct rules within 2 seconds stops the bench before any timing.

### Checked results

- **Counterexamples:** every counterexample is checked before it counts. One from a run that ended past the limit counts as a miss, and one that passes under its bug or fails the correct rules stops the bench.
- **Uncheckable finds:** a crush-fuzz find whose input crush could not keep a copy of cannot be checked, so it counts as a miss, and the bench prints a line naming it.
- **Merging:** `results.json` records hashes of the bench's `src/` and `workload/` and of crush-fuzz's `src/`, the installed crush, Vite+, Jazzer.js and fast-check versions, Node and the CPU. A later run merges only into rows where all of them match, except that a change to crush-fuzz alone keeps every other strategy's rows and replaces only crush-fuzz's.
- **Versions:** the crush-fuzz workload installs crush at the exact version crush-fuzz's own install resolved, and Vite+ at the bench's.

## Project structure

- `src/bench.ts`: runs the chosen strategies on the chosen bugs and writes `results.json`.
- `src/results.ts`: the shape of `results.json`.
- `src/versions.ts`: reads the installed tool versions `results.json` records.
- `src/strategies/`: one file per strategy, and the codecs that turn Jazzer.js's bytes into inputs.
- `src/register/`: the hand-written generator, ported from the paper's source and left out of the format check so it stays line for line with it.
- `scripts/chart.ts`: draws `results.svg` from `results.json`.
- `workload/`: the register machine, its rules and property, the discount workload, and the cases its tests run, in a crush project of its own.
- `runs/`: saved `results.json` files from earlier runs, which the takeaways and the plugin's design decisions were judged on.

## Testing instructions

The benchmark's own tests are beside its code in `src/`, and the workload's are in `workload/src/`. Each command runs from the repository root:

- `scripts/check test`: the benchmark's tests.
- `scripts/check cov`: the same tests with their coverage of everything in `src/`. The files that start other programs, such as `src/bench.ts`, run only in the benchmark itself, so they show as not covered.
- `vp run typecheck`: types, with `tsc`.
- `vp run check`: formatting and lint together, through `vp check`.

## Code style

- `vite.config.ts` sets the format and the lint rules, and takes the ones our projects share from `lint.shared.ts`.
- `.canon/canon.toml` names the shared rules on text and scripts, which are in `.canon-shared/`.

## License

Crush-fuzz-bench is released under the [MIT license](LICENSE), copyright 2026 Dustin Dowell.
The register machine and the hand-written generator are ported from [QuickChick/TestingNoninterference](https://github.com/QuickChick/TestingNoninterference), also under the MIT license, copyright 2012-2014 Catalin Hritcu, Leonidas Lampropoulos, Antal Spector-Zabusky, Arthur Azevedo de Amorim, Maxime Dénès, John Hughes, Benjamin C. Pierce and Dimitrios Vytiniotis.
