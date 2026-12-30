import { readFileSync, existsSync } from 'node:fs'
import { join, basename } from 'node:path'
import assert from 'node:assert/strict'
import { Decimal } from 'decimal.js'
import type { Audit } from '../src/types.ts'
import { hash, rows } from '../src/ingest.ts'
Decimal.set({ precision: 40 })
// Independent units and arithmetic. Do not import the verifier or its conversions.
const scales: Record<string, [string, number]> = {
  ms: ['time', 1],
  s: ['time', 1000],
  min: ['time', 60000],
  h: ['time', 3600000],
  day: ['time', 86400000],
  mm: ['length', 1],
  cm: ['length', 10],
  m: ['length', 1000],
  km: ['length', 1000000],
  kg: ['mass', 1000],
  g: ['mass', 1],
  kw: ['power', 1000],
  w: ['power', 1],
}
function convert(from: string, to: string) {
  if (from === to) return new Decimal(1)
  assert.ok(scales[from] && scales[to])
  assert.equal(scales[from][0], scales[to][0])
  return new Decimal(scales[from][1]).div(scales[to][1])
}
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
  const tables = a.sources.map((d) => (/\.csv$/i.test(d.name) ? rows(d.pages[0]) : undefined))
  for (const [i, f] of [...a.findings].entries()) {
    const c = f.claim
    assert.deepEqual(c, a.claims[i])
    assert.equal(a.report.pages[c.page - 1].slice(c.start, c.end), c.text)
    if (f.decision) assert.ok(f.correction && ['approved', 'rejected'].includes(f.decision))
    if (f.correction) assert.ok(f.calculation)
    for (const q of c.values) assert.equal(c.text.slice(q.index, q.index + q.raw.length), q.raw)
    for (const p of f.candidates) {
      const page = a.sources[p.source].pages[p.page - 1]
      assert.ok(p.start >= 0 && p.end <= page.length && p.start < p.end)
      assert.equal(page.slice(p.start, p.end), p.text)
      const csv = tables[p.source]
      if (csv) {
        assert.ok(p.row && p.row > 1 && p.row <= csv.length)
        assert.ok(p.text.startsWith(csv[p.row - 1].raw.replace(/\n$/, '')))
        if (p.endRow) {
          assert.equal(p.endRow, p.row + 1)
          assert.ok(p.text.endsWith(csv[p.endRow - 1].raw.replace(/\n$/, '')))
        } else assert.equal(p.text, csv[p.row - 1].raw.replace(/\n$/, ''))
      }
    }
    const calc = f.calculation
    if (calc) {
      calculations++
      assert.ok(['ratio', 'range', 'pair', 'difference', 'relative', 'value'].includes(calc.operation))
      assert.ok(f.candidates[0] && !f.candidates[0].reason)
      const p = f.candidates[0]
      const first = p.values[0]
      const next = p.role
        ? f.candidates.find((other) => other.groupId === p.groupId && other.role === 'comparison')
            ?.values[0]
        : p.values[1]
      const [x, y, z] = calc.operands.map((n) => new Decimal(n))
      const target = c.values.at(-1)!
      assert.equal(calc.unit, target.unit)
      const start = new Decimal(first.n)
      if (calc.operation === 'value') {
        assert.equal(c.op, 'value')
        assert.equal(calc.operands.length, 2)
        assert.ok(x.eq(start) && y.eq(convert(first.unit, target.unit)))
      } else {
        assert.ok(next)
        const base = first.unit || next.unit
        const end = new Decimal(next.n).mul(convert(next.unit || base, base))
        if (calc.operation === 'relative' || calc.operation === 'difference') {
          const decline = c.op.startsWith('decrease')
          assert.ok(decline || c.op.startsWith('increase'))
          assert.ok(x.eq(decline ? start : end) && y.eq(decline ? end : start))
          if (calc.operation === 'relative') {
            assert.ok(c.op.endsWith(' percent') && start.gt(0) && z.eq(start))
          } else if (c.op.endsWith(' points')) {
            assert.equal(base, '%')
            assert.equal(z, undefined)
          } else assert.ok(c.op.endsWith(' absolute') && z.eq(convert(base, target.unit)))
        } else if (calc.operation === 'ratio') {
          assert.equal(c.op, 'ratio')
          assert.ok(x.eq(start) && y.eq(end))
          if (c.values.length === 2) assert.ok(z.eq(target.n))
          else assert.equal(z, undefined)
        } else {
          assert.equal(c.op, calc.operation)
          const factor = convert(base, c.values[0].unit || target.unit)
          assert.ok(
            x.eq(start.mul(factor)) &&
              y.eq(new Decimal(next.n).mul(convert(next.unit || base, c.values[0].unit || target.unit))),
          )
        }
      }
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
        const currency = t.raw.match(/^[+−-]([$€£₹])/)
        const fixed = currency
          ? calc.rounded.replace(/^(-?)/, '$1' + currency[1])
          : t.raw.replace(/[+−-]?[\d,]+(?:\.\d+)?/, calc.rounded)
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
