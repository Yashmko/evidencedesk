import { statement } from './extract.ts'
import type { Candidate, Passage, Statement } from './types.ts'

const entityKeys = new Set([
  'entity',
  'region',
  'country',
  'state',
  'population',
  'cohort',
  'team',
  'category',
  'site',
  'group',
  'city',
  'product',
  'department',
  'market',
  'company',
  'branch',
])

type Role = 'baseline' | 'comparison'
type Sides = Record<Role, Passage[]>

function sameTerms(a: string[], b: string[]) {
  return a.length === b.length && a.every((t) => b.includes(t))
}

function matchSubject(c: Statement) {
  const sides = c.text.split(/\bthan\b/i)
  if (sides.length !== 2 || !/\b(higher|more|lower|less|fewer)\b/i.test(sides[0])) return
  const subject = statement(sides[0])
  const reference = statement(sides[1])
  if (subject.values.length !== 1 || reference.values.length || c.years.length > 1) return
  return { subject, reference }
}

// In "X is 15% higher than Y", Y is the denominator, regardless of CSV order.
// Group within one source and hold every non-compared dimension fixed.
export function comparisonRows(c: Statement, evidence: Passage[]) {
  if (!/^(increase|decrease) (percent|points|absolute)$/.test(c.op)) return
  const named = matchSubject(c)
  const dated =
    c.years.length === 2 &&
    c.years[0] !== c.years[1] &&
    (/\bfrom\b.+\bto\b/i.test(c.text) || /\bbetween\b.+\band\b/i.test(c.text))
  if (!named && !dated) return
  const groups = new Map<string, Sides>()
  function add(p: Passage, dimension: string, role: Role) {
    const fixed = Object.entries(p.scope).filter(([k]) => k !== dimension && k !== 'unit')
    const key = JSON.stringify([p.source, dimension, fixed])
    const group = groups.get(key) ?? { baseline: [], comparison: [] }
    group[role].push(p)
    groups.set(key, group)
  }
  for (const p of evidence) {
    if (!p.fields || p.op !== 'value' || p.values.length !== 1) continue
    if (dated) {
      const key = p.fields.year ? 'year' : 'period'
      const period = c.years.indexOf(p.fields[key])
      if (period === -1 || !sameTerms(c.terms, p.terms)) continue
      add(p, key, period === 0 ? 'baseline' : 'comparison')
      continue
    }
    if (!named || c.years.join() !== p.years.join() || !p.terms.every((t) => c.terms.includes(t)))
      continue
    for (const [key, label] of Object.entries(p.scope)) {
      if (!entityKeys.has(key) || !label) continue
      const identity = statement(label)
      if (identity.values.length || !identity.terms.length) continue
      const isSubject = identity.terms.every((t) => named.subject.terms.includes(t))
      const isBaseline = identity.terms.every((t) => named.reference.terms.includes(t))
      if (isSubject === isBaseline) continue
      add(p, key, isSubject ? 'comparison' : 'baseline')
    }
  }
  const paired: Candidate[] = []
  let groupId = 0
  for (const group of groups.values()) {
    if (!group.baseline.length || !group.comparison.length) continue
    const terms = new Set([...group.baseline[0].terms, ...group.comparison[0].terms])
    if (!sameTerms([...terms], c.terms)) continue
    for (const role of ['baseline', 'comparison'] as const) {
      for (const p of group[role]) {
        paired.push({ ...p, role, groupId, score: 11, reason: '' })
        if (paired.length > 5) return paired
      }
    }
    groupId++
  }
  return paired
}
