// Synthetic controlled pairs. No verifier imports. Freeze before scoring.
import { mkdirSync, writeFileSync } from 'node:fs'
const sites = [
  'Ferry',
  'Vale',
  'Quarry',
  'Glade',
  'Canal',
  'Harbor',
  'Mesa',
  'Canyon',
  'Summit',
  'Grove',
  'Island',
  'Marsh',
]
const labels = [
  'SUPPORTED',
  'CONTRADICTED',
  'INSUFFICIENT EVIDENCE',
  'CONFLICTING EVIDENCE',
  'NEEDS HUMAN REVIEW',
]
for (const [i, s] of sites.entries()) {
  const split = i < 3 ? 'dev' : 'held'
  const dir = 'benchmarks/inputs/' + split + '/' + s
  mkdirSync(dir, { recursive: true })
  mkdirSync('benchmarks/labels/' + split, { recursive: true })
  const report: string[] = [],
    facts: string[] = [],
    pairs: string[] = [],
    key: unknown[] = []
  const n = 12 + i * 3,
    y = 2011 + i,
    rate = 21 + i
  function add(
    text: string,
    v: number,
    kind: string,
    evidence: string | string[] | null,
    num?: string,
    fix?: string,
  ) {
    const refs: string[] = []
    if (typeof evidence === 'string') {
      facts.push(evidence)
      refs.push(evidence)
    }
    if (Array.isArray(evidence))
      for (const e of evidence) {
        pairs.push(e)
        refs.push(e)
      }
    report.push(text)
    key.push({ text, verdict: labels[v], kind, refs, num, fix })
  }
  add(
    'In ' + y + ', ' + s + ' served ' + n + ' clients.',
    0,
    'count',
    s + ' served ' + n + ' clients in ' + y + '.',
    String(n),
  )
  add(
    s + ' yield was ' + rate + '%.',
    1,
    'percentage',
    s + ' yield was ' + (rate + 2) + '%.',
    String(rate + 2),
    s + ' yield was ' + (rate + 2) + '%.',
  )
  add(
    s + ' revenue was $' + n + ',000.',
    0,
    'currency',
    s + ' revenue was $' + n + ',000.',
    String(n * 1000),
  )
  add(
    'In ' + y + ', ' + s + ' recorded ' + n + ' incidents.',
    2,
    'wrong year',
    s + ' recorded ' + n + ' incidents in ' + (y - 1) + '.',
  )
  add(s + ' employees logged ' + n + ' hours.', 2, 'population', s + ' visitors logged ' + n + ' hours.')
  add(s + ' payroll was $' + n + '.', 2, 'absent', null)
  add(s + ' mass was ' + n + ' kg.', 4, 'unit', s + ' mass was ' + n + ' km.')
  add(
    s + ' dispatch latency decreased by 15%.',
    1,
    'relative',
    [s + ' dispatch latency,' + n * 5 + ',' + n * 4 + ',ms'],
    '20',
    s + ' dispatch latency decreased by 20%.',
  )
  add(
    s + ' adoption increased by 4 percentage points.',
    0,
    'points',
    [s + ' adoption,' + rate + ',' + (rate + 4) + ',%'],
    '4',
  )
  add(s + ' losses increased by 50%.', 4, 'zero', [s + ' losses,0,' + n + ','])
  add(s + ' inventory was ' + n + ' units.', 3, 'versions', s + ' inventory was ' + n + ' units.')
  facts.push(s + ' inventory was ' + (n + 4) + ' units.')
  ;(key.at(-1) as { refs: string[] }).refs.push(facts.at(-1)!)
  add(s + ' load was ' + n + '.2 kg.', 0, 'rounding', s + ' load was ' + n + '.24 kg.', n + '.2')
  add(
    s + ' distance was ' + n + ' km.',
    1,
    'conversion',
    s + ' distance was ' + (n + 1) * 1000 + ' m.',
    String(n + 1),
    s + ' distance was ' + (n + 1) + ' km.',
  )
  add(s + ' capacity was ' + n + ' beds.', 2, 'unrelated', s + ' vacancies were ' + n + ' beds.')
  add(
    s + ' temperature was -' + n + ' °C.',
    0,
    'signed',
    s + ' temperature was -' + n + ' °C.',
    String(-n),
  )
  add(s + ' output ratio was 3:1.', 0, 'ratio', s + ' output ratio was ' + n * 3 + ':' + n + '.', '3')
  if (split === 'held') {
    add(
      s + ' repairs cost $' + n + '.',
      0,
      'paraphrase',
      'Repair expenses at ' + s + ' were $' + n + '.',
      String(n),
    )
    add(
      s + ' stock rose by 12%.',
      1,
      'prose pair',
      s + ' stock rose from ' + 10 * n + ' to ' + 11 * n + '.',
      '10',
      s + ' stock rose by 10%.',
    )
  }
  writeFileSync(dir + '/report.md', report.join('\n'))
  writeFileSync(dir + '/log.txt', facts.join('\n'))
  writeFileSync(dir + '/changes.csv', 'metric,before,after,unit\n' + pairs.join('\n'))
  writeFileSync('benchmarks/labels/' + split + '/' + s + '.json', JSON.stringify(key, null, 2))
}
