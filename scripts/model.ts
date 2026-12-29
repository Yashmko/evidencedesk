import { session } from './session.ts'
import { writeFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import type { Audit } from '../src/types.ts'
if (!process.env.DESK_MODEL) throw Error('Set DESK_MODEL to your local llama-server alias first.')
const app = await session(3148, 0)
try {
  const file = (name: string, text: string) => ({ name, data: Buffer.from(text).toString('base64') })
  const res = await fetch(app.url + '/api/audit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      report: file('lab.txt', 'Lime samples weighed 275 g.'),
      sources: [
        file('mass.csv', 'metric,value,unit\nLime samples weighed,275,g\nLime samples weighed,0.275,kg'),
      ],
      model: true,
    }),
  })
  const { id } = await res.json()
  for (let i = 0; i < 160; i++) {
    const a: Audit = await (await fetch(app.url + '/api/audit/' + id)).json()
    if (a.status === 'complete') {
      assert.ok(
        a.events.some((e) => e.label === 'Local model ranked candidates'),
        JSON.stringify(a.events),
      )
      assert.equal(a.findings[0].verdict, 'SUPPORTED')
      console.log(a.events)
      writeFileSync(
        'benchmarks/local-model.json',
        JSON.stringify(
          { model: process.env.DESK_MODEL, events: a.events, finding: a.findings[0] },
          null,
          2,
        ),
      )
      break
    }
    await wait(250)
    if (i === 159) throw Error('Local integration timed out')
  }
} finally {
  await app.close()
}
