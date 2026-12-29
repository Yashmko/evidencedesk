import { readFileSync, existsSync } from 'node:fs'
import { join, basename } from 'node:path'
import assert from 'node:assert/strict'
import { Decimal } from 'decimal.js'
import type { Audit } from '../src/types.ts'
import { hash } from '../src/ingest.ts'
Decimal.set({ precision: 40 })
export function check(a: Audit & { draft: string }, dir?: string) {
  assert.equal(a.status, 'complete')
  assert.ok(a.summary && Object.values(a.summary).reduce((a, b) => a + b, 0) === a.total)
  assert.equal(a.done, a.total)
  assert.equal(a.total, a.findings.length)
  assert.equal(a.total, a.claims.length)
  assert.equal(new Set(a.findings.map((f) => f.id)).size, a.total)
  const pages = [...a.report.pages]
  let calculations = 0,
    files = 0
  for (const d of [a.report, ...a.sources]) {
    if (dir && existsSync(join(dir, basename(d.name)))) {
      assert.equal(hash(readFileSync(join(dir, basename(d.name)))), d.sha256)
      files++
    }
  }
  for (const [i, f] of [...a.findings].entries()) {
    const c = f.claim
    assert.deepEqual(c, a.claims[i])
    assert.equal(a.report.pages[c.page - 1].slice(c.start, c.end), c.text)
    for (const p of f.candidates)
      assert.equal(a.sources[p.source].pages[p.page - 1].slice(p.start, p.end), p.text)
    const calc = f.calculation
    if (calc) {
      calculations++
      assert.ok(['ratio', 'range', 'pair', 'difference', 'relative', 'value'].includes(calc.operation))
      assert.ok(f.candidates[0] && !f.candidates[0].reason)
      const first = f.candidates[0].values[0].n
      if (calc.operation === 'relative') assert.equal(calc.operands[2], new Decimal(first).toString())
      if (calc.operation === 'value') assert.equal(calc.operands[0], first)
      const [x, y, z] = calc.operands.map((n) => new Decimal(n))
      const result =
        calc.operation === 'value'
          ? x.mul(y)
          : calc.operation === 'ratio'
            ? x.mul(z ?? 1).div(y)
            : calc.operation === 'relative'
              ? x.minus(y).div(z).mul(100)
              : calc.operation === 'difference'
                ? x.minus(y).mul(z ?? 1)
                : null
      assert.equal(result?.toString() ?? x + ' → ' + y, calc.result)
      const t = c.op === 'ratio' ? c.values[0] : c.values.at(-1)!
      const round = (n: Decimal, k: string) => n.toFixed(k.split('.')[1]?.length ?? 0)
      assert.equal(
        calc.rounded,
        result ? round(result, t.n) : round(x, c.values[0].n) + ' → ' + round(y, c.values[1].n),
      )
      const matches = result
        ? new Decimal(calc.rounded).eq(t.n)
        : calc.rounded.split(' → ').every((n, j) => new Decimal(n).eq(c.values[j].n))
      assert.equal(f.verdict, matches ? 'SUPPORTED' : 'CONTRADICTED')
      if (f.correction) {
        assert.equal(f.verdict, 'CONTRADICTED')
        const fixed = t.raw.replace(/[+−-]?[\d,]+(?:\.\d+)?/, calc.rounded)
        assert.equal(
          f.correction,
          c.text.slice(0, t.index) + fixed + c.text.slice(t.index + t.raw.length),
        )
      }
      assert.ok(f.candidates.length && !f.candidates[0].reason)
    } else assert.ok(!['SUPPORTED', 'CONTRADICTED'].includes(f.verdict))
  }
  for (const { claim: c, correction, decision } of [...a.findings].reverse())
    if (decision === 'approved' && correction)
      pages[c.page - 1] =
        pages[c.page - 1].slice(0, c.start) + correction + pages[c.page - 1].slice(c.end)
  assert.equal(pages.join('\n\n'), a.draft)
  for (const [k, n] of Object.entries(a.summary ?? {}))
    assert.equal(a.findings.filter((f) => f.verdict === k).length, n)
  return { claims: a.total, calculations, files }
}
if (import.meta.main)
  console.log(check(JSON.parse(readFileSync(process.argv[2], 'utf8')), process.argv[3]))
