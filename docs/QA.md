# Release verification

## Release check · 30 December 2026

A separate clone at [8bd55c7](https://github.com/Yashmko/evidencedesk/commit/8bd55c7f751b0372d0b4fe59fbd4d5176fad8573) passed installation, dependency audit, type checking, lint, 35 tests, production build, Chromium, process recovery, benchmark and JSON replay on Linux. See the [console output](release-checks.txt). npm reported zero known vulnerabilities. Prettier ran before the commit.

The [two-row comparison](screens/comparison.png) uses South as the denominator even when the CSV lists North first. Playwright approved two edits including a negative currency, then replayed the export. The checker rejected both a changed source row and altered operands that would have produced the same result. Other new cases include mismatched periods, opposite roles, reversed ratios and duplicate baselines.

The [release scores](../benchmarks/release-scores.json) reproduce the earlier verdicts. Both raw sets of scored rows matched the original JSON byte for byte. V2 took 10.47 seconds and the worker peaked at 453.5 MiB. The [three interrupted runs](../benchmarks/release-recovery.json) retained their committed prefixes, completed all 24 claims and matched an uninterrupted run. A separate [model integration run](../benchmarks/release-model.json) used local llama.cpp and SmolLM2 with synthetic evidence.

## Export review

Following the clean-clone run, the presentation layer gained source column headings in PDF, HTML and CSV, print pagination, and a shared number formatter. Two additional tests raise the unit and component count to 37. We rasterized the [sample PDF](example/audit.pdf), extracted all 50 finding headings from a 26-page print stress case, and reviewed the [standalone report](example/audit.html) with scripts disabled at 320 pixels.

## Earlier checks · 29 December 2026

Node 24.22.3 · Linux x86-64 · local Chromium via Playwright.

A new Git clone at 3ee557a ran npm ci with the lockfile, npm audit, type checking, lint, 30 unit and component checks, production build, browser automation, process recovery and held-out evaluation. See [console output](clean-clone.txt), [dependency check](npm-audit.json), [repeat scores](../benchmarks/clean-scores.json) and [repeat interruption timings](../benchmarks/clean-recovery.json).

Browser sweeps checked 320, 375, 390, 768, 1024, 1366, 1440 and 1920 CSS pixels. The suite exercises uploads, pasted text without evidence, review, rejection, undo, approval, source inspector, cancellation, resume, server restart, history search and deletion. The API downloads were opened, checked for expected content and independently replayed. PDF output was rasterized and inspected. Screenshots are in [screens](screens/). The initial laptop view clipped the lower sample action. Pass one reduced vertical spacing. Pass two addressed the rotated mobile sample overflow, headline wraps, evidence dialog portal and action visibility. A later review removed unrelated candidate rows from the primary inspector.

Additional checks on synthetic and public inputs covered a no-number report with an explicit failed state, a DOCX report with a two-row CSV, browser closure during a 50-claim audit, a direct Census HTTPS fetch and the optional model path. The browser-closed run finished 50/50. The fetched PDF had SHA-256 7775e3533e03f914af2ddffc63615194a2cdaf71d01336959743c47a9e8150bc. The PDF text included the right number but insufficient scope on that line. The verifier abstained. The [model smoke result](../benchmarks/local-model.json) includes the local ranking event and deterministic result.

The demo was recorded during development before DOCX and optional public-link controls were added. It uses the actual local deterministic build. Captions report process IDs and saved counts observed during recording. The recording script reads the genuine trace and score files for the final two views. H.264 frames were sampled during review. The clip is silent by design.
