import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import type { Audit, Project, Summary, EventRow, Finding, Statement } from './types.ts'
export const dir = process.env.DESK_DIR || '.data'
mkdirSync(dir, { recursive: true, mode: 0o700 })
export const db = new DatabaseSync(dir + '/local.sqlite', { timeout: 5000 })
db.exec(`
 PRAGMA journal_mode=WAL;
 PRAGMA synchronous=FULL;
 PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS jobs(
 id TEXT PRIMARY KEY,workflow TEXT UNIQUE,title TEXT,status TEXT,total INTEGER DEFAULT 0,done INTEGER DEFAULT 0,created TEXT,
 stage TEXT,attempts INTEGER DEFAULT 0,checkpoint TEXT,project TEXT,claims TEXT,summary TEXT,slot INTEGER DEFAULT -1,snapshot TEXT,owner TEXT,failures INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS events(job TEXT REFERENCES jobs ON DELETE CASCADE,at TEXT,label TEXT,detail TEXT);
 CREATE TABLE IF NOT EXISTS tools(job TEXT REFERENCES jobs ON DELETE CASCADE,slot INTEGER,name TEXT,data TEXT,PRIMARY KEY(job,slot,name));
 CREATE TABLE IF NOT EXISTS findings(job TEXT REFERENCES jobs ON DELETE CASCADE,slot INTEGER,data TEXT,decision TEXT,PRIMARY KEY(job,slot));
 CREATE TABLE IF NOT EXISTS spans(job TEXT REFERENCES jobs ON DELETE CASCADE,data TEXT);
`)
export const run = (sql: string, ...args: SQLInputValue[]) => db.prepare(sql).run(...args)
export const one = (sql: string, ...args: SQLInputValue[]) => db.prepare(sql).get(...args)
export const now = () => new Date().toISOString()
export function transaction<T>(fn: () => T, read = false) {
  db.exec(read ? 'BEGIN' : 'BEGIN IMMEDIATE')
  try {
    const out = fn()
    db.exec('COMMIT')
    return out
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
export function event(id: string, label: string, detail = '') {
  run('INSERT INTO events VALUES(?,?,?,?)', id, now(), label, detail)
  run('UPDATE jobs SET stage=? WHERE id=?', label, id)
}
export function enqueue(project: Project) {
  const id = randomUUID()
  transaction(() => {
    run(
      "INSERT INTO jobs(id,workflow,title,status,created,stage,project) VALUES(?,?,?,'queued',?,'Queued',?)",
      id,
      randomUUID(),
      project.report.name,
      now(),
      JSON.stringify(project),
    )
    event(id, 'Queued')
  })
  return id
}
export const cols = 'id,workflow,title,status,total,done,created,stage,attempts,checkpoint'
export function history() {
  return db.prepare('SELECT ' + cols + ' FROM jobs ORDER BY created DESC').all() as unknown as Summary[]
}
export function findings(id: string): Finding[] {
  return db
    .prepare('SELECT data,decision FROM findings WHERE job=? ORDER BY slot')
    .all(id)
    .map((x) => ({ ...JSON.parse(String(x.data)), decision: x.decision ?? undefined }))
}
export function audit(id: string): Audit | undefined {
  return transaction(() => {
    const row = one('SELECT ' + cols + ',project,claims,summary FROM jobs WHERE id=?', id)
    if (!row) return
    const { project, claims, summary, ...meta } = row
    return {
      ...meta,
      ...JSON.parse(String(project)),
      claims: claims ? (JSON.parse(String(claims)) as Statement[]) : [],
      summary: summary ? JSON.parse(String(summary)) : undefined,
      events: db
        .prepare('SELECT at,label,detail FROM events WHERE job=? ORDER BY rowid')
        .all(id) as unknown as EventRow[],
      findings: findings(id),
      trace: db
        .prepare('SELECT data FROM spans WHERE job=? ORDER BY rowid')
        .all(id)
        .map((x) => JSON.parse(String(x.data))),
    }
  }, true)
}
export function action(id: string, kind: string, slot?: number) {
  transaction(() => {
    const job = one('SELECT status FROM jobs WHERE id=?', id)
    if (!job) throw Error('Audit unavailable.')
    if (kind === 'delete') {
      run('DELETE FROM jobs WHERE id=?', id)
      return
    }
    if (kind === 'cancel' && ['running', 'queued'].includes(String(job.status))) {
      run("UPDATE jobs SET status='cancelled',owner=NULL WHERE id=?", id)
      event(id, 'Cancelled')
      return
    }
    if (kind === 'resume' && ['cancelled', 'failed'].includes(String(job.status))) {
      run("UPDATE jobs SET status='queued',failures=0 WHERE id=?", id)
      event(id, 'Queued for recovery')
      return
    }
    if (slot !== undefined && ['approved', 'rejected', 'reset'].includes(kind)) {
      const f = one('SELECT data FROM findings WHERE job=? AND slot=?', id, slot)
      if (f && JSON.parse(String(f.data)).correction) {
        run(
          'UPDATE findings SET decision=? WHERE job=? AND slot=?',
          kind === 'reset' ? null : kind,
          id,
          slot,
        )
        run('INSERT INTO events VALUES(?,?,?,?)', id, now(), 'Correction ' + kind, 'Claim ' + (slot + 1))
        return
      }
    }
    throw Error('Action unavailable for this audit.')
  })
}
