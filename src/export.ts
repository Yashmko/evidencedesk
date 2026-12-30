import PDFDocument from 'pdfkit'
import { existsSync } from 'node:fs'
import type { Audit, Finding } from './types.ts'
export function draft(a: Audit) {
  const pages = [...a.report.pages]
  for (const { claim: c, decision, correction } of [...a.findings].reverse()) {
    if (decision === 'approved' && correction) {
      const p = pages[c.page - 1]
      if (p.slice(c.start, c.end) !== c.text) throw Error('Draft offsets do not match.')
      pages[c.page - 1] = p.slice(0, c.start) + correction + p.slice(c.end)
    }
  }
  return pages.join('\n\n')
}
const escapeHTML = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function references(a: Audit, f: Finding) {
  return f.candidates
    .filter((p, i) => !p.reason || i === 0)
    .map((p) => {
      const d = a.sources[p.source]
      return (
        (p.role ? p.role + ' · ' : '') +
        '[' +
        (p.source + 1) +
        '] ' +
        d.name +
        (p.row
          ? ' row ' + p.row + (p.endRow ? '–' + p.endRow : '')
          : /\.pdf$/i.test(d.name)
            ? ' p. ' + p.page
            : ' offset ' + p.start) +
        ' · ' +
        p.text +
        (p.reason ? ' — ' + p.reason : '')
      )
    })
}
function blocks(a: Audit) {
  const out = [
    ['h1', 'EvidenceDesk'],
    ['h2', a.title],
    ['p', a.created + ' · ' + a.status + ' · ' + a.done + ' / ' + a.total + ' findings'],
    [
      'p',
      Object.entries(a.summary ?? {})
        .map(([k, v]) => k + ' ' + v)
        .join(' · '),
    ],
    [
      'p',
      'Approved edits ' +
        a.findings.filter((f) => f.decision === 'approved').length +
        ' · Unresolved issues ' +
        a.findings.filter((f) => f.verdict !== 'SUPPORTED' && !f.decision).length,
    ],
    [
      'p',
      'Limited to recognized numerical statements and supplied evidence. Check scope, rounding and source quality before publication.',
    ],
  ]
  for (const [i, f] of a.findings.entries()) {
    const c = f.calculation
    out.push(
      [
        'h2',
        i +
          1 +
          '   ' +
          f.verdict +
          (/\.pdf$/i.test(a.report.name) ? ' · p. ' + f.claim.page : ' · offset ' + f.claim.start),
      ],
      ['h3', f.claim.text],
      ...references(a, f).map((s) => ['blockquote', s]),
    )
    if (c) out.push(['code', c.expression + ' = ' + c.result + ' ' + c.unit])
    out.push(['p', f.explanation])
    if (f.correction) out.push(['strong', (f.decision ?? 'unresolved') + ' · ' + f.correction])
  }
  out.push(['h2', 'Source register'])
  for (const [i, s] of a.sources.entries())
    out.push([
      'p',
      '[' +
        (i + 1) +
        '] ' +
        s.name +
        ' · ' +
        s.retrieved +
        ' · SHA-256 ' +
        s.sha256 +
        ' ' +
        (s.url ?? ''),
    ])
  return out
}
export const formats = {
  json: 'application/json',
  html: 'text/html',
  csv: 'text/csv',
  md: 'text/markdown',
  pdf: 'application/pdf',
}
export async function render(a: Audit, format: keyof typeof formats) {
  if (format === 'md') return draft(a)
  if (format === 'json') return JSON.stringify({ ...a, draft: draft(a) }, null, 2)
  if (format === 'csv')
    return [
      [
        'ID',
        'Page',
        'Claim',
        'Verdict',
        'Explanation',
        'Evidence',
        'Formula',
        'Result',
        'Unit',
        'Correction',
        'Decision',
      ],
      ...a.findings.map((f) => [
        f.id,
        f.claim.page,
        f.claim.text,
        f.verdict,
        f.explanation,
        references(a, f).join('\n'),
        f.calculation?.expression,
        f.calculation?.result,
        f.calculation?.unit,
        f.correction,
        f.decision,
      ]),
    ]
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v ?? '')
                .replace(/^([\s]*[=@+\-\t\r])/, "'$1")
                .replaceAll('"', '""') +
              '"',
          )
          .join(','),
      )
      .join('\r\n')
  if (format === 'html')
    return (
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>EvidenceDesk audit</title><style>body{font:17px/1.6 system-ui;color:#202824;background:#fafaf6;margin:5% auto;max-width:760px;padding:20px;overflow-wrap:anywhere}h1,h3{font:36px Georgia}h2{font-size:15px;border-top:1px solid #ccd5cf;padding-top:24px;color:#245b49}h3{font-size:24px}blockquote,code{margin:10px 0;display:block;white-space:pre-wrap;padding:14px;background:#e7ede8}</style>' +
      blocks(a)
        .map(([tag, s]) => '<' + tag + '>' + escapeHTML(s) + '</' + tag + '>')
        .join('')
    )
  const pdf = new PDFDocument({ size: 'A4', margin: 54, info: { Title: 'EvidenceDesk · ' + a.title } })
  const chunks: Buffer[] = []
  const promise = new Promise<Buffer>((resolve, reject) => {
    pdf.on('data', (x) => chunks.push(x))
    pdf.on('end', () => resolve(Buffer.concat(chunks)))
    pdf.on('error', reject)
  })
  const font = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    'C:/Windows/Fonts/arial.ttf',
    '/System/Library/Fonts/Supplemental/Arial.ttf',
  ].find((x) => existsSync(x))
  for (const [tag, s] of blocks(a)) {
    if (tag === 'h2' && pdf.y > 630) pdf.addPage()
    pdf
      .font(font || 'Helvetica')
      .fontSize(tag === 'h1' ? 29 : tag === 'h3' ? 15 : tag === 'h2' ? 13 : 10)
      .fillColor(['h2', 'strong', 'code'].includes(tag) ? '#245b49' : '#212923')
      .text(font ? s : s.replaceAll('−', '-'), { lineGap: 3, indent: tag === 'blockquote' ? 10 : 0 })
      .moveDown(0.6)
  }
  pdf.end()
  return promise
}
