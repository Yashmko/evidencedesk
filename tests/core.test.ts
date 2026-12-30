import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ingest } from '../src/ingest.ts'
import { extract, passages } from '../src/extract.ts'
import { retrieve, verify } from '../src/verify.ts'
import { evaluate } from '../src/eval.ts'
export const file = (name: string, text: string) =>
  ingest({ name, data: Buffer.from(text).toString('base64') })
for (const [report, evidence, count, verdict] of [
  ['performance.txt', 'latency.csv', 1, 'CONTRADICTED'],
  ['citation.txt', 'census.csv', 1, 'INSUFFICIENT EVIDENCE'],
  ['states.md', 'census.csv', 50, 'SUPPORTED'],
] as const) {
  test(report, async () => {
    const load = (name: string) => file(name, readFileSync('fixtures/' + name, 'utf8'))
    const project = { report: await load(report), sources: [await load(evidence)], model: false }
    const claims = extract(project.report),
      ps = passages(project.sources)
    assert.equal(claims.length, count)
    for (const c of claims) {
      const f = evaluate(verify('1', c, retrieve(c, ps)), project)
      assert.equal(f.verdict, verdict, JSON.stringify(f).slice(0, 1000))
      if (report === 'performance.txt') assert.equal(f.correction, 'Response latency decreased by 20%.')
    }
  })
}
test('draft and independent replay', async () => {
  const { render } = await import('../src/export.ts')
  const { check } = await import('../scripts/check.ts')
  const report = await file('r.txt', 'Freight rose by 10%.')
  const sources = [await file('data.csv', 'metric,before,after\nFreight,80,100')]
  const claims = extract(report),
    finding = verify('id', claims[0], retrieve(claims[0], passages(sources)))
  const a = {
    report,
    sources,
    claims,
    findings: [finding],
    status: 'complete',
    summary: { CONTRADICTED: 1 },
    total: 1,
    done: 1,
    model: false,
    trace: [],
    events: [],
    title: 'Freight',
    stage: 'Complete',
    attempts: 1,
    created: 'today',
    workflow: 'w',
    id: 'a',
  }
  assert.equal(await render(a, 'md'), report.pages[0])
  finding.decision = 'approved'
  const data = JSON.parse(String(await render(a, 'json')))
  assert.equal(data.draft, 'Freight rose by 25%.')
  assert.equal(check(data).calculations, 1)
  data.findings[0].calculation.result = '10'
  assert.throws(() => check(data))
})
test('year-like parcel counts remain claims', async () => {
  const st = extract(await file('a.txt', 'Depot2 received 1929 parcels. Depot11 received 2044 parcels.'))
  assert.deepEqual(
    st.map((c) => c.values[0].n),
    ['1929', '2044'],
  )
})
for (const [text, evidence, outcome, num] of [
  [
    'Battery life rose by 25% from 4 h to 5 h.',
    'metric,before,after,unit\nBattery life,4,5,h',
    'SUPPORTED',
    '25',
  ],
  [
    'Response time improved by 25%.',
    'metric,before,after,unit\nLatency,250,200,ms',
    'CONTRADICTED',
    '20',
  ],
  ['Uptake rose by 12 percentage points.', 'metric,before,after,unit\nUptake,8,20,%', 'SUPPORTED', '12'],
  ['Uptake rose by 12%.', 'metric,before,after,unit\nUptake,8,20,%', 'CONTRADICTED', '150'],
  ['Defects increased by 9%.', 'metric,before,after\nDefects,0,3', 'NEEDS HUMAN REVIEW'],
  ['An adult weighed 59 kg.', 'metric,value,unit\nadult weighed,59,km', 'NEEDS HUMAN REVIEW'],
  ['Expenses were €2,300.', 'metric,value,unit\nExpenses,2300,EUR', 'SUPPORTED'],
  ['Duration was 1.5 s.', 'metric,value,unit\nDuration,1500,ms', 'SUPPORTED'],
  ['Pulse was between 56 and 76.', 'metric,min,max\nPulse,56,76', 'SUPPORTED'],
  [
    'Distance decreased from 16 km to 14 km.',
    'metric,before,after,unit\nDistance,16,14,km',
    'SUPPORTED',
  ],
  ['Distance was 25 m.', 'metric,value,unit\nDistance,24.83,m', 'SUPPORTED'],
  ['Ratio of cats to dogs was 3:2.', 'metric,numerator,denominator\ncats dogs,6,4', 'SUPPORTED'],
  ['Orders were 99.', 'metric,value\nOrders,99\nOrders,100', 'CONFLICTING EVIDENCE'],
  ['Orders were 99.', 'metric,value\nOrders,99\nOrders,99', 'SUPPORTED'],
  ['Rate was 10%.', 'metric,value\nRate,10%\nRate,11%', 'CONFLICTING EVIDENCE'],
  ['In 2016, employment was 45%.', 'metric,year,value\nEmployment,2017,45%', 'INSUFFICIENT EVIDENCE'],
  [
    'In 2016, adult employment was 45%.',
    'metric,year,value\nYouth employment,2016,45%',
    'INSUFFICIENT EVIDENCE',
  ],
  ['Storage was 10 GB.', 'metric,value\nStorage,10 GB extra', 'NEEDS HUMAN REVIEW'],
  ['The dose was 9 g.', '', 'INSUFFICIENT EVIDENCE'],
] as const)
  test(text + ' ' + outcome, async () => {
    const c = extract(await file('r.md', text))[0]
    const f = verify('id', c, retrieve(c, evidence ? passages([await file('e.csv', evidence)]) : []))
    assert.equal(f.verdict, outcome, JSON.stringify(f))
    if (num) assert.equal(f.calculation?.rounded, num)
  })
