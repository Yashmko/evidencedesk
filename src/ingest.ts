import { createHash } from 'node:crypto'
import { parse } from 'csv-parse/sync'
import type { Source } from './types.ts'
export type Upload = { name: string; data: string }
export const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')
export function rows(text: string): { raw: string; record: string[] }[] {
  const data = parse(text, { raw: true, skip_empty_lines: true, max_record_size: 10000 }) as unknown as {
    record: string[]
    raw: string
  }[]
  if (data.length < 2 || data.length > 5001 || data[0].record.length > 40)
    throw Error('CSV needs headers and 1–5,000 rows (≤40 columns).')
  const names = data[0].record.map((x: string) => x.trim().toLowerCase())
  if (new Set(names).size !== names.length || names.includes('')) throw Error('Use unique CSV headers.')
  return data
}
async function pdf(buf: Buffer) {
  if (buf.subarray(0, 5).toString() !== '%PDF-') throw Error('Invalid PDF.')
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const task = getDocument({ data: new Uint8Array(buf), stopAtErrors: true, useSystemFonts: false })
  try {
    const doc = await task.promise
    if (doc.numPages > 100) throw Error('PDF exceeds 100 pages.')
    const pages = []
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i),
        content = await page.getTextContent()
      pages.push(content.items.map((t) => ('str' in t ? t.str + (t.hasEOL ? '\n' : '') : '')).join(''))
      page.cleanup()
    }
    return pages
  } finally {
    await task.destroy()
  }
}
export async function ingest({ name, data }: Upload, report = false): Promise<Source> {
  if (
    [...name].some((c) => c.charCodeAt(0) < 32) ||
    !/^[^/\\]{1,120}\.(txt|md|pdf|csv|docx)$/i.test(name) ||
    (report && /\.csv$/i.test(name))
  )
    throw Error('Use PDF, DOCX, TXT or MD for a report. CSV is evidence only.')
  const buf = Buffer.from(data, 'base64')
  if (buf.length > 3 * 1024 * 1024) throw Error('File exceeds 3 MiB.')
  let pages: string[]
  try {
    pages = /\.docx$/i.test(name)
      ? await (await import('./docx.ts')).docx(buf)
      : /\.pdf$/i.test(name)
        ? await pdf(buf)
        : [new TextDecoder('utf-8', { fatal: true }).decode(buf)]
    pages = pages.map((p) => p.replace(/\r\n?/g, '\n').normalize('NFC'))
    if (/\.csv$/i.test(name)) rows(pages[0])
  } catch {
    throw Error(
      'Could not read ' +
        name +
        '. Check UTF-8, DOCX, CSV column counts or unencrypted text PDF (≤100 pages).',
    )
  }
  const text = pages.join('\n')
  if (!text.trim() || text.includes('\0'))
    throw Error('Empty or binary document. Scanned pages need OCR first.')
  if (text.length > (report ? 60000 : 350000))
    throw Error('Document too long. Split into smaller files.')
  return { name, pages, sha256: hash(buf), retrieved: new Date().toISOString() }
}
