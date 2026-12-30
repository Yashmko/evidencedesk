# Future AGI Hacks · submission kit

**EvidenceDesk** · Problem 05, Research and knowledge work · Track 01, Best agent for a real job

[Watch the live demo](EvidenceDesk.mp4) · [Pitch and Q&A](PITCH.md) · [Setup](../INSTALL.md) · [Architecture](../../ARCHITECTURE.md) · [Rules review](../RULES.md)

## Short description

EvidenceDesk checks the numbers in a draft against its sources, shows the exact evidence and arithmetic, and produces a corrected copy with only the edits a reviewer accepts. A stopped investigation resumes from saved work.

## Full description

A report can cite a credible publication and still misstate a number. A simple example is a latency reduction from 250 ms to 200 ms. Calling it a 25% reduction silently uses the wrong denominator. An analyst needs to see the source, the reason for the discrepancy and the proposed wording before signing off.

EvidenceDesk takes a report plus supporting files and completes a local audit. The researcher selects a highlighted assertion to see the source location, exact quoted text, units, calculation, verdict and proposed correction. Missing data and incompatible sources stay explicit. Human decisions drive a separate approved draft. The original file is never rewritten.

For Problem 05 the central constraint is traceability. For Track 01 the operating constraint is interruption. The worker uses real Omega tool graphs for extraction, evidence matching, comparison, citation checks and finalization. SQLite persists the cursor, workflow checkpoints and committed receipts. Killing the process and starting another reuses committed results. The live demonstration stops after 18 of 50 Census findings, reloads the browser and completes all 50. A separate randomized test kills workers at three internal graph checkpoints.

The stack is React, TypeScript, Vite, Fastify, SQLite, Omega, decimal.js, Agent Learning Kit and TraceAI. A local llama.cpp ranker is optional. A measured V1/V2 comparison on 162 programmatically labeled synthetic claims improved macro F1 from 0.285 to 0.962. V2 accepted none of the 99 claims outside the supported class. It missed nine paraphrases. Shared templates constrain what the benchmark demonstrates.

## How the agent avoids hallucinating

The agent retrieves text from an explicit source collection, checks the scope and period, and performs the calculation in deterministic code. Every published quotation must match text at the recorded source coordinates. Ambiguous, missing and conflicting evidence receive distinct verdicts. An optional model can reorder candidates within an eligibility group, without authority over the arithmetic or the final verdict. Only a human can approve a proposed edit. The exported JSON makes the evidence, arithmetic and decisions available for independent inspection.

## Judge protocol

1. Run `npm ci` and `npm run dev`. Open http://127.0.0.1:3000. The deterministic path needs no model credentials.
2. Paste a new statement and attach a CSV using the examples in [Verification](../../VERIFICATION.md). Change a denominator, scope, unit or date. Inspect the resulting trace. Withhold the source to check abstention.
3. Try the wrong-year sample and inspect the highlighted Census row. The report describes 2021 and the data describes 2020.
4. Stop the combined service. Run `npm run server` and `DESK_PACE=400 npm run worker` separately. Start the 50-state report or supply a new multi-claim report. Interrupt only the worker and reload. Restart with `npm run worker`. Check the saved audit ID, progress and timeline. Run `npm run test:recovery` for independent process-level assertions.
5. Approve one correction, reject another and download the draft. Export JSON and run `npm run check -- path/to/export.json path/to/sources`. For a packaged example run `npm run check -- docs/example/audit.json fixtures`.
6. Read [the benchmark methodology](../../BENCHMARKS.md) and run `npm run evaluate`. The local [TraceAI screenshot](../screens/traceai.png) and [ALK screenshot](../screens/evaluation.png) come from saved SDK outputs. Open [all spans](../traceai.html) and [row scores](../evaluation.html) for details. They are custom local views, with no hosted credentials.

## Recording and shot list

The included 145.6-second silent, captioned H.264 recording uses a disposable local store. The runner asserts the pre-crash records, final unique count and downloaded correction. To record again, build first, install FFmpeg with libass and DejaVu Sans, then run `npx playwright install chromium ffmpeg` and `npm run record`. The generated MP4 is in artifacts. Timing depends on the computer. Check the duration before release. The recorder uses a 375 ms observation delay between claim slots. Source data and checks remain unchanged.

| Time | Screen and action |
|---|---|
| 0–20 s | Show the 25% claim, attach the synthetic report and measurements |
| 20–43 s | Verify, inspect the highlighted CSV row, recompute 20% |
| 43–56 s | Open the 2021 citation and compare the real 2020 Census row |
| 56–104 s | Start the 50-state audit, show progress, kill the worker, reload and resume with a new PID |
| 104–122 s | Reopen the first audit, approve the correction and download a draft |
| 122–146 s | Show the local TraceAI run, control failure, measured held-out results and limitations |

## Release checklist

- [ ] Participant confirms registration by 31 December 2026, 11:59 PM IST and team eligibility.
- [x] Select Problem 05 and Track 01. Overall consideration follows the guide.
- [x] Prepare runnable source, clean-clone setup, demo, trace and evaluation screenshots, architecture, anti-hallucination paragraph and judge protocol.
- [ ] Confirm prior-work disclosure with all team members. This workspace began empty. Codex assisted the implementation during the build period. Dependencies, fonts and Census data are pre-existing.
- [x] Push the reviewed history to the [owner-created private repository](https://github.com/Yashmko/evidencedesk) and check the remote branch and visibility.
- [ ] Obtain separate owner permission for public release. Verify a public clone and video access without sign-in.
- [ ] Participant submits through Spaces by 7 January 2027 at 11:59 PM IST. This kit does not submit anything.
- [ ] Prepare for 9–10 January mentoring and elimination, then the 16 January final if shortlisted.
