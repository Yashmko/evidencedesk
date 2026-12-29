import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { randomInt } from 'node:crypto'
import assert from 'node:assert/strict'
import { ingest } from '../src/ingest.ts'
import type { Finding } from '../src/types.ts'
process.env.DESK_DIR = mkdtempSync(tmpdir() + '/desk-')
const { audit, enqueue, one, db } = await import('../src/db.ts')
const numbers = Array.from({ length: 24 }, () => randomInt(20, 5000))
const file = (name: string, text: string) => ingest({ name, data: Buffer.from(text).toString('base64') })
const report = await file(
  'intake.txt',
  numbers.map((n, i) => 'Depot' + i + ' received ' + (n + (i % 3)) + ' parcels.').join('\n'),
)
const sources = [
  await file(
    'receipts.csv',
    'metric,value\n' + numbers.map((n, i) => 'Depot' + i + ' received parcels,' + n).join('\n'),
  ),
]
const project = { report, sources, model: false }
let worker: ChildProcess
function start() {
  worker = spawn(process.execPath, ['src/worker.ts'], {
    env: { ...process.env, DESK_PACE: '0', DESK_STEP_PAUSE: '50' },
    stdio: 'inherit',
  })
}
async function stop() {
  const exit = once(worker, 'exit')
  worker.kill('SIGKILL')
  await exit
}
async function until(id: string, count: number) {
  const limit = Date.now() + 60000
  while (Date.now() < limit) {
    const row = one('SELECT done,status FROM jobs WHERE id=?', id)!
    if (row.status === 'failed' || worker.exitCode != null) throw Error('Worker failed')
    if (count ? Number(row.done) >= count : row.status === 'complete') return audit(id)!
    await wait(10)
  }
  throw Error('Timed out')
}
const semantic = (f: Finding) => [
  f.claim,
  f.verdict,
  f.candidates,
  f.calculation,
  f.correction,
  f.checks,
]
const results = []
start()
try {
  const control = await until(enqueue(project), 0)
  assert.equal(control.done, 24)
  assert.equal(control.findings.filter((f) => f.verdict === 'SUPPORTED').length, 8)
  for (const point of [3, 12, 21]) {
    const id = enqueue(project)
    await until(id, point)
    const target = point === 12 ? 'check_citations' : 'compare_values'
    const limit = Date.now() + 5000
    while (true) {
      const row = one('SELECT done,snapshot FROM jobs WHERE id=?', id)!
      if (
        Number(row.done) === point &&
        row.snapshot &&
        JSON.parse(String(row.snapshot)).nextNodeIds[0] === target
      )
        break
      assert.ok(Date.now() < limit, 'Did not reach requested step')
      await wait(3)
    }
    await stop()
    const saved = audit(id)!
    assert.equal(saved.done, point)
    const then = Date.now()
    start()
    await until(id, saved.done + 1)
    const recoveryMs = Date.now() - then
    const final = await until(id, 0)
    assert.deepEqual(final.findings.slice(0, saved.done), saved.findings)
    assert.deepEqual(final.findings.map(semantic), control.findings.map(semantic))
    const duplicateWrites = final.done - new Set(final.findings.map((f) => f.id)).size
    const repeatedComparisons =
      final.events.filter((e) => e.label === 'Checking calculations').length - final.done
    assert.equal(duplicateWrites, 0)
    assert.equal(repeatedComparisons, 0)
    assert.ok(final.events.some((e) => e.label === 'Restored Omega step' && e.detail === target))
    results.push({
      point,
      resumedAt: target,
      saved: saved.done,
      recoveryMs,
      completionMs: Date.now() - then,
      duplicateWrites,
      repeatedComparisons,
      complete: final.done,
      semanticMatch: true,
    })
    console.log(results.at(-1))
  }
  writeFileSync(
    'benchmarks/recovery.json',
    JSON.stringify({ timestamp: new Date(), numbers, results }, null, 2),
  )
} finally {
  if (worker!.exitCode == null && worker!.signalCode == null) await stop()
  db.close()
}
