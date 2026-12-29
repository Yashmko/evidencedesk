import { hosts, publicSource } from './online.ts'
import Fastify from 'fastify'
import staticFiles from '@fastify/static'
import { z } from 'zod'
import { resolve } from 'node:path'
import { readFileSync, existsSync } from 'node:fs'
import { fork } from 'node:child_process'
import { history, audit, enqueue, action, one } from './db.ts'
import { formats, render } from './export.ts'
import { ingest, type Upload } from './ingest.ts'
import { extract, passages } from './extract.ts'
import { retrieve, verify } from './verify.ts'
import type { Project } from './types.ts'
const app = Fastify({ bodyLimit: 12000000 })
const port = Number(process.env.PORT || 3000)
const loopback = ['localhost', '127.0.0.1'].map((h) => h + ':' + port)
app.addHook('onRequest', async (req, res) => {
  if (
    !loopback.includes(req.headers.host || '') ||
    (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) ||
    req.headers['sec-fetch-site'] === 'cross-site'
  )
    return res.code(403).send({ error: 'Local access only.' })
  res
    .header('X-Content-Type-Options', 'nosniff')
    .header(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    )
    .header('cache-control', 'no-store')
})
app.setErrorHandler((err: Error & { statusCode?: number }, _, res) => {
  res.code(err.statusCode || 400).send({
    error:
      err instanceof z.ZodError ? 'Check your files and request format.' : err.message.slice(0, 240),
  })
})
const upload = z.object({ name: z.string().min(1).max(124), data: z.string().max(4194304).base64() })
const input = z.object({
  url: z.string().max(1000).optional(),
  report: upload,
  sources: z.array(upload).max(8),
  model: z.boolean().default(false),
})
const samples = [
  ['performance.txt', 'latency.csv'],
  ['citation.txt', 'census.csv'],
  ['states.md', 'census.csv'],
]
const fixture = (name: string): Upload => ({ name, data: readFileSync('fixtures/' + name, 'base64') })
let parsing = false
async function parse(data: z.infer<typeof input>): Promise<Project> {
  if (parsing) throw Error('Another file is being read. Please retry shortly.')
  parsing = true
  try {
    return await new Promise((resolve, reject) => {
      const child = fork('src/parse-child.ts', {
        execArgv: ['--max-old-space-size=240'],
        timeout: 20000,
        killSignal: 'SIGKILL',
      })
      child.once('message', (v: Project & { error?: string }) =>
        v.error
          ? reject(Error(v.error))
          : resolve({ ...v, model: data.model && !!process.env.DESK_MODEL }),
      )
      child.once('error', reject)
      child.once('exit', () => reject(Error('File could not be read within processing limits.')))
      child.send(data)
    })
  } finally {
    parsing = false
  }
}
app.get('/api/config', async () => {
  const report = await ingest(fixture(samples[0][0]))
  const evidence = await ingest(fixture(samples[0][1]))
  const c = extract(report)[0]
  return {
    model: process.env.DESK_MODEL || '',
    hosts: process.env.DESK_ONLINE === '1' ? hosts : [],
    preview: verify('preview', c, retrieve(c, passages([evidence]))),
    samples,
  }
})
app.get('/api/history', async () => history())
app.post('/api/audit', async (req) => {
  const { sample } = z.object({ sample: z.number().int().min(0).max(2).optional() }).parse(req.body)
  const data = input.parse(
    sample === undefined
      ? req.body
      : { report: fixture(samples[sample][0]), sources: [fixture(samples[sample][1])] },
  )
  if (data.url) {
    if (process.env.DESK_ONLINE !== '1' || data.sources.length >= 8)
      throw Error('Enable online retrieval and leave a source slot available.')
    data.sources.push(await publicSource(data.url))
  }
  const p = await parse(data)
  if (data.url) p.sources.at(-1)!.url = data.url
  if (sample === 1 || sample === 2)
    p.sources[0].url =
      'https://www2.census.gov/programs-surveys/decennial/2020/data/apportionment/apportionment-2020-table01.pdf'
  return { id: enqueue(p) }
})
const params = z.object({ id: z.uuid() })
function get(p: unknown) {
  const a = audit(params.parse(p).id)
  if (!a) throw Error('Audit no longer available.')
  return a
}
app.get('/api/audit/:id', async (req) => get(req.params))
app.post('/api/audit/:id', async (req) => {
  const { kind, slot } = z
    .object({
      kind: z.enum(['delete', 'cancel', 'resume', 'approved', 'rejected', 'reset']),
      slot: z.number().int().nonnegative().optional(),
    })
    .parse(req.body)
  action(params.parse(req.params).id, kind, slot)
  return { ok: true }
})
app.get('/api/events/:id', async (req, res) => {
  const { id } = params.parse(req.params)
  res.hijack()
  res.raw.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'X-Accel-Buffering': 'no',
  })
  let last = ''
  function send() {
    const r = one('SELECT status,stage,done,total,checkpoint,attempts FROM jobs WHERE id=?', id)
    const msg = JSON.stringify(r ?? { status: 'deleted' })
    if (last !== msg) res.raw.write('data: ' + msg + '\n\n')
    last = msg
    if (!r || !['running', 'queued'].includes(String(r.status))) res.raw.end()
  }
  const interval = setInterval(send, 240)
  res.raw.on('close', () => clearInterval(interval))
  send()
})
app.get('/api/export/:id/:format', async (req, res) => {
  const a = get(req.params)
  const { format } = z.object({ format: z.enum(['md', 'html', 'pdf', 'csv', 'json']) }).parse(req.params)
  if (a.status !== 'complete') throw Error('Finish the audit before exporting.')
  return res
    .type(formats[format])
    .header(
      'content-disposition',
      'attachment; filename="evidencedesk-' + a.id.slice(0, 8) + '.' + format + '"',
    )
    .send(await render(a, format))
})
if (existsSync('dist')) await app.register(staticFiles, { root: resolve('dist') })
console.log(await app.listen({ host: '127.0.0.1', port }))
