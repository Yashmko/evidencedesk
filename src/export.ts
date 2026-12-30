import PDFDocument from 'pdfkit'
import { existsSync } from 'node:fs'
import type { Audit, Finding } from './types.ts'
import { equation } from './presentation.ts'
import { rows } from './ingest.ts'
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
function citations(a: Audit) {
  const headers = a.sources.map((d) =>
    /\.csv$/i.test(d.name) ? rows(d.pages[0])[0].raw.trimEnd() : undefined,
  )
  return (f: Finding) => references(a, f, headers)
}
function references(a: Audit, f: Finding, headers: (string | undefined)[]) {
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
        '\n' +
        (headers[p.source] ? headers[p.source] + '\n' : '') +
        p.text +
        (p.reason ? ' — ' + p.reason : '')
      )
    })
}
function blocks(a: Audit) {
  const cite = citations(a)
  const approved = a.findings.filter((f) => f.decision === 'approved').length
  const unresolved = a.findings.filter((f) => f.verdict !== 'SUPPORTED' && !f.decision).length
  const rejected = a.findings.filter((f) => f.decision === 'rejected').length
  const out = [
    ['h1', a.title],
    [
      'small',
      a.created.slice(0, 16).replace('T', ' ') +
        ' UTC   /   ' +
        a.done +
        (a.done === 1 ? ' claim reviewed' : ' claims reviewed'),
    ],
    [
      'p',
      Object.entries(a.summary ?? {})
        .filter(([, v]) => v)
        .map(([k, v]) => v + ' ' + k.toLowerCase())
        .join('   ·   '),
    ],
    ['p', approved + ' approved   ·   ' + rejected + ' rejected   ·   ' + unresolved + ' unresolved'],
    [
      'small',
      'This audit covers recognized numerical statements and the supplied evidence. Review context, rounding and source quality before publication.',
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
      ...cite(f).map((s) => ['blockquote', s]),
    )
    if (c) out.push(['code', equation(c)])
    out.push(['p', f.explanation])
    if (f.correction)
      out.push(
        ['small', 'CORRECTION   /   ' + (f.decision ?? 'unresolved').toUpperCase()],
        ['strong', f.correction],
      )
  }
  out.push(['h2', 'Source register'])
  if (!a.sources.length) out.push(['p', 'No supporting documents supplied.'])
  for (const [i, s] of a.sources.entries())
    out.push([
      'small',
      '[' +
        (i + 1) +
        '] ' +
        s.name +
        ' · ' +
        s.retrieved +
        '\nSHA-256 ' +
        s.sha256 +
        (s.url ? '\n' + s.url : ''),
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
  if (format === 'csv') {
    const cite = citations(a)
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
        cite(f).join('\n'),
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
  }
  if (format === 'html') return standalone(a)
  return reportPDF(a)
}
function standalone(a: Audit) {
  const body = blocks(a)
    .map(([tag, text]) => {
      const issue = tag === 'h2' && text.includes('CONTRADICTED')
      return '<' + tag + (issue ? ' class="issue"' : '') + '>' + escapeHTML(text) + '</' + tag + '>'
    })
    .join('\n')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>EvidenceDesk · ${escapeHTML(a.title)}</title>
<style>
*{box-sizing:border-box}
body{margin:0 auto;padding:3rem clamp(18px,6vw,64px);max-width:56rem;font:16px/1.55 system-ui,sans-serif;color:#202824;background:#f9f9f6;overflow-wrap:anywhere}
header,footer{display:flex;justify-content:space-between;flex-wrap:wrap;align-items:center;gap:12px;color:#245b49}
header{border-bottom:2px solid #245b49;padding:0 0 12px;font:bold 25px Georgia,serif}
header span,footer,h2,small{font:13px/1.5 system-ui,sans-serif;letter-spacing:.035em}
footer,h2{border-top:1px solid #cdd6cf;padding-top:1.3rem;margin:2rem 0 .7rem;color:#245b49}
h1,h3,strong{font:normal clamp(27px,5vw,40px)/1.18 Georgia,serif;margin:1rem 0}
h2{font-weight:650;color:#245b49;break-after:avoid}
.issue{color:#a23629}
h3,strong{font-size:1.45rem}
strong{display:block;color:#1a513d;margin-top:4px}
small{display:block;color:#52605a;margin:.6rem 0;white-space:pre-wrap}
p{margin:.6rem 0}
blockquote,code{margin:1rem 0;display:block;white-space:pre-wrap;font:14px/1.65 ui-monospace,monospace;padding:1rem;break-inside:avoid}
blockquote{background:#fff;border:1px solid #dbe1da;border-left:3px solid #97b4a3}
code{background:#e7f0e8;color:#184935;font-size:1rem}
@media print{body{background:white;padding:0}h3,small{break-after:avoid}code{border:1px solid #ccc}}
</style></head><body><header>EvidenceDesk<span>NUMERICAL AUDIT</span></header>
<main>${body}</main><footer>EvidenceDesk · ${escapeHTML(a.id)}</footer></body></html>`
}

async function reportPDF(a: Audit) {
  const pdf = new PDFDocument({
    size: 'A4',
    margins: { top: 88, left: 54, right: 54, bottom: 74 },
    info: { Title: 'EvidenceDesk · ' + a.title },
  })
  const chunks: Buffer[] = []
  const promise = new Promise<Buffer>((resolve, reject) => {
    pdf.on('data', (x) => chunks.push(x))
    pdf.on('end', () => resolve(Buffer.concat(chunks)))
    pdf.on('error', reject)
  })
  const available = (paths: string[], fallback: string) => paths.find((x) => existsSync(x)) || fallback
  const sans = available(
    [
      '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
      'C:/Windows/Fonts/arial.ttf',
      '/System/Library/Fonts/Supplemental/Arial.ttf',
    ],
    'Helvetica',
  )
  const serif = available(
    [
      '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',
      'C:/Windows/Fonts/georgia.ttf',
      '/System/Library/Fonts/Supplemental/Georgia.ttf',
    ],
    sans,
  )
  const mono = available(
    [
      '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
      'C:/Windows/Fonts/consola.ttf',
      '/System/Library/Fonts/Supplemental/Courier New.ttf',
    ],
    sans,
  )
  const green = '#205942',
    ink = '#17241e',
    faint = '#505f57',
    line = '#ced8cf'
  const left = 54,
    right = pdf.page.width - 54,
    width = right - left
  let pageNo = 0
  function rule(y: number, color = line) {
    pdf.moveTo(left, y).lineTo(right, y).lineWidth(0.7).stroke(color)
  }
  function paper() {
    const y = pdf.page.height - 51
    pageNo++
    pdf.save()
    for (let i = 0; i < 3; i++) {
      const top = 50 - i * 5
      const edge = left + 15 - i * 3
      pdf.polygon([left, top], [edge, top - 4], [edge, top - 1], [left, top + 3]).fill(green)
    }
    pdf
      .fillColor(ink)
      .font(serif)
      .fontSize(17)
      .text('EvidenceDesk', left + 21, 33, { lineBreak: false })
    pdf
      .font(mono)
      .fontSize(9)
      .fillColor(green)
      .text('NUMERICAL AUDIT', right - 82, 40, { lineBreak: false })
    rule(65, green)
    rule(y)
    pdf
      .fillColor(faint)
      .fontSize(8)
      .text('AUDIT  /  ' + a.id, left, y + 11, { lineBreak: false })
      .text('PAGE  ' + String(pageNo).padStart(2, '0'), right - 45, y + 11, { lineBreak: false })
    pdf.restore()
    pdf.x = left
    pdf.y = 88
  }
  pdf.on('pageAdded', paper)
  paper()
  const styles: Record<string, [string, number, string, number]> = {
    h1: [serif, 26, ink, 4],
    h2: [mono, 10, green, 10],
    h3: [serif, 16, ink, 12],
    p: [sans, 10.5, ink, 9],
    small: [sans, 8.6, faint, 9],
    strong: [serif, 14, green, 11],
    code: [mono, 11, green, 11],
    blockquote: [mono, 9, faint, 11],
  }
  for (const [tag, content] of blocks(a)) {
    const [font, size, color, after] = styles[tag]
    const text =
      font === 'Helvetica'
        ? content.replaceAll('−', '-').replaceAll('≈', '~').replaceAll('→', '->')
        : content
    const pad = tag === 'blockquote' || tag === 'code' ? 11 : 0
    const options = { width: width - pad * 2, lineGap: 3 }
    const height = pdf.font(font).fontSize(size).heightOfString(text, options) + 2 * pad
    const space =
      tag === 'h2' ? 175 : height + (tag === 'small' && text.startsWith('CORRECTION') ? 50 : 0)
    if (pdf.y + space > pdf.page.height - 74 && pdf.y > 88) pdf.addPage()
    if (tag === 'h2') {
      rule(pdf.y + 6)
      pdf.y += 21
    }
    if (pad && height < pdf.page.height - 162) {
      pdf.rect(left, pdf.y, width, height).fill(tag === 'code' ? '#e9f2eb' : '#f6f7f4')
      pdf.rect(left, pdf.y, 2, height).fill(tag === 'code' ? green : '#9bb5a6')
    }
    const tone = tag === 'h2' && text.includes('CONTRADICTED') ? '#a23629' : color
    pdf
      .font(font)
      .fontSize(size)
      .fillColor(tone)
      .text(text, left + pad, pdf.y + pad, options)
    pdf.y += pad + after
  }
  pdf.end()
  return promise
}
