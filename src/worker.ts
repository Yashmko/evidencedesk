import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { register } from '@traceai/fi-core'
import { context, trace } from '@opentelemetry/api'
import { tool, createOmega } from '@future-agi/omega-sdk'
import { AgentWorkflowRunner, type AgentWorkflow } from '@future-agi/omega-core'
import { extract, passages } from './extract.ts'
import { retrieve, verify } from './verify.ts'
import { evaluate, metric } from './eval.ts'
import { localRanker } from './provider.ts'
import { one, run, transaction, event, now, findings } from './db.ts'
import { statuses, type Finding, type Statement, type Project, type Candidate } from './types.ts'

const owner = randomUUID()
const tracer = register({
  projectName: 'EvidenceDesk',
  spanProcessors: [
    {
      onStart() {},
      async shutdown() {},
      async forceFlush() {},
      onEnd(span) {
        const job = String(span.attributes.audit)
        run(
          'INSERT INTO spans SELECT id,? FROM jobs WHERE id=?',
          JSON.stringify({
            name: span.name,
            ...span.spanContext(),
            parent: span.parentSpanContext?.spanId,
            durationMs: span.duration[0] * 1000 + span.duration[1] / 1e6,
            attributes: span.attributes,
            status: span.status,
          }),
          job,
        )
      },
    },
  ],
}).getTracer('evidencedesk')
const labels = {
  extract_claims: 'Identifying claims',
  find_evidence: 'Locating evidence',
  compare_values: 'Checking calculations',
  check_citations: 'Reviewing findings',
  publish_audit: 'Preparing audit',
}
type Step = keyof typeof labels
const steps: Step[] = ['find_evidence', 'compare_values', 'check_citations']
async function work(id: string) {
  const row = one('SELECT * FROM jobs WHERE id=?', id)!
  const project: Project = JSON.parse(String(row.project))
  const workflow = String(row.workflow)
  let slot = Number(row.slot)
  let claims: Statement[] = JSON.parse(String(row.claims ?? '[]'))
  const ps = passages(project.sources)
  if (ps.length > 10000) throw Error('Limit evidence to 10,000 passages.')
  const active = () => one("SELECT 1 FROM jobs WHERE id=? AND owner=? AND status='running'", id, owner)
  function guard(fn: () => void) {
    transaction(() => {
      if (!active()) throw Error('Stopped')
      fn()
    })
  }
  const load = (name: Step) =>
    one('SELECT data FROM tools WHERE job=? AND slot=? AND name=?', id, slot, name)?.data
  const read = (name: Step) => JSON.parse(String(load(name)))
  async function execute(name: Step) {
    const ref = workflow + ':' + slot + ':' + name
    if (load(name)) return { ref }
    guard(() => event(id, labels[name], slot >= 0 && slot < claims.length ? 'Claim ' + (slot + 1) : ''))
    let data: unknown
    const c = claims[slot]
    switch (name) {
      case 'extract_claims':
        claims = extract(project.report)
        if (!claims.length)
          throw Error('No recognizable numerical claims. Include a metric and a value.')
        data = { count: claims.length }
        break
      case 'find_evidence': {
        const hits = retrieve(c, ps)
        if (
          project.model &&
          process.env.DESK_MODEL &&
          hits.length > 1 &&
          !hits[0].role &&
          hits[0].reason === hits[1].reason
        ) {
          const group = hits.slice(0, 5).filter((p) => p.reason === hits[0].reason)
          try {
            const i = await localRanker().rank(c, group)
            const selected = group[i]
            hits.splice(hits.indexOf(selected), 1)
            hits.unshift(selected)
            guard(() => event(id, 'Local model ranked candidates'))
          } catch {
            guard(() => event(id, 'Model unavailable', 'Using deterministic ranking'))
          }
        }
        data = hits
        break
      }
      case 'compare_values':
        data = verify(id + '-' + slot, c, read('find_evidence') as Candidate[])
        break
      case 'check_citations':
        data = evaluate(read('compare_values') as Finding, project)
        break
      case 'publish_audit': {
        const list = findings(id)
        if (metric(String(list.length), String(claims.length)).output !== 1)
          throw Error('Incomplete ledger.')
        data = Object.fromEntries(statuses.map((v) => [v, list.filter((f) => f.verdict === v).length]))
        break
      }
    }
    guard(() => {
      run('INSERT INTO tools VALUES(?,?,?,?)', id, slot, name, JSON.stringify(data))
      if (name === 'extract_claims')
        run('UPDATE jobs SET total=?,claims=? WHERE id=?', claims.length, JSON.stringify(claims), id)
      if (name === 'check_citations') {
        run('INSERT INTO findings VALUES(?,?,?,NULL)', id, slot, JSON.stringify(data))
        run('UPDATE jobs SET done=done+1 WHERE id=?', id)
      }
      if (name === 'publish_audit') run('UPDATE jobs SET summary=? WHERE id=?', JSON.stringify(data), id)
    })
    return { ref }
  }
  const root = tracer.startSpan('Audit report', { attributes: { audit: id, workflow } })
  const app = createOmega({
    tools: (Object.keys(labels) as Step[]).map((name) =>
      tool({
        name,
        description: labels[name],
        inputSchema: { audit: 'string' },
        execute: async ({ audit }: { audit: string }) => {
          if (audit !== id) throw Error('Wrong workflow input.')
          const span = tracer.startSpan(
            name,
            { attributes: { audit, slot } },
            trace.setSpan(context.active(), root),
          )
          try {
            return await execute(name)
          } catch (e) {
            span.setStatus({ code: 2 })
            throw e
          } finally {
            span.end()
          }
        },
      }),
    ),
  })
  try {
    while (slot <= claims.length) {
      const plan: Step[] =
        slot < 0 ? ['extract_claims'] : slot === claims.length ? ['publish_audit'] : steps
      const graph: AgentWorkflow = {
        id: 'audit-' + workflow + '-' + (slot + 1),
        name: 'Verify report',
        entryNodeIds: [plan[0]],
        nodes: plan.map((name) => ({
          id: name,
          kind: 'tool',
          config: { tool: name, arguments: { audit: '{{input.audit}}' } },
        })),
        edges: plan.slice(1).map((target, i) => ({ id: 'edge' + i, source: plan[i], target })),
      }
      const runner = new AgentWorkflowRunner({
        runtime: app.runtime,
        journal: false,
        onEvent: async (e) => {
          if (
            e.kind === 'workflow.checkpointed' &&
            e.checkpoint?.phase === 'after_superstep' &&
            e.checkpoint.nextNodeIds.length
          ) {
            const saved = JSON.stringify(e.checkpoint)
            guard(() => run('UPDATE jobs SET snapshot=?,checkpoint=? WHERE id=?', saved, now(), id))
            if (process.env.DESK_STEP_PAUSE)
              await wait(Math.min(500, Number(process.env.DESK_STEP_PAUSE)))
          }
        },
      })
      const input = { input: { audit: id }, sessionId: workflow }
      const saved = one('SELECT snapshot FROM jobs WHERE id=?', id)?.snapshot
      if (saved)
        guard(() => event(id, 'Restored Omega step', JSON.parse(String(saved)).nextNodeIds.join(', ')))
      const result = saved
        ? await runner.resume(graph, input, { checkpoint: JSON.parse(String(saved)) })
        : await runner.run(graph, input)
      if (result.status !== 'succeeded')
        throw Error(result.steps.at(-1)?.error?.toString() || 'Tool execution failed.')
      guard(() => {
        run('UPDATE jobs SET slot=slot+1,snapshot=NULL,checkpoint=? WHERE id=?', now(), id)
        if (slot === claims.length) {
          event(id, 'Complete')
          run("UPDATE jobs SET status='complete',owner=NULL WHERE id=?", id)
        }
      })
      slot++
      if (slot > 0 && process.env.DESK_PACE) await wait(Math.min(2000, Number(process.env.DESK_PACE)))
    }
  } catch (e) {
    root.setStatus({ code: 2 })
    throw e
  } finally {
    root.end()
  }
}
console.log('Omega worker ready · PID', process.pid)
let startup = true
while (true) {
  const id = transaction(() => {
    if (startup) {
      run("UPDATE jobs SET status='queued',owner=NULL WHERE status='running'")
      startup = false
    }
    const job = one("SELECT id,attempts FROM jobs WHERE status='queued' ORDER BY created LIMIT 1")
    if (!job) return
    const id = String(job.id)
    run("UPDATE jobs SET status='running',owner=?,attempts=attempts+1 WHERE id=?", owner, id)
    event(id, job.attempts ? 'Resuming checkpoint' : 'Reading report')
    return id
  })
  if (!id) {
    await wait(200)
    continue
  }
  try {
    await work(id)
  } catch (error) {
    transaction(() => {
      const row = one('SELECT failures FROM jobs WHERE id=? AND owner=?', id, owner)
      if (!row) return
      const retry = Number(row.failures) < 1
      const msg = String(error).slice(0, 210)
      event(id, retry ? 'Retrying' : 'Failed', msg)
      console.error(id, msg)
      run(
        'UPDATE jobs SET status=?,owner=NULL,failures=failures+1 WHERE id=?',
        retry ? 'queued' : 'failed',
        id,
      )
    })
  }
}