test('offsets and multiple clauses', async () => {
  const text = 'Costs were $20 and sales were $30.'
  const claims = extract(await file('r.md', text))
  assert.deepEqual(
    claims.map((c) => text.slice(c.start, c.end)),
    ['Costs were $20', 'sales were $30.'],
  )
})
test('reject bad files', async () => {
  for (const [name, x] of [
    ['empty.txt', ''],
    ['x.csv', 'x,y\na'],
    ['x.pdf', 'hi'],
    ['x.jpg', 'text'],
    ['large.md', 'x'.repeat(4e6)],
  ])
    await assert.rejects(file(name, x))
})
test('provider is bounded and validates its reply', async () => {
  const { localRanker } = await import('../src/provider.ts')
  const c = extract(await file('r.md', 'Rate was 4%.'))[0]
  const hits = retrieve(c, passages([await file('e.txt', c.text)]))
  const response = (content: string) => async () =>
    Response.json({ choices: [{ message: { content } }] })
  assert.equal(await localRanker(response('{"index":0}')).rank(c, hits), 0)
  await assert.rejects(localRanker(response('{"index":94}')).rank(c, hits))
  await assert.rejects(
    localRanker(async (_, opts) => {
      await new Promise((_, reject) => {
        const timer = setTimeout(reject, 100)
        opts?.signal?.addEventListener('abort', () => {
          clearTimeout(timer)
          reject(Error('timeout'))
        })
      })
      return new Response()
    }, 5).rank(c, hits),
    /timeout/,
  )
})
test('Word body extraction, malformed package rejection and URL policy', async () => {
  const { publicSource } = await import('../src/online.ts')
  const d = await ingest({ name: 'draft.docx', data: readFileSync('fixtures/draft.docx', 'base64') })
  assert.equal(extract(d)[0].text, 'Response latency decreased by 25%.')
  await assert.rejects(file('bad.docx', 'bad data'))
  for (const url of [
    'http://www2.census.gov/file.pdf',
    'https://example.com/file.txt',
    'https://www.bls.gov/data.html',
  ])
    await assert.rejects(publicSource(url), /direct HTTPS/)
})
test('mismatched quotations must never be published', async () => {
  const report = await file('a.txt', 'Receipts were $10.')
  const sources = [await file('b.txt', 'Receipts were $10.')]
  const c = extract(report)[0],
    f = verify('x', c, retrieve(c, passages(sources)))
  f.candidates[0].text = 'Receipts were $11.'
  assert.throws(() => evaluate(f, { sources, report, model: false }), /integrity/)
})
test('two-row measurement CSV keeps both rows in the trace', async () => {
  const report = await file('r.md', 'Latency decreased by 23%.')
  const sources = [await file('pair.csv', 'phase,latency_ms\nBefore,500\nAfter,400')]
  const c = extract(report)[0],
    f = evaluate(verify('x', c, retrieve(c, passages(sources))), { report, sources, model: false })
  assert.equal(f.calculation?.result, '20')
  assert.equal(f.candidates[0].endRow, 3)
  assert.equal(f.correction, 'Latency decreased by 20%.')
})

