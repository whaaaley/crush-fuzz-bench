# crush-fuzz-bench

Times [crush-fuzz](https://github.com/whaaaley/crush-fuzz) against other bug finders on the information-flow control (IFC) register machine noninterference benchmark of Hritcu et al., "Testing Noninterference, Quickly".

<img src="results.svg" width="100%" alt="Runs that found their bug per strategy, IFC register machine">

## Run it

Clone this repository beside `crush-fuzz`, then from this one:

```sh
(cd ../crush-fuzz && vp install)
vp install
vp run bench
vp run chart
```

`vp run bench` writes `results.json`, and `vp run chart` draws `results.svg` from it.
`BENCH_RUNS` sets the seeds per bug, 5 by default, and `BENCH_LIMIT_SECONDS` the limit per run, 10 by default.
`BENCH_STRATEGY` runs one strategy and `BENCH_BUGS` a comma-separated list of bug indexes, each replacing only its own rows in `results.json`, so strategies can run one at a time.
`BENCH_WORKLOAD=discount` runs the second workload instead of the register machine, as `BENCH_WORKLOAD=discount vp run bench`.
The chart in this README is 3 seeds at 5 seconds, so each strategy's run fits one sitting.

## Takeaways

- The paper's hand-written generator finds nearly every register machine bug, and no general search comes close, since it builds indistinguishable pairs by construction.
- FuzzChick, with or without the seeds, finds about twice the register machine bugs crush-fuzz does, so coverage-guided mutation of whole states still leads crush-fuzz's field edits there.
- crush-fuzz finds about as many register machine bugs as Jazzer.js from the seeds.
- Pure random and Jazzer.js from an empty corpus find no bug on either workload.
- On the discount workload every seeded strategy finds the bug in every run, crush-fuzz within milliseconds, while Jazzer.js from the seeds takes far longer and FuzzChick without them misses a run.

## Workload

`workload/` is the code every strategy searches, a crush project of its own.
`workload/src/` ports QuickChick's TestingNoninterference `register/`: the machine, its rule table, indistinguishability and the single-step noninterference property `ssni`.
Each bug is one rule of the table weakened in one way, as `bugsOf(defaultTable)` derives them, 38 in all.
The seeds every seeded strategy starts from are the inputs of the workload's tests, `workload/src/holds.cases.ts`.
Each case was written by hand, its expected verdict worked out from the machine's rules, and is kept only while crush's record shows it catches a change no other test catches.
Each was written while answering crush's questions on the workload, but which question prompted which case was not recorded, so no case claims one.
A bug one of those inputs already fails is found by the tests rather than a search, so every seeded strategy counts it at time zero and the chart lists it apart.

The second workload, `workload/src/discount.ts`, is the target of temper-proofs' explore spike: `discountOf` gives an order its discount behind four nested decisions on its tier, total and item count, and the property `discountHolds` holds while no discount passes 20.
Its one planted bug, `discount#0`, gives a gold order of exactly 100 with more than three items 21, so a search must hit an exact total and a compared string at once.
Its seeds are the orders the property's tests pass, `workload/src/discount.cases.ts`, and none of them fails the bug.
Each strategy searches it the way it searches the register machine: plain values for pure random, the spike's boundary values for hand-written, field-by-field mutation kept by decision coverage for FuzzChick, and bytes decoded by `src/strategies/discount.codec.ts` for Jazzer.js.
Its rows sit in `results.json` beside the register machine's, and the chart draws only the register machine.

## Strategies

- **pure random:** two states generated apart under one observer; it found no bug in any run, so the bench no longer runs it and records each of its rows as a miss at the limit.
- **hand-written:** the paper's hand-tuned generator, which builds an indistinguishable pair by construction.
- **FuzzChick:** coverage-guided mutation of kept inputs, as Lampropoulos et al.'s FuzzChick does.
- **Jazzer.js** and **Jazzer.js+seeds:** libFuzzer bytes decoded into a variation by `src/strategies/codec.ts`, from an empty corpus or from the seeds.
- **FuzzChick+seeds:** FuzzChick starting from the seeds.
- **crush-fuzz:** the plugin as a user installs it, in a fresh project whose test declares one property per bug, each called with every case seed; crush records the project once, then crush-fuzz runs once per random seed over every property, each searched for the limit through crush-fuzz's own `targetTime` setting, so Vitest starts once per random seed rather than once per bug.

## Measures

- **Found:** the runs that found their bug, which the chart ranks by.
- **Capped mean:** the mean time over all runs, a miss counting as the limit, shown beside the count and never in its place.
- **Search and whole-run time:** the chart shows the capped mean of search time, the mean search time over the runs that found their bug, and the mean whole-run time over every run. Search time runs from the start of each tool's own budget; whole-run time runs from spawn to exit, as Jazzer's process start or crush-fuzz's Vitest start, and is kept for a miss too.

A strategy that fails the correct rules within 2 seconds stops the bench before any timing.
Every strategy gets the same search limit per bug and seed, and each runs the way that serves it best: crush-fuzz in one shot, Jazzer.js with its process start outside its limit; one-time setup, as Jazzer's build or crush-fuzz's install and record, runs before and outside it.
Every counterexample is checked before it counts: one from a run that ended past the limit counts as a miss, and one that passes under its bug or fails the correct rules stops the bench.
A crush-fuzz find whose input crush could not keep a copy of cannot be checked, so it counts as a miss and the bench prints a line naming it.
`results.json` records hashes of the bench's `src/` and `workload/` and of crush-fuzz's `src/`, the installed crush, Vite+, Jazzer.js and fast-check versions, Node and the CPU, and a later run only merges into rows where all of them match, except that a change to crush-fuzz alone keeps every other strategy's rows and replaces only crush-fuzz's.
The crush-fuzz workload installs crush at the exact version crush-fuzz's own install resolved, and Vite+ at the bench's.

## Project structure

- `workload/`: The ported machine, rules and property, and the cases its tests run, a crush project whose questions the tests answer.
- `src/register/`: The hand-written generator, ported from the same source and left out of the format check so it stays line for line with it.
- `src/strategies/`: One file per strategy, and the byte codec Jazzer.js reads.
- `src/bench.ts` and `scripts/chart.ts`: The run and the chart.

## License

[MIT](LICENSE), copyright 2026 Dustin Dowell. The register machine is ported from [QuickChick/TestingNoninterference](https://github.com/QuickChick/TestingNoninterference), copyright 2012-2014 Catalin Hritcu, Leonidas Lampropoulos, Antal Spector-Zabusky, Arthur Azevedo de Amorim, Maxime Dénès, John Hughes, Benjamin C. Pierce and Dimitrios Vytiniotis (MIT).
