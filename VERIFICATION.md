# A reproducible audit

Use one English assertion per sentence. Keep entity, metric, region and population names close to the wording in the evidence. A bracketed citation such as [2] restricts lookup to the second attached source. For a text source, keep the scope, value and period together. For a CSV, prefer explicit columns. Quoted thousands separators are supported.

| Report | Evidence CSV header | Row |
|---|---|---|
| In 2024, Cedar had 62 requests. | site,metric,year,value | Cedar,requests,2024,62 |
| Wait decreased by 8%. | metric,before,after,unit | Wait,120,108,s |
| Uptake rose by 5 percentage points. | metric,before,after,unit | Uptake,40,45,% |
| Rework ratio was 3:2. | metric,numerator,denominator | Rework,9,6 |
| Pulse was between 55 and 75. | metric,min,max | Pulse,55,75 |
| Delivery was 2.5 km. | metric,value,unit | Delivery,2500,m |

For a two-row series, use adjacent Before and After rows with a common metric and stage labels, e.g. `phase,latency_ms`. Explicitly state all units, including currency. A report may have multiple evidence files. Add older versions to test conflict handling. The source inspector highlights an exact substring of normalized text. PDF pages are one-based. CSV rows count logical records with the header at 1. Text offsets are zero-based UTF-16 indices in each NFC-normalized page with LF endings. A Word body occupies one logical segment.

For changes across years, pair rows in a single file. For example, “North revenue increased by 20% from 2023 to 2024.” uses the two North records below. For “In 2024, revenue was 30% higher in North than in South.” the denominator comes from South in 2024. Both statements yield a 25% change. Each trace identifies the baseline and comparison rows separately. All other dimensions must agree.

```csv
region,metric,year,value
North,revenue,2024,125
South,revenue,2024,100
North,revenue,2023,100
```

The verifier parses compatible time, mass, length and power scales. It compares the result rounded half up to the stated number of decimals. For a decline, it subtracts after from before, divides by the positive baseline and multiplies by 100. A point change subtracts percentages directly. A 40% to 45% increase is 5 points and a 12.5% relative change. Decimal.js uses 40 significant digits. Check raw operands in JSON when a rounded display hides precision.

* **SUPPORTED** means a scoped measurement agrees at the reported precision.
* **CONTRADICTED** means comparable evidence yields a different result. A single unambiguous target can receive a proposed edit.
* **INSUFFICIENT EVIDENCE** means a suitable source was missing or scope failed to align.
* **CONFLICTING EVIDENCE** means comparable candidates yielded different results.
* **NEEDS HUMAN REVIEW** covers ambiguous calculations, incompatible units, too many matches and undefined ratios.

## Replay

Download **Complete JSON with sources**. Pass the path and, optionally, a directory of original files.

```sh
npm run check -- audit.json fixtures
```

The checker uses its own calculation code, verifies counts and unique IDs, re-slices quoted statements and passages, checks results, rounding and supported/contradicted decisions, rebuilds proposed replacements and independently assembles the approved draft. It compares SHA-256 when matching filenames exist. The files count reports how many external originals were actually checked. A standalone JSON cannot prove source authenticity, guarantee complete extraction, detect coordinated changes to all fields or settle ambiguous scope. Retain originals and review the evidence yourself. Test with the [included export](docs/example/audit.json).
