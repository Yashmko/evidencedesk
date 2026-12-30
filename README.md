# EvidenceDesk

*Every number should have a witness.*

Check numerical claims in a draft against the sources you supply. EvidenceDesk locates the relevant passage, checks its context, recalculates the figure and proposes edits for you to approve. Your files stay local by default.

![A 25% latency claim checked against measurements of 250 and 200 milliseconds](docs/screens/audit.png)

### Try it in a minute

Install Node.js 24.12 or later in the 24 series with npm. Run these commands in the repository root.

```sh
npm ci
npm run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). Choose **Try a sample → Performance report**, inspect the highlighted row and approve the edit. **Final audit** exports PDF, HTML, JSON, CSV and a corrected text draft. Or select **Paste text**, supply your own measurements and click **Verify report**. No API key, paid service or global Omega install is needed.

| What to inspect | Evidence |
|---|---|
| End-to-end walk-through | [Captioned demo, 2 min 26 s](docs/submission/EvidenceDesk.mp4) · [Mobile review](docs/screens/trace-mobile.png) |
| Live interruption | `npm run test:recovery` kills and replaces real workers. [3/3 resumed](benchmarks/release-recovery.json) with matching final results and zero duplicate findings |
| Omega 1.17.0 | [Worker](src/worker.ts) executes specialized tools in checkpointed graphs. A SQLite ledger and a separate durable workflow ID bridge process restarts |
| Future AGI | [TraceAI spans](docs/screens/traceai.png) and [Agent Learning Kit checks](docs/screens/evaluation.png) run locally. [Raw SDK results](benchmarks/held/v2.json) |
| Held-out evaluation | 153/162 synthetic verdicts correct, macro F1 0.962 vs 0.285 for first-match V1. Nine paraphrases missed. [Methods, confusion matrices and caveats](BENCHMARKS.md) |

### Try an unfamiliar report

Paste `Warehouse mass decreased by 12%.` Create a file called `scale.csv` with these contents and attach it under **Add evidence**.

```csv
metric,before,after,unit
Warehouse mass,640,480,kg
```

Inspect the suggested number. Change either measurement, try a zero baseline, or add another version with a different final weight. The finding should change. See the [input guide](VERIFICATION.md) for supported grammar and abstentions.

### Interrupt it yourself

After `npm run build`, keep `npm run server` open in one terminal. Run `DESK_PACE=400 npm run worker` in a second terminal. Start **Fifty states**. After several results, stop the second terminal with Ctrl+C, reload the browser and start the worker again. The optional delay makes a short run easier to interrupt. Expand **Execution timeline** to see a restart. For a reproducible SIGKILL inside a claim run `npm run test:recovery` instead. No browser or test credentials required.

### Reproduce the checks

| Command | Purpose |
|---|---|
| `npm run build`, then `npm start` | Bundle the web app and launch the local server and worker |
| `npm test` | Extraction, arithmetic, files, quotes, replay and provider boundaries |
| `npm run lint` and `npm run typecheck` | Biome and TypeScript |
| `npm run test:e2e` | Production Chromium test after build. Uses system Chromium or `npx playwright install chromium` |
| `npm run evaluate` | Rerun V1 and V2 on the same held-out sources |
| `npm run results` | Render current trace and evaluation screenshots |
| `npm run check -- audit.json path/to/files` | Replay exported numbers and check original source hashes |
| `npm run record` | Record a fresh live demonstration with FFmpeg. See [instructions](docs/submission/README.md) |

The default is a bounded, deterministic Omega workflow. Optional local model ranking was exercised separately with SmolLM2. The benchmark and video use deterministic mode. The system cannot verify every sentence in arbitrary prose. Examine unmapped text, rejected evidence and context before publication.

[Install](docs/INSTALL.md) · [Release checks](docs/QA.md) · [Example PDF](docs/example/audit.pdf) · [Regional comparison](docs/screens/comparison.png) · [Architecture](ARCHITECTURE.md) · [Limits](LIMITATIONS.md) · [Privacy](SECURITY.md) · [Samples and attribution](fixtures/README.md) · [Rules](docs/RULES.md) · [Judge guide](docs/submission/README.md)

Created during the build period with Codex assistance. No pre-existing EvidenceDesk application code was supplied. Open-source dependencies, typefaces and the Census table predate the project. The owner supplied the [MIT license](LICENSE). The entry has not been submitted.
