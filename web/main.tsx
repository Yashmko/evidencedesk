import { createPortal } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { useEffect, useState, useRef, useCallback, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  History,
  Settings2,
  Upload,
  FileText,
  Paperclip,
  ChevronRight,
  LockKeyhole,
  Check,
  CheckCircle2,
  CircleHelp,
  TriangleAlert,
  Copy,
  Download,
  Trash2,
  X,
  BookOpen,
  Search,
  RotateCcw,
  FileSpreadsheet,
  ClipboardList,
  Plus,
  Pause,
  Play,
  Activity,
  Scale,
  Layers,
  CornerDownRight,
  Highlighter,
} from 'lucide-react'
import {
  statuses,
  type Audit,
  type Source,
  type Summary,
  type Finding,
  type Candidate,
  type Verdict,
} from '../src/types.ts'
import './style.css'
type Config = { hosts: string[]; samples: string[][]; preview: Finding; model: string }
const title = [
  'Verified',
  'Contradicted',
  'Insufficient evidence',
  'Conflicting evidence',
  'Needs human review',
]
const label = (v: Verdict) => title[statuses.indexOf(v)]
const tone = (v: Verdict) => 'tone' + statuses.indexOf(v)
const pending = (a: Summary) => ['queued', 'running'].includes(a.status)
const stamp = (s: string) =>
  new Date(s).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
