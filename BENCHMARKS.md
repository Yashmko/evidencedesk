# What the verifier got right

Nine held-out synthetic reports contain 162 claims. V2 made 153 correct verdicts. In each report it failed to connect “repairs cost” with “repair expenses” and returned insufficient evidence. The same failure repeated nine times. It accepted zero of 99 claims outside the supported class. Real-world error rates remain unknown.

| Metric | V1 | V2 |
|---|---:|---:|
| Macro precision | 36.11% | 96.00% |
| Macro recall | 39.29% | 97.14% |
| Macro F1 | 28.50% | 96.24% |
| Correct verdicts | 72/162 | 153/162 |
| Supported false positive rate | 36.36% | 0% |
| Unsupported accepted | 36/99 | 0/99 |
| Exact extraction recall | 162/162 | 162/162 |
| Expected evidence set match | 117/126 | 117/126 |
| Correct numerical result | 54/99 | 90/99 |
| Proposed sentence matches reference | 9/36 | 36/36 |
| Abstained when necessary | 27/63 | 63/63 |
| Documents with expected finding count | 9/9 | 9/9 |
| Wall time on this machine | 45 ms | 7.69 s |
| Process peak RSS | 86 MiB | 456 MiB |

V1 is an in-process first-match comparator with the same extraction, decimal rounding and simple pair/range checks. It picks the best lexical overlap without requiring full scope or period agreement. V2 runs the actual worker including cold Omega startup, SQLite, local checks and trace capture. V2 requires aligned terms, years and units, checks alternatives, computes derived results and abstains. Timing scopes differ. Memory is Linux process high-water RSS sampled during the run (fallback to Node maxRSS). It excludes browser and other processes. This is not a 2 GB device test.

## Per-class scores

| Class | n | V1 precision / recall / F1 | V2 precision / recall / F1 |
|---|---:|---:|---:|
| Supported | 63 | .556 / .714 / .625 | 1 / .857 / .923 |
| Contradicted | 36 | 1 / .250 / .400 | 1 / 1 / 1 |
| Insufficient | 36 | 0 / 0 / 0 | .800 / 1 / .889 |
| Conflicting | 9 | 0 / 0 / 0 | 1 / 1 / 1 |
| Human review | 18 | .250 / 1 / .400 | 1 / 1 / 1 |

Confusion matrices use the table order, actual rows and predicted columns. Neither version missed extraction on this corpus. Undefined rates are reported as zero.

```text
       V1                     V2
45  0  0  0 18           54  0  9  0  0
 0  9  0  0 27            0 36  0  0  0
27  0  0  0  9            0  0 36  0  0
 9  0  0  0  0            0  0  0  9  0
 0  0  0  0 18            0  0  0  0 18
```

## Reproduce

Run `npm run evaluate -- --dev` (48 claims), then `npm run evaluate` (162), then `npm run results` with Chromium installed. Outputs replace the local score files. The [input reports](benchmarks/inputs), [separate labels](benchmarks/labels) and [generator](benchmarks/generate.ts) were frozen in 6ecb77b. No source documents cross splits. These are programmatically labeled examples written with AI assistance. No human annotation, blind external authorship, model judges or inference calls. The generator shares 16 templates and adds two held-only templates. The author knew the templates. Generalization to new genres, partial evidence or ambiguous prose is unmeasured.

The runner opens labels after producing the predictions for each version. Only text and CSV files enter the worker. Local Future AGI Agent Learning Kit 0.4.1 scores strings with `LocalEvaluator.evaluate('equals', ..., {expected,trim:false})`. The runner aggregates SDK outputs, builds matrices and computes one-vs-rest rates. Citation match requires the exact sorted set of unrejected quotations on cases with relevant sources, including conflicts and review cases. It excludes insufficient evidence. It does not independently grade semantic entailment. The separate runtime location guard checks every displayed quotation against the normalized page. Numeric and correction exact matches count missing output as a failure. Abstention includes insufficient, conflicting and review. Document completion compares counts, not correctness.

[Raw V1](benchmarks/held/v1.json) · [Raw V2](benchmarks/held/v2.json) · [Scores and class FPR](benchmarks/held/scores.json) · [TraceAI spans](benchmarks/held/trace.json) · [Development results](benchmarks/dev) · [Model smoke test](benchmarks/local-model.json)

## Recovery

`npm run test:recovery` generates a new 24-claim report. It compares an uninterrupted run with three SIGKILL runs. A 50 ms observation window after each intermediate checkpoint allows the harness to interrupt inside an actual graph. Times include fresh worker startup. [Raw measurements](benchmarks/recovery.json)

| Saved | Next tool | First new commit | Finish from restart | Duplicates / repeated comparisons |
|---:|---|---:|---:|---:|
| 3 | compare_values | 4.070 s | 6.975 s | 0 / 0 |
| 12 | check_citations | 4.963 s | 6.591 s | 0 / 0 |
| 21 | compare_values | 5.646 s | 5.969 s | 0 / 0 |

All three completed with every committed finding retained and semantically identical output to the control. The first control during development extracted only 22 of 24. Two counts looked like years. The new parser checks preceding context and the test suite preserves both examples. A different crash inside uncommitted work may repeat that work.

## Rerun from a clean checkout

On 30 December, the code at 8bd55c7 produced byte-identical V1 and V2 row outputs with the frozen inputs and answer keys. This repeats the same evaluation after additional regression fixes. It provides no new blind test data. [Scores and resource measurements](benchmarks/release-scores.json) · [Recovery data](benchmarks/release-recovery.json) · [QA record](docs/QA.md)