async function inspect(sentence: string, csv: string) {
  const report = await file('report.md', sentence)
  const sources = [await file('ledger.csv', csv)]
  const claims = extract(report)
  assert.equal(claims.length, 1)
  return evaluate(verify('test', claims[0], retrieve(claims[0], passages(sources))), {
    report,
    sources,
    model: false,
  })
}
test('named comparison uses the reference population as denominator, regardless of row order', async () => {
  const f = await inspect(
    'In 2024, revenue was 30% higher in North than in South.',
    'region,metric,year,value\nNorth,revenue,2024,125\nSouth,revenue,2024,100',
  )
  assert.equal(f.verdict, 'CONTRADICTED', f.explanation)
  assert.equal(f.correction, 'In 2024, revenue was 25% higher in North than in South.')
  assert.deepEqual(
    f.candidates.map((p) => [p.role, p.row]),
    [
      ['baseline', 3],
      ['comparison', 2],
    ],
  )
  assert.equal(f.calculation?.result, '25')
})
test('dated series preserve each cited row and reported direction', async () => {
  const f = await inspect(
    'North revenue increased by 20% from 2023 to 2024.',
    'region,metric,year,value\nNorth,revenue,2024,125\nNorth,revenue,2023,100',
  )
  assert.equal(f.correction, 'North revenue increased by 25% from 2023 to 2024.', f.explanation)
  const v = await inspect(
    'Between 2022 and 2023 visits rose by 10%.',
    'metric,year,value\nvisits,2022,100\nvisits,2023,110',
  )
  assert.equal(v.verdict, 'SUPPORTED', v.explanation)
})
test('mismatched groups and conflicting baselines cannot substantiate a comparison', async () => {
  const sentence = 'Rural visits grew by 20% from 2022 to 2023.'
  const csv = 'population,metric,year,value\nRural,visits,2022,100\n'
  assert.equal((await inspect(sentence, csv + 'Urban,visits,2023,120')).verdict, 'INSUFFICIENT EVIDENCE')
  assert.equal(
    (await inspect(sentence, csv + 'Rural,visits,2023,120\nRural,visits,2022,110')).verdict,
    'CONFLICTING EVIDENCE',
  )
})
test('single endpoints and ordered ratios require the right context', async () => {
  for (const [report, csv] of [
    ['Production was 250 units after rollout.', 'metric,value\nProduction before rollout,250'],
    ['The ratio of men to women was 3:1.', 'metric,numerator,denominator\nwomen to men,3,1'],
    [
      'In 2022, the U.S. unemployment rate was 3.6%.',
      'country,metric,year,value\nCanada,unemployment rate,2022,3.6%',
    ],
  ])
    assert.equal((await inspect(report, csv)).verdict, 'INSUFFICIENT EVIDENCE', report)
})
test('currency signs survive extraction and corrections change the sign only once', async () => {
  const f = await inspect('Profit was -$50.', 'metric,value\nProfit,$50')
  assert.equal(f.claim.values[0].n, '-50')
  assert.equal(f.correction, 'Profit was $50.')
  assert.equal(
    (await inspect('Profit was -$50.', 'metric,value\nProfit,-$35')).correction,
    'Profit was -$35.',
  )
})

test('standalone export retains evidence headings and treats markup as plain text', async () => {
  const { render } = await import('../src/export.ts')
  const example = JSON.parse(readFileSync('docs/example/audit.json', 'utf8'))
  example.title = '<i>Working draft</i>'
  const html = String(await render(example, 'html'))
  assert.match(html, /&lt;i&gt;Working draft&lt;\/i&gt;/)
  assert.match(html, /metric,before,after,unit\nResponse latency,250,200,ms/)
  assert.match(html, /20%/)
  const ledger = String(await render(example, 'csv'))
  assert.match(ledger, /metric,before,after,unit\nResponse latency,250,200,ms/)
})
test('print pagination retains the first and last finding and the bibliography', async () => {
  const { render } = await import('../src/export.ts')
  const a = JSON.parse(readFileSync('docs/example/audit.json', 'utf8'))
  a.findings = Array.from({ length: 12 }, (_, i) => ({
    ...a.findings[0],
    claim: { ...a.findings[0].claim, text: 'Check number ' + (i + 1) + ' on report.' },
  }))
  a.done = a.total = a.summary.CONTRADICTED = 12
  const data = Buffer.from(await render(a, 'pdf')).toString('base64')
  const { pages } = await ingest({ name: 'long.pdf', data })
  assert.ok(pages.length > 1)
  assert.equal(pages.filter((p) => p.includes('EvidenceDesk')).length, pages.length)
  const all = pages.join(' ')
  assert.match(all, /Check number 1 on report/)
  assert.match(all, /Check number 12 on report/)
  assert.match(all, /Source register/)
  assert.equal(all.match(/CONTRADICTED/g)?.length, 12)
})
