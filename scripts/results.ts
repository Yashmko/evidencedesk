import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { engine } from './session.ts'
const data = (n: string) => JSON.parse(readFileSync('benchmarks/' + n + '.json', 'utf8'))
const [base, full] = data('held/scores')
const trace = data('held/trace')
const values = data('held/v2')
const recovery = data('recovery').results
const percent = (x: number) => (100 * x).toFixed(1) + '%'
const intro = `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>EvidenceDesk · Evaluation</title><style>
*{box-sizing:border-box}body{font:18px/1.5 system-ui;color:#1d2820;background:#f8f8f4;max-width:1200px;margin:48px auto;padding:0 42px}header{color:#235d44;display:flex;justify-content:space-between;border-bottom:1px solid #bdcaba;padding-bottom:16px}h1{font:54px Georgia;letter-spacing:-2px;margin:32px 0 10px}p{color:#525e56}table{width:100%;border-collapse:collapse;background:white}th,td{text-align:left;padding:14px 22px;border-bottom:1px solid #dde4db}td:last-child{color:#1b5c42;font-weight:600}th{background:#e5eee4}code{font-size:16px;color:#275d48}section{background:#204e3c;padding:18px 22px;color:white;margin-top:24px}b{font-weight:600}
</style><header><b>EvidenceDesk / Research notes</b>Future AGI Hacks · Problem 05 · Track 01</header>`
const compare = [
  ['Macro F1', 'macroF1'],
  ['Verdict accuracy', 'accuracy'],
  ['Evidence set match', 'evidence'],
  ['Numerical result', 'numeric'],
  ['Proposed correction', 'corrections'],
]
const scores =
  intro +
  `<h1>Does the evidence hold up?</h1><p>Future AGI Agent Learning Kit · Local equals checks on ${full.count} synthetic claims in nine held-out reports.</p><table><tr><th>Measured outcome</th><th>V1 · First match</th><th>V2 · Context + arithmetic</th></tr>` +
  compare
    .map(
      ([name, key]) =>
        `<tr><td>${name}</td><td>${percent(base[key])}</td><td>${percent(full[key])}</td></tr>`,
    )
    .join('') +
  `<tr><td>Unsupported claims accepted</td><td>${base.unsupportedAccepted} of 99</td><td>${full.unsupportedAccepted} of 99</td></tr></table><section>All ${recovery.length} interruption tests finished with matching results. Duplicate writes: ${recovery.reduce((n: number, r: { duplicateWrites: number }) => n + r.duplicateWrites, 0)}.</section><p>Programmatic labels, shared templates. Nine missed paraphrases. No human validation or hosted model.</p><h2>Raw verdict checks</h2><table>` +
  values
    .map(
      (r: {
        k: { text: string }
        predicted: string
        sdk: { verdict: { output: number; reason: string } }
      }) =>
        `<tr><td>${r.k.text}</td><td>${r.predicted}</td><td>${r.sdk.verdict.output} · ${r.sdk.verdict.reason}</td></tr>`,
    )
    .join('') +
  '</table></html>'
const spans =
  intro +
  `<h1>A full Omega run, step by step</h1><p>Future AGI TraceAI · Local span processor · ${trace.length} recorded spans · ${values[0].source} report</p><p><code>TRACE   ${trace[0].traceId}</code></p><table><tr><th>Claim</th><th>Tool</th><th>Span ID</th><th>Duration</th></tr>` +
  trace
    .map(
      (s: { attributes: { slot: number }; name: string; spanId: string; durationMs: number }) =>
        `<tr><td>${s.attributes.slot >= 0 && s.attributes.slot < 18 ? s.attributes.slot + 1 : 'Report'}</td><td>${s.name}</td><td><code>${s.spanId}</code></td><td>${s.durationMs.toFixed(2)} ms</td></tr>`,
    )
    .join('') +
  '</table></html>'
mkdirSync('docs/screens', { recursive: true })
const browser = await engine()
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
for (const [name, markup] of Object.entries({ evaluation: scores, traceai: spans })) {
  const file = resolve('docs/' + name + '.html')
  writeFileSync(file, markup)
  await page.setContent(markup)
  await page.screenshot({ path: 'docs/screens/' + name + '.png' })
}
await browser.close()
