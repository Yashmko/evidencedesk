import { LocalEvaluator } from '@future-agi/agent-learning-kit/local'
import type { Finding, Project } from './types.ts'
const evaluator = new LocalEvaluator()
export function metric(response: string, expected: string, contains = false) {
  const check = evaluator.evaluate(
    contains ? 'contains' : 'equals',
    [{ response }],
    contains ? { keyword: expected } : { expected, trim: false },
  )
  const row = check.results.eval_results[0]
  if (check.errors.length || !row || row.reason?.includes('INVALID'))
    throw Error('Local evaluation configuration error.')
  return row
}
export function evaluate(f: Finding, project: Project) {
  const c = f.claim
  const checks: Record<string, number> = {
    statement: Number(metric(project.report.pages[c.page - 1].slice(c.start, c.end), c.text).output),
  }
  for (const [i, p] of f.candidates.entries()) {
    const page = project.sources[p.source].pages[p.page - 1]
    const snippet = page.slice(p.start, p.end)
    checks['passage' + i] = snippet === p.text ? Number(metric(snippet, p.text).output) : 0
  }
  if (f.correction && f.calculation)
    checks.correction = Number(
      metric(f.correction.replace(/([-+−])([$€£₹])/g, '$2$1'), f.calculation.rounded, true).output,
    )
  checks.grounded = Number(
    metric(
      String(
        !['CONTRADICTED', 'SUPPORTED'].includes(f.verdict) ||
          !!(f.calculation && f.candidates[0] && !f.candidates[0].reason),
      ),
      'true',
    ).output,
  )
  if (Object.values(checks).some((x) => x !== 1))
    throw Error('Evidence integrity check failed. No unverified quotation was published.')
  return { ...f, checks }
}
