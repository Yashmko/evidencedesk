import { createOmega, tool } from '@future-agi/omega-sdk'
import { AgentWorkflowRunner, type AgentWorkflow } from '@future-agi/omega-core'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'

const file = process.argv[2]
if (!file) {
  const path = mkdtempSync(tmpdir() + '/proof-') + '/db'
  const launch = () => spawnSync(process.execPath, [process.argv[1], path], { stdio: 'inherit' })
  assert.equal(launch().status, 73)
  assert.equal(launch().status, 0)
} else {
  const db = new DatabaseSync(file)
  db.exec(
    'CREATE TABLE IF NOT EXISTS steps(name TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS checkpoint(data TEXT)',
  )
  const saved = db.prepare('SELECT data FROM checkpoint').get()
  const names = ['read_report', 'check_claim']
  const app = createOmega({
    tools: names.map((name) =>
      tool({
        name,
        description: name,
        inputSchema: { ref: 'string' },
        execute: ({ ref }: { ref: string }) => {
          db.prepare('INSERT INTO steps VALUES(?)').run(name)
          return { ref }
        },
      }),
    ),
  })
  const graph: AgentWorkflow = {
    id: 'proof',
    name: 'proof',
    entryNodeIds: [names[0]],
    nodes: names.map((id) => ({
      id,
      kind: 'tool',
      config: { tool: id, arguments: { ref: '{{input.ref}}' } },
    })),
    edges: [{ id: 'go', source: names[0], target: names[1] }],
  }
  const runner = new AgentWorkflowRunner({
    runtime: app.runtime,
    journal: false,
    onEvent: (e) => {
      if (e.kind === 'workflow.checkpointed' && e.checkpoint?.completedNodeIds.length === 1 && !saved) {
        db.prepare('INSERT INTO checkpoint VALUES(?)').run(JSON.stringify(e.checkpoint))
        process.exit(73)
      }
    },
  })
  const input = { input: { ref: 'document' } }
  const result = saved
    ? await runner.resume(graph, input, { checkpoint: JSON.parse(String(saved.data)) })
    : await runner.run(graph, input)
  console.log(result.status, db.prepare('SELECT * FROM steps').all())
  assert.equal(result.status, 'succeeded')
  assert.equal(db.prepare('SELECT * FROM steps').all().length, 2)
}
