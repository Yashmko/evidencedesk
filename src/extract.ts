import { rows } from './ingest.ts'
import type { Quantity, Statement, Source, Passage } from './types.ts'
const units: Record<string, string> = {
  percent: '%',
  percentage: '%',
  pp: 'pp',
  'percentage point': 'pp',
  'percentage points': 'pp',
  milliseconds: 'ms',
  millisecond: 'ms',
  seconds: 's',
  second: 's',
  sec: 's',
  minutes: 'min',
  hours: 'h',
  days: 'day',
  meters: 'm',
  metres: 'm',
  kilometers: 'km',
  kilometres: 'km',
  grams: 'g',
  kilograms: 'kg',
  usd: '$',
  eur: '€',
  gbp: '£',
  dollars: '$',
  million: 'million',
  billion: 'billion',
}
export function unit(s: string) {
  return Object.hasOwn(units, s.toLowerCase()) ? units[s.toLowerCase()] : s.toLowerCase()
}
const num =
  /(?<![\p{L}\d_])([+−-]?[$€£₹]|(?:usd|eur|gbp)(?=\s|\d))?\s{0,5}([+−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?:\s*(%|(?:percentage points?|percent|pp|milliseconds?|seconds?|sec|minutes|hours|days|met(?:er|re)s|kilomet(?:er|re)s|grams|kilograms|dollars|usd|gbp|eur|ms|min|s|h|kg|g|km|cm|mm|m|mb|gb|kwh|kw|w|°c|°f)\b))?/giu
const year = /^(19|20)\d\d$/
const ignore = new Set(
  'a an the was has were of is are had have at for in to from with by on as its their and reported reports recorded number value metric data showed shows stood reached about around approximately roughly estimated nearly measured than between increased decreased improved declined grew fell went down up rose dropped reduced higher lower more less fewer increase decrease growth change difference ratio times compared versus vs according during units unit'.split(
    ' ',
  ),
)
const down = /\b(decreas\w*|fell|reduc\w*|declin\w*|dropped|down|lower|less|fewer)\b/i,
  up = /\b(increas\w*|grew|rose|up|higher|more|growth)\b/i
const magnitude = /\b(million|billion|thousand|trillion)\b/i
export function statement(text: string, page = 1, start = 0, force = false): Statement {
  const values: Quantity[] = [],
    years: string[] = []
  const masked = text
    .replace(/\[\d+\]/g, (x) => ' '.repeat(x.length))
    .replace(/(\d)\s*[-–—]\s*(?=\d)/g, (x) => x[0] + ' '.repeat(x.length - 1))
  const rest = masked.replace(num, (whole, prefix, n, suffix, index) => {
    const raw = whole.trim()
    prefix ??= ''
    const sign = /^[−-]/.test(prefix) ? '-' : ''
    const currency = prefix.replace(/^[+−-]/, '')
    const prior = masked.slice(0, index + whole.indexOf(raw)).trim()
    if (
      !force &&
      !prefix &&
      !suffix &&
      year.test(n) &&
      ((!prior &&
        (!/^[ ]+[a-z]+[.?!]?$/i.test(masked.slice(index + whole.length)) ||
          /\b(?:is|was|had)\b/i.test(text))) ||
        /\b(in|for|during|year|by|since|from|between|to|of|and|as of|fy)$/i.test(prior) ||
        /^[,:(]/.test(masked.slice(index + whole.length)))
    )
      years.push(n)
    else
      values.push({
        raw,
        n: sign + n.replaceAll(',', '').replace('−', '-'),
        unit: unit(currency || suffix || ''),
        index: index + whole.indexOf(raw),
      })
    return ' '
  })
  // Keep phase qualifiers on standalone values so "before" cannot prove "after".
  const endpoints = values.length === 2 && /\bbefore\b/i.test(text) && /\bafter\b/i.test(text)
  const context = endpoints ? rest.replace(/\b(before|after)\b/gi, ' ') : rest
  const terms = [
    ...new Set(
      (
        context
          .toLowerCase()
          .replace(/\b(?:[a-z]\.){2,}/g, (x) => x.replaceAll('.', ''))
          .replace(/\bresponse (?:time|latency)\b/g, 'latency')
          .match(/[\p{L}][\p{L}\d-]*/gu) ?? []
      )
        .filter((w) => !ignore.has(w))
        .map((w) => (w.length > 2 && !w.endsWith('ss') ? w.replace(/s$/, '') : w)),
    ),
  ]
  const dir =
    down.test(text) || (/\bimproved\b/i.test(text) && terms.includes('latency'))
      ? 'decrease'
      : up.test(text)
        ? 'increase'
        : ''
  if (
    values.length === 3 &&
    /\bfrom\b/i.test(text) &&
    ['%', 'pp'].includes(values[0].unit) &&
    values[0].index < text.search(/\bfrom\b/i)
  )
    values.push(values.shift()!)
  const op = operation(text, values, dir, endpoints)
  return {
    text,
    page,
    start,
    end: start + text.length,
    values,
    years,
    terms,
    op,
    scope: { context: terms.join(' '), period: years.join('–') },
  }
}
function operation(text: string, values: Quantity[], dir: string, endpoints: boolean) {
  const u = values.at(-1)?.unit
  if (
    magnitude.test(text) ||
    (down.test(text) && up.test(text)) ||
    (/\bimproved\b/i.test(text) && !dir) ||
    /\d[eE][+-]?\d|\d\s*\/\s*\d|[<>≤≥]|(?:^|\s)\.\d|\d\s*[–-]\s*[-−]\d|\(\s*[$€£₹]\d/.test(text) ||
    /\b(not|no|never|under|over|at least|at most|forecast|projected|may|could|greater than)\b/i.test(
      text,
    ) ||
    /\b(decreased|increased|fell|rose) to\b|\d\s*%?\s*(?:vs\.?|versus)\b/i.test(text) ||
    /\b(?:more|less|fewer|higher|lower) than\s*[$€£₹]?\d/i.test(text) ||
    /[$€£₹]\s*[-+−]?[\d,.]+\s*%/.test(text) ||
    /[-+−][$€£₹]\s*[+−-]/.test(text)
  )
    return 'review'
  if (/\bratio\b|\d\s*:\s*\d|\btimes\b/i.test(text)) return 'ratio'
  if (values.length === 2 && (endpoints || /\bfrom\b/i.test(text))) return 'pair'
  if (u === 'pp') return dir ? dir + ' points' : 'review'
  if (dir && u === '%') return dir + ' percent'
  if (values.length === 2 && /\bbetween\b|\d\s*[-–—]\s*\d|\bto\b/i.test(text) && !dir) return 'range'
  if (values.length === 2 && dir) return 'pair'
  if (dir) return dir + ' absolute'
  return values.length === 1 ? 'value' : 'review'
}

function sentences(doc: Source, split: boolean) {
  const found: Statement[] = []
  doc.pages.forEach((p, i) => {
    for (const m of p.matchAll(/[^\n]+/g)) {
      for (const s of m[0].matchAll(/.+?(?:[!?;](?=\s|$)|(?<!\b[A-Za-z]\.[A-Za-z])\.(?=\s|$)|$)/g)) {
        if (s[0].length > 10000) throw Error('Split very long passages into shorter lines.')
        const parts =
          split && /\d/.test(s[0]) && !/\b(?:from|between)\b/i.test(s[0])
            ? s[0].split(/(?<=\d[\w%., ]{0,25})\s+(?:and|while|but)\s+(?=[A-Za-z][^,;]*?\d)/i)
            : [s[0]]
        let pos = 0
        for (const part of parts) {
          const t = part.trim(),
            at = s[0].indexOf(t, pos)
          pos = at + t.length
          const st = statement(t, i + 1, m.index + s.index + at)
          if (st.values.length && st.terms.length) found.push(st)
        }
      }
    }
  })
  return found
}
export function extract(doc: Source) {
  const claims = sentences(doc, true)
  if (claims.length > 250 || claims.some((c) => c.text.length > 2400))
    throw Error('Limit reports to 250 claims and 2,400 characters per statement.')
  return claims
}
export function passages(docs: Source[]): Passage[] {
  return docs.flatMap((d, source): Passage[] => {
    if (!/\.csv$/i.test(d.name)) return sentences(d, false).map((p) => ({ ...p, source }))
    const [header, ...data] = rows(d.pages[0])
    const cols = header.record.map((c) => c.toLowerCase().trim())
    let offset = header.raw.length
    const records = data.map(({ record, raw }, i) => {
      const fields: Record<string, string> = Object.fromEntries(
        cols.map((c, j) => [c, record[j].trim()]),
      )
      const quote = raw.replace(/\n$/, ''),
        start = d.pages[0].indexOf(quote, offset)
      offset = start + quote.length
      const keys = cols.filter((k) =>
        /^(before|after|value|start|end|baseline|final|low|high|min|max|numerator|denominator|amount|count|initial)$/.test(
          k,
        ),
      )
      const ctx = cols
        .filter((k) => !keys.includes(k) && k !== 'unit')
        .map((k) => fields[k])
        .join(' ')
      const st = statement(ctx, 1, start)
      if (fields.year) st.years = [fields.year]
      else if (fields.period && !/^(before|after)$/i.test(fields.period)) st.years = [fields.period]
      if (!keys.length) {
        const numeric = cols.filter(
          (k) => !['year', 'period'].includes(k) && /^[$£€+-]?\d/.test(fields[k]),
        )
        if (numeric.length === 1) {
          keys.push(numeric[0])
          const metric = numeric[0].replaceAll('_', ' ')
          const inferred = metric.match(/ (kg|km|ms|s|m|mm|g|cm|gb|mb|%|usd)$/i)?.[1]
          if (inferred && !fields.unit) fields.unit = unit(inferred)
          st.terms = statement(ctx + ' ' + (inferred ? metric.slice(0, -inferred.length) : metric)).terms
        }
      }
      const order = ['before', 'start', 'initial', 'baseline', 'min', 'low', 'numerator']
      keys.sort((a, b) => Number(order.includes(b)) - Number(order.includes(a)))
      st.values = keys.flatMap((k) =>
        statement(fields[k], 1, 0, true).values.map((v) => ({
          ...v,
          unit: v.unit || unit(fields.unit ?? ''),
        })),
      )
      const ambiguous = keys.some((k) => {
        const q = statement(fields[k], 1, 0, true)
        return (
          q.values.length !== 1 ||
          q.values[0].raw !== fields[k] ||
          !!(q.values[0].unit && fields.unit && q.values[0].unit !== unit(fields.unit))
        )
      })
      const hasPair = keys.length === 2
      const validPair = [
        'before,after',
        'start,end',
        'initial,final',
        'baseline,final',
        'baseline,after',
        'min,max',
        'low,high',
        'numerator,denominator',
      ].includes(keys.join(','))
      st.op =
        ambiguous || keys.length > 2 || (hasPair && !validPair) || magnitude.test(ctx)
          ? 'review'
          : keys.includes('low') || keys.includes('min')
            ? 'range'
            : keys.includes('numerator')
              ? 'ratio'
              : keys.length === 2
                ? 'pair'
                : 'value'
      st.scope = Object.fromEntries(cols.filter((k) => !keys.includes(k)).map((k) => [k, fields[k]]))
      return { ...st, text: quote, end: start + quote.length, row: i + 2, source, fields }
    })
    // Two consecutive records form a pair only with explicit stage labels and matching context.
    const paired: Passage[] = []
    for (let i = 0; i < records.length; i++) {
      const a = records[i],
        b = records[i + 1]
      const stage = cols.find((k) => ['phase', 'period', 'stage', 'time', 'measurement'].includes(k))
      if (
        stage &&
        b &&
        /^before$/i.test(a.fields[stage]) &&
        /^after$/i.test(b.fields[stage]) &&
        a.op === 'value' &&
        b.op === 'value' &&
        a.values.length === 1 &&
        b.values.length === 1 &&
        a.terms.includes('before') &&
        b.terms.includes('after') &&
        a.terms.filter((w) => w !== 'before').join(' ') ===
          b.terms.filter((w) => w !== 'after').join(' ') &&
        Object.keys(a.scope).every((k) => k === stage || a.scope[k] === b.scope[k]) &&
        a.fields.year === b.fields.year &&
        a.values[0].unit === b.values[0].unit
      ) {
        const years = a.fields.year ? [a.fields.year] : []
        paired.push({
          ...a,
          op: 'pair',
          terms: a.terms.filter((w) => w !== 'before'),
          scope: { ...a.scope, [stage]: 'Before → After' },
          years,
          values: [...a.values, ...b.values],
          end: b.end,
          text: d.pages[0].slice(a.start, b.end),
          fields: undefined,
          endRow: b.row,
        })
        i++
      } else paired.push(a)
    }
    return paired
  })
}
