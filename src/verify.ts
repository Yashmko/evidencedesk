import { comparisonRows } from './comparison.ts'
import { Decimal } from 'decimal.js'
import type { Candidate, Calculation, Finding, Passage, Statement, Quantity, Verdict } from './types.ts'
import { statuses } from './types.ts'
const [yes, no, missing, conflict, review] = statuses
Decimal.set({ precision: 40 })
const dimensions: Record<string, [string, string]> = {
  ms: ['time', '0.001'],
  s: ['time', '1'],
  min: ['time', '60'],
  h: ['time', '3600'],
  day: ['time', '86400'],
  kg: ['mass', '1000'],
  g: ['mass', '1'],
  m: ['length', '1'],
  km: ['length', '1000'],
  cm: ['length', '0.01'],
  mm: ['length', '0.001'],
  w: ['power', '1'],
  kw: ['power', '1000'],
}
function scale(from: string, to: string) {
  if (from === to) return new Decimal(1)
  if (!dimensions[from] || dimensions[from][0] !== dimensions[to]?.[0])
    throw Error('Incompatible or unspecified units.')
  return new Decimal(dimensions[from][1]).div(dimensions[to][1])
}
function round(x: Decimal, q: Quantity) {
  return x.toFixed(q.n.split('.')[1]?.length ?? 0)
}
function exact(x: Decimal, q: Quantity) {
  return new Decimal(round(x, q)).eq(q.n)
}
export function retrieve(c: Statement, all: Passage[], v = 2) {
  const cited = c.text.match(/\[(\d+)\]/)
  const collection = cited ? all.filter((p) => Number(cited[1]) === p.source + 1) : all
  const paired = v === 2 ? comparisonRows(c, collection) : undefined
  if (paired?.length) return paired
  const hits: Candidate[] = []
  for (const p of collection) {
    const common = c.terms.filter((t) => p.terms.includes(t)).length
    if (!common && !cited) continue
    let reason = ''
    if (
      !common ||
      (v === 2 &&
        (common !== c.terms.length ||
          common !== p.terms.length ||
          (p.terms.join(' ') !== c.terms.join(' ') && (!p.fields || c.op === 'ratio'))))
    )
      reason = 'Entity, metric or population differs.'
    else if (v === 2 && c.years.join() !== p.years.join())
      reason =
        'Period mismatch. Report ' +
        (c.years.join('–') || 'unspecified') +
        ', source ' +
        (p.years.join('–') || 'unspecified') +
        '.'
    else if (v === 2 && paired)
      reason = 'Both sides of the comparison need matching rows in the same source.'
    const score = (reason ? 0 : 10) + common / Math.max(1, c.terms.length + p.terms.length)
    hits.push({ ...p, score, reason })
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, v === 1 ? 1 : 25)
}
function compute(c: Statement, p: Candidate, v: number) {
  const vs = p.values,
    q = c.values.at(-1)!
  if (
    !p.role &&
    /\b(from|by)\b/i.test(c.text) &&
    /\bto\b/i.test(c.text) &&
    c.values.length === 1 &&
    c.op !== 'value'
  )
    throw Error('Cannot distinguish a change from the final value.')
  if (
    c.op === 'review' ||
    p.op === 'review' ||
    !vs.length ||
    [...c.values, ...vs].some((x) => x.n.length > 17)
  )
    throw Error('Ambiguous quantity, scope or precision. Check the source manually.')
  const [a, b] = vs
  const x = new Decimal(a.n),
    op = c.op
  let result = x,
    expression = a.raw,
    operation = 'value',
    operands = [a.n],
    target = q,
    display = q.unit
  if (op === 'range' || op === 'pair') {
    if (c.values.length !== 2 || vs.length !== 2 || p.op !== op)
      throw Error('Both endpoints are required.')
    const [first, last] = c.values
    const l = x.mul(scale(a.unit || b.unit, first.unit || last.unit)),
      r = new Decimal(b.n).mul(scale(b.unit || a.unit, last.unit || first.unit))
    if (first.unit && last.unit && first.unit !== last.unit)
      throw Error('Restate endpoints in a common unit.')
    if (op === 'range' && (l.gt(r) || new Decimal(first.n).gt(last.n))) throw Error('Reversed range.')
    const ok = exact(l, first) && exact(r, last)
    if (
      op === 'pair' &&
      ((/increas|rose|grew/i.test(c.text) && r.lte(l)) ||
        (/decreas|fell|dropped/i.test(c.text) && r.gte(l)))
    )
      throw Error('Direction disagrees with endpoints.')
    return {
      ok,
      calc: {
        expression: a.raw + ' → ' + b.raw,
        operation: op,
        operands: [l.toString(), r.toString()],
        result: l + ' → ' + r,
        unit: display,
        rounded: round(l, first) + ' → ' + round(r, last),
      },
    }
  }
  if (op === 'ratio') {
    if (
      q.unit ||
      c.values[0].unit ||
      v === 1 ||
      vs.length !== 2 ||
      p.op !== 'ratio' ||
      c.values.length > 2
    )
      throw Error('A labeled numerator and denominator are required.')
    const y = new Decimal(b.n).mul(scale(b.unit, a.unit))
    if (y.isZero()) throw Error('Zero denominator.')
    result = x.div(y)
    expression = x + ' ÷ ' + y
    operation = 'ratio'
    operands = [x.toString(), y.toString()]
    if (c.values.length === 2) {
      if (new Decimal(q.n).isZero()) throw Error('Zero denominator.')
      target = c.values[0]
      result = x.mul(q.n).div(y)
      if (!new Decimal(round(result, target)).eq(result))
        throw Error('The ratio needs a different denominator or more precision.')
      operands.push(q.n)
      expression = '(' + expression + ') × ' + q.n
    }
  } else if (op === 'value') {
    if (vs.length !== 1 || p.op !== 'value' || c.values.length !== 1)
      throw Error('The evidence does not isolate a comparable value.')
    const factor = scale(a.unit, q.unit)
    if (v === 1 && !factor.eq(1)) throw Error('Unit conversion required.')
    result = x.mul(factor)
    operands.push(factor.toString())
    if (!factor.eq(1)) expression += ' × ' + factor
  } else {
    if (v === 1 || vs.length !== 2 || p.op !== 'pair' || !op.trim().includes(' '))
      throw Error('Need a direction and comparable before and after measurements.')
    const before = a.unit || b.unit,
      after = b.unit || before
    const y = new Decimal(b.n).mul(scale(after, before)),
      decrease = op.startsWith('decrease')
    if (c.values.length === 3) {
      const [f, t] = c.values
      if (
        !exact(x.mul(scale(before, f.unit || t.unit)), f) ||
        !exact(y.mul(scale(before, t.unit || f.unit)), t)
      )
        throw Error('Reported endpoints differ from evidence.')
    } else if (c.values.length !== 1) throw Error('Multiple quantities need review.')
    const left = decrease ? x : y,
      right = decrease ? y : x
    result = left.minus(right)
    operands = [left.toString(), right.toString()]
    expression = '(' + left + ' − ' + right + ')'
    operation = 'difference'
    if (op.endsWith('percent')) {
      if (x.lte(0)) throw Error('Relative change requires a positive baseline.')
      result = result.div(x).mul(100)
      expression += ' ÷ ' + x + ' × 100'
      operation = 'relative'
      operands.push(x.toString())
    } else if (op.endsWith('points')) {
      if (before !== '%') throw Error('Percentage points require two rates.')
    } else {
      const factor = scale(before, q.unit)
      result = result.mul(factor)
      operands.push(factor.toString())
      expression += ' × ' + factor
    }
    if (result.lt(0)) throw Error('The change runs in the opposite direction.')
  }
  const calc: Calculation = {
    expression,
    operation,
    operands,
    result: result.toString(),
    unit: display,
    rounded: round(result, target),
  }
  return { calc, ok: exact(result, target), target }
}
// Comparison rows stay independent, verbatim citations. Only the arithmetic
// receives a transient pair. Different baselines within one series are unsafe.
function computeAll(claim: Statement, matches: Candidate[], version: number) {
  if (!matches[0].role) return matches.map((p) => compute(claim, p, version))
  const results = []
  for (const group of new Set(matches.map((p) => p.groupId))) {
    const rows = matches.filter((p) => p.groupId === group)
    const before = rows.filter((p) => p.role === 'baseline')
    const after = rows.filter((p) => p.role === 'comparison')
    if (!before.length || !after.length) throw Error('Missing comparison endpoint.')
    for (const left of before) {
      for (const right of after) {
        const a = left.values[0],
          b = right.values[0]
        if (!a.unit !== !b.unit) throw Error('Unit missing on one comparison row.')
        results.push(compute(claim, { ...left, op: 'pair', values: [a, b] }, version))
      }
    }
  }
  return results
}