async function api(path: string, body?: unknown) {
  const res = await fetch(
    '/api/' + path,
    body
      ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
      : {},
  )
  const json = await res.json()
  if (!res.ok) throw Error(json.error || 'Request failed.')
  return json
}
async function upload(file: File) {
  if (file.size > 3145728) throw Error('Each file must be 3 MiB or smaller.')
  return {
    name: file.name,
    data: await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result).split(',')[1])
      reader.onerror = () => reject(Error('Cannot read file.'))
      reader.readAsDataURL(file)
    }),
  }
}
function Modal({ name, close, children }: { name: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return createPortal(
    <dialog ref={ref} onCancel={close} aria-label={name}>
      <div className="between">
        <h2>{name}</h2>
        <button type="button" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>,
    document.body,
  )
}
function Illustration({ f, open }: { f: Finding; open: () => void }) {
  const p = f.candidates[0],
    calc = f.calculation!,
    q = f.claim.values[0]
  const [a, b] = p.values
  return (
    <aside className="illustration">
      <div className="stack">
        <div className="sheet">
          <div className="between">
            <span className="kicker">Evidence trace</span>
            <span className="folio">Fig. 01</span>
          </div>
          <div className="quote">
            {f.claim.text.slice(0, q.index)}
            <span className="wrong">{q.raw}</span>.
          </div>
          <div className="redline">
            <TriangleAlert /> {label(f.verdict)}
          </div>
          <div className="rule" />
          <div className="chart">
            <svg
              viewBox="0 0 330 120"
              role="img"
              aria-label={'Before ' + a.n + ' to after ' + b.n + ' ' + a.unit}
            >
              <defs>
                <pattern
                  id="hatch"
                  width="5"
                  height="5"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(32)"
                >
                  <path d="M0 0V5" stroke="#50816d" strokeWidth="1.2" />
                </pattern>
              </defs>
              {[36, 66, 96].map((y) => (
                <path key={y} d={'M0 ' + y + ' H330'} stroke="#d7ded6" strokeDasharray="3 4" />
              ))}
              <path d="M40 32 L286 45 V96 H40Z" fill="url(#hatch)" />
              <path d="M40 32 L286 45" stroke="#235841" strokeWidth="2" />
              <path d="M0 96H330" stroke="#99ad9f" />
              {[
                [40, 32],
                [286, 45],
              ].map(([x, y], i) => (
                <g key={x}>
                  <circle cx={x} cy={y} r="4" fill="#245B49" />
                  <text x={x} y={y - 12}>
                    {p.values[i].n} {p.values[i].unit}
                  </text>
                  <text x={x} y="115" fill="#59675d">
                    {i ? 'After' : 'Before'}
                  </text>
                </g>
              ))}
            </svg>
          </div>
          <div className="mathline">
            {calc.expression} <b>= {calc.rounded}%</b>
          </div>
          <div className="note">
            <CornerDownRight /> {f.correction}
          </div>
          <button type="button" className="traceLink" onClick={open}>
            Explore this example <ArrowUpRight />
          </button>
        </div>
      </div>
    </aside>
  )
}
type Launch = (data: unknown) => Promise<void>
function Home({
  config,
  launch,
  samples,
  model,
  busy,
}: {
  config: Config
  launch: Launch
  samples: () => void
  model: boolean
  busy: boolean
}) {
  const [paste, setPaste] = useState(false),
    [text, setText] = useState(''),
    [report, setReport] = useState<File>(),
    [url, setUrl] = useState(''),
    [link, setLink] = useState(false),
    [files, setFiles] = useState<File[]>([]),
    [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null),
    evidence = useRef<HTMLInputElement>(null)
  async function submit() {
    setError('')
    try {
      const main = paste ? new File([text], 'Pasted report.txt') : report
      if (!main || (paste && !text.trim())) throw Error('Add a report to begin.')
      if (files.length > 8 || files.reduce((n, f) => n + f.size, main.size) > 8400000)
        throw Error('Use up to 8 sources and 8 MB total.')
      await launch({
        url: link ? url.trim() : '',
        report: await upload(main),
        sources: await Promise.all(files.map(upload)),
        model,
      })
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <main className="home">
      <section className="intro">
        <h1>
          Every number should
          <br />
          have a <em>witness.</em>
        </h1>
        <p className="lede">Check numerical claims against their sources before you publish.</p>
        <div className="composer">
          <div className="tabs">
            <button type="button" aria-pressed={!paste} onClick={() => setPaste(false)}>
              <Upload />
              Upload report
            </button>
            <button type="button" aria-pressed={paste} onClick={() => setPaste(true)}>
              <FileText />
              Paste text
            </button>
          </div>
          <input
            hidden
            ref={input}
            type="file"
            accept=".pdf,.txt,.md,.docx"
            onChange={(e) => {
              setReport(e.target.files?.[0])
              e.target.value = ''
              setError('')
            }}
          />
          {paste ? (
            <textarea
              aria-label="Report text"
              placeholder="Paste your report here…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          ) : (
            <button
              type="button"
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                setReport(e.dataTransfer.files[0])
              }}
              onClick={() => input.current?.click()}
            >
              <FileText />
              <span>
                {report ? (
                  report.name
                ) : (
                  <>
                    Drop a report here or <u>browse files</u>
                  </>
                )}
              </span>
              <small>{report ? 'Choose a different report' : 'PDF, DOCX, TXT or MD · Up to 3 MB'}</small>
            </button>
          )}
          {files.length > 0 && (
            <div className="filelist">
              {files.map((f, i) => (
                <button
                  type="button"
                  key={f.name + i}
                  onClick={() => setFiles(files.filter((_, j) => j !== i))}
                >
                  {f.name}
                  <X />
                </button>
              ))}
            </div>
          )}
          <input
            ref={evidence}
            type="file"
            hidden
            multiple
            accept=".txt,.md,.pdf,.csv,.docx"
            onChange={(e) => {
              setFiles([...files, ...Array.from(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
          {config.hosts.length > 0 && (
            <div className="weboption">
              <button type="button" onClick={() => setLink(!link)}>
                {link ? 'Remove public link' : 'Add public link'}
              </button>
              {link && (
                <>
                  <small>
                    Verify report will fetch only this URL from {config.hosts.join(', ')}. No files are
                    sent.
                  </small>
                  <input
                    aria-label="Public source URL"
                    placeholder="https://…"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                  />
                </>
              )}
            </div>
          )}
          <div className="between composeFoot">
            <button type="button" onClick={() => evidence.current?.click()}>
              <Paperclip />
              Add evidence
            </button>
            <button type="button" className="primary" disabled={busy} onClick={submit}>
              {busy ? 'Reading files…' : 'Verify report'}
              <ArrowRight />
            </button>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="below between">
          <button type="button" onClick={samples}>
            <BookOpen />
            Try a sample
            <ChevronRight />
          </button>
          <small>
            <LockKeyhole />
            {model ? 'Local model ranking' : 'Local verification'}
          </small>
        </div>
      </section>
      <Illustration f={config.preview} open={() => launch({ sample: 0 })} />
    </main>
  )
}
function SourceView({ p, d }: { p: Candidate; d: Source }) {
  const page = d.pages[p.page - 1]
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'center' })
  }, [])
  return (
    <>
      <h3>
        {d.name} ·{' '}
        {p.row
          ? 'Row ' + p.row + (p.endRow ? '–' + p.endRow : '')
          : /\.pdf$/i.test(d.name)
            ? 'Page ' + p.page
            : 'Offset ' + p.start}
      </h3>
      {d.url && (
        <a href={d.url} target="_blank" rel="noreferrer">
          Original publication ↗
        </a>
      )}
      <pre className="source">
        {page.slice(0, p.start)}
        <mark ref={ref}>{p.text}</mark>
        {page.slice(p.end)}
      </pre>
      <small>Retrieved {stamp(d.retrieved)} · SHA-256</small>
      <code>{d.sha256}</code>
    </>
  )
}
function Inspector({ a, i, act }: { a: Audit; i: number; act: (kind: string, slot?: number) => void }) {
  const f = a.findings[i],
    [pass, setPass] = useState<Candidate>(),
    [copied, setCopied] = useState('')
  if (!f) return <p>Awaiting a saved finding for this claim.</p>
  const calc = f.calculation
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        [
          f.claim.text,
          f.verdict,
          f.explanation,
          ...f.candidates
            .filter((p, j) => !p.reason || j === 0)
            .map((p) => a.sources[p.source].name + ' · ' + p.text),
          calc?.expression,
          calc?.result,
          f.correction,
        ]
          .filter(Boolean)
          .join('\n'),
      )
      setCopied('Copied')
    } catch {
      setCopied('Copy unavailable')
    }
  }
  return (
    <section className="inspector">
      <div className="between">
        <span className="kicker">Evidence trace · {String(i + 1).padStart(2, '0')}</span>
        <button type="button" aria-label="Copy finding" onClick={copy}>
          <Copy />
          {copied}
        </button>
      </div>
      <h3>{f.claim.text}</h3>
      <div className={'verdict ' + tone(f.verdict)}>
        {f.verdict === statuses[0] ? <CheckCircle2 /> : <TriangleAlert />}
        {label(f.verdict)}
      </div>
      <p>{f.explanation}</p>
      {f.candidates
        .filter((p, j) => !p.reason || j === 0)
        .map((p) => (
          <div className="citation" key={p.source + '-' + p.page + '-' + p.start}>
            <div className="between">
              <small>
                <FileSpreadsheet />
                {p.role && (p.role === 'baseline' ? 'Baseline · ' : 'Comparison · ')}
                {a.sources[p.source].name} ·{' '}
                {p.row
                  ? 'Row ' + p.row + (p.endRow ? '–' + p.endRow : '')
                  : /\.pdf$/i.test(a.sources[p.source].name)
                    ? 'p. ' + p.page
                    : 'Offset ' + p.start}
              </small>
              <button type="button" onClick={() => setPass(p)}>
                View evidence
                <ArrowUpRight />
              </button>
            </div>
            {p.fields ? (
              <div className="fields">
                {Object.entries(p.fields).map(([k, v]) => (
                  <div key={k}>
                    <small>{k}</small>
                    {v}
                  </div>
                ))}
              </div>
            ) : (
              <blockquote>{p.text}</blockquote>
            )}
          </div>
        ))}
      {calc && (
        <div className="calc">
          <span className="kicker">Calculation</span>
          <code>
            {calc.expression} ={' '}
            <b>
              {calc.rounded}
              {calc.unit === '%' ? '' : ' '}
              {calc.unit}
            </b>
          </code>
        </div>
      )}
      {f.correction && (
        <div className="edit">
          <span className="kicker">Suggested correction</span>
          <h3>{f.correction}</h3>
          {f.decision ? (
            <div className="between">
              <strong>Correction {f.decision}</strong>
              <button type="button" onClick={() => act('reset', i)}>
                <RotateCcw />
                Undo
              </button>
            </div>
          ) : (
            <div className="actions">
              <button type="button" className="primary" onClick={() => act('approved', i)}>
                <Check />
                Approve correction
              </button>
              <button type="button" onClick={() => act('rejected', i)}>
                <X />
                Reject
              </button>
            </div>
          )}
        </div>
      )}
      {pass && (
        <Modal name="Source passage" close={() => setPass(undefined)}>
          <SourceView p={pass} d={a.sources[pass.source]} />
        </Modal>
      )}
    </section>
  )
}
function Manuscript({
  a,
  selected,
  select,
}: {
  a: Audit
  selected: number
  select: (i: number) => void
}) {
  return (
    <div className="manuscript">
      <small className="tip">Select a highlight to see the evidence trace.</small>
      {a.report.pages.map((text, page) => {
        let at = 0
        const parts: ReactNode[] = []
        a.claims.forEach((c, i) => {
          if (c.page !== page + 1) return
          parts.push(
            text.slice(at, c.start),
            <button
              type="button"
              key={c.start}
              aria-current={selected === i}
              className={a.findings[i] ? tone(a.findings[i].verdict) : ''}
              onClick={() => select(i)}
            >
              {c.text}
            </button>,
          )
          at = c.end
        })
        return (
          <article key={a.report.sha256 + page}>
            <small>{/\.pdf$/i.test(a.report.name) ? 'PAGE ' + (page + 1) : 'REPORT TEXT'}</small>
            {parts}
            {text.slice(at)}
          </article>
        )
      })}
    </div>
  )
}
function AuditView({ a, act }: { a: Audit; act: (kind: string, slot?: number) => void }) {
  const [selected, setSelected] = useState(0),
    [filter, setFilter] = useState('All claims'),
    [exporting, setExporting] = useState(false),
    [report, setReport] = useState(true),
    [mobile, setMobile] = useState(false)
  const complete = a.status === 'complete',
    count = a.done - a.findings.filter((f) => f.verdict === 'SUPPORTED').length
  const list = a.findings
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => filter === 'All claims' || label(f.verdict) === filter)
  const index = list.some((x) => x.i === selected) || report ? selected : (list[0]?.i ?? 0)
  function select(i: number) {
    setSelected(i)
    setMobile(true)
  }
  const counts = statuses.map((v) => a.findings.filter((f) => f.verdict === v).length)
  return (
    <main className="review">
      <div className="between">
        <small>
          <FileText />
          {a.title}
        </small>
        <small>
          {a.model
            ? a.events.some((e) => e.label === 'Local model ranked candidates')
              ? 'Local model · Ranked'
              : a.events.some((e) => e.label === 'Model unavailable')
                ? 'Deterministic · Fallback'
                : 'Local model · Optional'
            : 'Deterministic · Local'}
        </small>
      </div>
      <div className="between heading">
        <h2>
          {complete
            ? count
              ? count + ' claim' + (count === 1 ? ' needs' : 's need') + ' your attention.'
              : 'All ' + a.total + ' claims verified.'
            : a.stage}
        </h2>
        {complete ? (
          <button type="button" className="primary" onClick={() => setExporting(true)}>
            <Download />
            Final audit
          </button>
        ) : pending(a) ? (
          <button type="button" onClick={() => act('cancel')}>
            <Pause />
            Cancel
          </button>
        ) : (
          <button type="button" onClick={() => act('resume')}>
            <Play />
            Resume
          </button>
        )}
      </div>
      <div className="bar">
        {complete ? (
          counts.map((n, i) => (
            <div
              key={statuses[i]}
              className={tone(statuses[i])}
              style={{ width: (n / a.total) * 100 + '%' }}
            />
          ))
        ) : (
          <div className="tone0" style={{ width: (a.done / (a.total || 1)) * 100 + '%' }} />
        )}
      </div>
      <div className="summary between">
        <div className="actions">
          {complete ? (
            counts.map(
              (n, i) =>
                n > 0 && (
                  <span key={statuses[i]} className={tone(statuses[i])}>
                    ● {n} {title[i]}
                  </span>
                ),
            )
          ) : (
            <strong>
              {a.done} / {a.total || '…'} claims checked
            </strong>
          )}
        </div>
        <details>
          <summary>Execution timeline</summary>
          <div className="timeline">
            <strong>
              Omega · {a.attempts > 1 ? 'Resumed' : 'Run'} {a.attempts}
            </strong>
            <small>Last checkpoint · {a.checkpoint ? stamp(a.checkpoint) : 'Pending'}</small>
            {a.events
              .slice()
              .reverse()
              .map((e, i) => (
                <p key={e.at + e.label + i}>
                  {new Date(e.at).toLocaleTimeString()} · {e.label} {e.detail}
                </p>
              ))}
          </div>
        </details>
      </div>
      {a.status === 'failed' && <p role="alert">{a.events.at(-1)?.detail}</p>}
      <div className={'panes ' + (mobile ? 'showTrace' : '')}>
        <section className="paper">
          <div className="tabs">
            <button type="button" aria-pressed={report} onClick={() => setReport(true)}>
              <FileText />
              Original report
            </button>
            <button type="button" aria-pressed={!report} onClick={() => setReport(false)}>
              <ClipboardList />
              Findings ({a.done})
            </button>
          </div>
          {report ? (
            <Manuscript a={a} selected={index} select={select} />
          ) : (
            <>
              <select
                aria-label="Filter findings"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                {['All claims', ...title].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              {!list.length && <p>No findings in this group.</p>}
              {list.map(({ f, i }) => (
                <button
                  type="button"
                  key={f.id}
                  aria-current={index === i}
                  className="row"
                  onClick={() => select(i)}
                >
                  <small className={tone(f.verdict)}>
                    {i + 1} · {label(f.verdict)} {f.decision}
                  </small>
                  {f.claim.text}
                </button>
              ))}
            </>
          )}
        </section>
        <div className="tracepane">
          <button type="button" className="back" onClick={() => setMobile(false)}>
            <ArrowLeft />
            Back to report & findings
          </button>
          {!report && !list.length && a.findings.length ? (
            <div className="waiting">
              <h3>No matching findings</h3>
              <p>Choose a different group to inspect the evidence.</p>
            </div>
          ) : a.findings[index] ? (
            <Inspector key={index} a={a} i={index} act={act} />
          ) : (
            <div className="waiting">
              <Activity />
              <h3>{a.stage}</h3>
              <p>Saved findings appear here. Reopen this audit from History at any time.</p>
            </div>
          )}
        </div>
      </div>
      {exporting && (
        <Modal name="Final audit" close={() => setExporting(false)}>
          <p>
            {a.done} reviewed · {a.findings.filter((f) => f.decision === 'approved').length} approved
            edits · {a.findings.filter((f) => !f.decision && f.verdict !== 'SUPPORTED').length}{' '}
            unresolved issues
          </p>
          {a.findings
            .filter((f) => f.decision === 'approved')
            .map((f) => (
              <blockquote key={f.id}>{f.correction}</blockquote>
            ))}
          {Object.entries({
            pdf: 'PDF audit',
            html: 'Standalone evidence report',
            json: 'Complete JSON with sources',
            csv: 'CSV claim ledger',
            md: 'Draft with approved edits only',
          }).map(([ext, desc]) => (
            <a className="download" key={ext} href={'/api/export/' + a.id + '/' + ext} download>
              <Download />
              {desc}
              <small>{ext.toUpperCase()}</small>
            </a>
          ))}
          <h3>Bibliography</h3>
          {a.sources.map((s, i) => (
            <p key={s.sha256 + i}>
              [{i + 1}] {s.name} · {stamp(s.retrieved)}
            </p>
          ))}
          {!a.sources.length && <p>No evidence files supplied.</p>}
        </Modal>
      )}
    </main>
  )
}
function App() {
  const [config, setConfig] = useState<Config>(),
    [modal, setModal] = useState(''),
    [a, setAudit] = useState<Audit>(),
    [history, setHistory] = useState<Summary[]>([]),
    [query, setQuery] = useState(''),
    [model, setModel] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [id, setId] = useState(location.hash.slice(1))
  const close = () => setModal('')
  const fail = useCallback((e: Error) => setError(e.message), [])
  const open = useCallback((id = '') => {
    location.hash = id
    setModal('')
    setError('')
    window.scrollTo(0, 0)
  }, [])
  useEffect(() => {
    api('config').then(setConfig).catch(fail)
    window.onhashchange = () => {
      setId(location.hash.slice(1))
      setAudit(undefined)
    }
    return () => {
      window.onhashchange = null
    }
  }, [fail])
  useEffect(() => {
    if (!id) return
    let live = true,
      seq = 0
    const stream = new EventSource('/api/events/' + id)
    stream.onmessage = (e) => {
      const state = JSON.parse(e.data)
      if (!['queued', 'running'].includes(state.status)) stream.close()
      if (state.status === 'deleted') {
        open()
        return
      }
      const n = ++seq
      api('audit/' + id)
        .then((v) => {
          if (live && n === seq) setAudit(v)
        })
        .catch(fail)
    }
    stream.onerror = () => setError('Reconnecting to local server…')
    stream.onopen = () => setError('')
    return () => {
      live = false
      stream.close()
    }
  }, [id, fail, open])
  async function launch(data: unknown) {
    setBusy(true)
    setError('')
    close()
    try {
      open((await api('audit', data)).id)
    } catch (e) {
      fail(e as Error)
    } finally {
      setBusy(false)
    }
  }
  async function act(kind: string, slot?: number, target = id) {
    try {
      if (kind === 'delete' && !confirm('Delete this audit, its decisions and stored files?')) return
      await api('audit/' + target, { kind, slot })
      if (kind === 'delete') {
        setHistory(await api('history'))
        if (target === id) open()
      } else if (kind === 'resume') {
        location.reload()
      } else setAudit(await api('audit/' + target))
    } catch (e) {
      fail(e as Error)
    }
  }
  return (
    <>
      <header>
        <div className="nav between">
          <button type="button" className="brand" onClick={() => open()}>
            <svg viewBox="0 0 34 34" aria-hidden="true">
              <path d="M2 6 18 1v7L2 13zm0 10 22-7v7L2 23zm0 10 29-9v7L2 33z" />
            </svg>
            EvidenceDesk
          </button>
          <nav>
            {id && (
              <button type="button" onClick={() => open()} aria-label="New audit">
                <Plus />
                <span>New audit</span>
              </button>
            )}
            <button
              type="button"
              aria-label="History"
              onClick={() =>
                api('history')
                  .then((h) => {
                    setHistory(h)
                    setModal('History')
                  })
                  .catch(fail)
              }
            >
              <History />
              <span>History</span>
            </button>
            <button type="button" aria-label="How it works" onClick={() => setModal('How it works')}>
              <CircleHelp />
              <span>How it works</span>
            </button>
            <button
              type="button"
              aria-label="Settings"
              title="Settings"
              onClick={() => setModal('Settings')}
            >
              <Settings2 />
            </button>
          </nav>
        </div>
      </header>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!config ? (
        <p className="loading">Opening workspace…</p>
      ) : id ? (
        a ? (
          <AuditView key={id} a={a} act={act} />
        ) : (
          <p className="loading">Opening audit…</p>
        )
      ) : (
        <Home
          config={config}
          model={model}
          busy={busy}
          launch={launch}
          samples={() => setModal('Try a sample')}
        />
      )}
      {modal && (
        <Modal name={modal} close={close}>
          {modal === 'Try a sample' &&
            ['Performance report', 'A citation from another year', 'Fifty states · recovery drill'].map(
              (name, i) => (
                <button type="button" key={name} className="row" onClick={() => launch({ sample: i })}>
                  {name}
                  <small>
                    {config?.samples[i].join(' + ')} · {i ? 'US Census Bureau' : 'Synthetic sample'}{' '}
                    <ArrowRight />
                  </small>
                </button>
              ),
            )}
          {modal === 'History' && (
            <>
              <label>
                <Search />
                <input
                  placeholder="Search audits"
                  aria-label="Search audits"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              {!history.length && <p>Your local audits will appear here.</p>}
              {history
                .filter((h) => h.title.toLowerCase().includes(query.toLowerCase()))
                .map((h) => (
                  <div key={h.id} className="between">
                    <button type="button" className="row" onClick={() => open(h.id)}>
                      {h.title}
                      <small>
                        {stamp(h.created)} · {h.status} · {h.done}/{h.total}
                      </small>
                    </button>
                    <button
                      type="button"
                      aria-label={'Delete ' + h.title}
                      onClick={() => act('delete', undefined, h.id)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
            </>
          )}
          {modal === 'Settings' && (
            <>
              <h3>Verification mode</h3>
              <p>
                Deterministic arithmetic and local source checks. Files stay in this installation until
                you delete the audit.
              </p>
              <label>
                <input
                  type="checkbox"
                  disabled={!config?.model}
                  checked={model}
                  onChange={(e) => setModel(e.target.checked)}
                />{' '}
                Rank matching passages with local llama.cpp
              </label>
              <p>
                {config?.model || 'No local model configured.'} This optional setting applies to your
                next uploads in this session. Samples always use deterministic mode.
              </p>
            </>
          )}
          {modal === 'How it works' &&
            [
              [
                Highlighter,
                'Add a report',
                'Use English text or a text PDF. One numerical statement per sentence works best.',
              ],
              [
                Layers,
                'Attach sources',
                'Supply text, PDF or CSV evidence. Use metric, year, value, unit or metric, before, after, unit columns. Match the report’s wording.',
              ],
              [
                Scale,
                'Inspect each finding',
                'Omega runs the checks locally. Missing support stays unresolved. Review scopes, source quality and rounding before approving edits.',
              ],
              [
                Check,
                'Export a draft',
                'Only approved edits change the exported text. The original stays intact.',
              ],
            ].map(([Icon, h, p]) => {
              const I = Icon as typeof Check
              return (
                <section key={String(h)}>
                  <h3>
                    <I /> {String(h)}
                  </h3>
                  <p>{String(p)}</p>
                </section>
              )
            })}
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
