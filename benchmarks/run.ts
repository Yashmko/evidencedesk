import { readdirSync, readFileSync, writeFileSync, mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spawn } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'
import { ingest } from '../src/ingest.ts'
import { extract, passages } from '../src/extract.ts'
import { verify, retrieve } from '../src/verify.ts'
import { metric } from '../src/eval.ts'
import { statuses, type Verdict, type Project, type Finding } from '../src/types.ts'
process.env.DESK_DIR = mkdtempSync(tmpdir() + '/eval-')
const { enqueue, audit, one } = await import('../src/db.ts')
const split = process.argv.includes('--dev') ? 'dev' : 'held'
const dir = 'benchmarks/inputs/' + split
const out = 'benchmarks/' + split
mkdirSync(out, { recursive: true })
const cases = readdirSync(dir).sort()
type Key = { text: string; verdict: Verdict; kind: string; refs: string[]; num?: string; fix?: string }
const project = async (s: string): Promise<Project> => {
  const read = (name: string) =>
    ingest({ name, data: readFileSync(dir + '/' + s + '/' + name, 'base64') })
  return {
    report: await read('report.md'),
    sources: [await read('log.txt'), await read('changes.csv')],
    model: false,
  }
}
const div = (a: number, b: number) => (b ? a / b : 0)
const scores: unknown[] = []
for (const v of [1, 2]) {
  const records: { s: string; findings: Finding[] }[] = []
  const start = performance.now()
  let peak = 0
  const worker =
    v === 2
      ? spawn(process.execPath, ['src/worker.ts'], {
          stdio: 'inherit',
          env: { ...process.env, DESK_PACE: '0' },
        })
      : null
  const sample = setInterval(() => {
    try {
      peak = Math.max(
        peak,
        Number(
          readFileSync('/proc/' + (worker?.pid ?? process.pid) + '/status', 'utf8').match(
            /VmHWM:\s+(\d+)/,
          )?.[1],
        ) || 0,
      )
    } catch {}
  }, 30)
  try {
    for (const s of cases) {
      const data = await project(s)
      if (v === 1) {
        const ps = passages(data.sources)
        records.push({
          s,
          findings: extract(data.report).map((c, i) => verify(String(i), c, retrieve(c, ps, v), v)),
        })
      } else {
        const id = enqueue(data)
        while (true) {
          const status = one('SELECT status FROM jobs WHERE id=?', id)?.status
          if (status === 'complete' || status === 'failed') break
          if (performance.now() - start > 120000 || worker?.exitCode != null)
            throw Error('Worker timeout')
          await wait(25)
        }
        const a = audit(id)!
        records.push({ s, findings: a.findings })
        if (s === cases[0]) writeFileSync(out + '/trace.json', JSON.stringify(a.trace, null, 2))
      }
    }
  } finally {
    clearInterval(sample)
    worker?.kill()
  }
  const elapsedMs = performance.now() - start
  // Labels are opened only after predictions are complete.
  const rows = records.flatMap(({ s, findings }) => {
    const answers: Key[] = JSON.parse(
      readFileSync('benchmarks/labels/' + split + '/' + s + '.json', 'utf8'),
    )
    return answers.map((k) => {
      const f = findings.find((x) => x.claim.text === k.text)
      const predicted = f?.verdict ?? 'MISSED'
      const quotes = f?.candidates.filter((p) => !p.reason).map((p) => p.text) ?? []
      const ground = k.refs.length > 0 && k.verdict !== statuses[2]
      return {
        source: s,
        k,
        predicted,
        quotes,
        actual: f?.calculation?.rounded,
        correction: f?.correction,
        sdk: {
          verdict: metric(predicted, k.verdict),
          extraction: metric(f?.claim.text ?? 'MISSED', k.text),
          citation: ground
            ? metric(JSON.stringify([...new Set(quotes)].sort()), JSON.stringify([...k.refs].sort()))
            : undefined,
          number: k.num ? metric(f?.calculation?.rounded ?? 'MISSING', k.num) : undefined,
          edit: k.fix ? metric(f?.correction ?? 'MISSING', k.fix) : undefined,
        },
      }
    })
  })
  const confusion = statuses.map((v) =>
    [...statuses, 'MISSED'].map(
      (p) => rows.filter((r) => r.k.verdict === v && r.predicted === p).length,
    ),
  )
  const classes = statuses.map((verdict, i) => {
    const tp = confusion[i][i],
      actual = confusion[i].reduce((x, y) => x + y),
      fp = confusion.reduce((n, row) => n + row[i], 0) - tp
    const precision = div(tp, tp + fp),
      recall = div(tp, actual)
    return {
      verdict,
      actual,
      precision,
      recall,
      f1: div(2 * tp, 2 * tp + fp + actual - tp),
      fpr: div(fp, rows.length - actual),
    }
  })
  function rate(field: keyof (typeof rows)[number]['sdk']) {
    const filtered = rows.filter((r) => r.sdk[field])
    return div(filtered.filter((r) => r.sdk[field]?.output === 1).length, filtered.length)
  }
  const mean = (key: 'precision' | 'recall' | 'f1') =>
    classes.reduce((n, row) => n + row[key], 0) / classes.length
  const summary = {
    v,
    split,
    count: rows.length,
    macroPrecision: mean('precision'),
    macroRecall: mean('recall'),
    macroF1: mean('f1'),
    classes,
    confusion,
    accuracy: rate('verdict'),
    evidence: rate('citation'),
    numeric: rate('number'),
    corrections: rate('edit'),
    extraction: rate('extraction'),
    unsupportedAccepted: rows.filter((r) => r.k.verdict !== statuses[0] && r.predicted === statuses[0])
      .length,
    abstention: div(
      rows.filter(
        (r) => statuses.indexOf(r.k.verdict) >= 2 && statuses.indexOf(r.predicted as Verdict) >= 2,
      ).length,
      rows.filter((r) => statuses.indexOf(r.k.verdict) >= 2).length,
    ),
    complete:
      records.filter((r) => r.findings.length === rows.filter((row) => row.source === r.s).length)
        .length / cases.length,
    elapsedMs,
    peakKiB: peak || process.resourceUsage().maxRSS,
  }
  scores.push(summary)
  console.log(summary)
  writeFileSync(out + '/v' + v + '.json', JSON.stringify(rows, null, 2))
}
writeFileSync(out + '/scores.json', JSON.stringify(scores, null, 2))