function correctionText(target: Quantity, rounded: string) {
  const signedPrefix = target.raw.match(/^[+−-]([$€£₹])/)
  if (signedPrefix)
    return (rounded.startsWith('-') ? '-' : '') + signedPrefix[1] + rounded.replace(/^-/, '')
  return target.raw.replace(/[+−-]?[\d,]+(?:\.\d+)?/, rounded)
}

export function verify(id: string, claim: Statement, candidates: Candidate[], v = 2): Finding {
  const base = {
    id,
    claim,
    candidates: candidates.slice(0, 5),
    at: new Date().toISOString(),
    checks: {},
  }
  const abstain = (verdict: Verdict, explanation: string): Finding => ({ ...base, verdict, explanation })
  const relevant = candidates.filter((p) => !p.reason)
  if (!relevant.length)
    return abstain(missing, candidates[0]?.reason || 'No matching evidence in the supplied collection.')
  if (relevant.length > 5)
    return abstain(review, 'More than five potential matches. Narrow the source collection.')
  try {
    const results = computeAll(claim, relevant, v)
    const { calc, ok, target } = results[0]
    if (results.some((r) => r.calc.result !== calc.result))
      return abstain(
        conflict,
        'Comparable sources report different values. Resolve the discrepancy before publishing.',
      )
    const suffix = calc.unit
      ? (['%', '$', '€', '£', '₹'].includes(calc.unit) ? '' : ' ') + calc.unit
      : ''
    const formatted = ['$', '€', '£', '₹'].includes(suffix)
      ? suffix + calc.rounded
      : calc.rounded + suffix
    let explanation = ok
      ? 'The evidence agrees at the precision reported.'
      : 'The source gives ' + formatted + ' at the reported precision.'
    let correction: string | undefined
    if (!ok && target) {
      const delta = new Decimal(target.n).minus(calc.result)
      if (calc.unit === '%' && delta.abs().gte(0.0001))
        explanation =
          'The report ' +
          (delta.gt(0) ? 'overstates' : 'understates') +
          ' the figure by ' +
          delta.abs().toDecimalPlaces(4) +
          ' percentage points.'
      const fixed = correctionText(target, calc.rounded)
      correction =
        claim.text.slice(0, target.index) + fixed + claim.text.slice(target.index + target.raw.length)
    }
    return { ...base, verdict: ok ? yes : no, explanation, calculation: calc, correction }
  } catch (err) {
    return abstain(review, (err as Error).message)
  }
}
