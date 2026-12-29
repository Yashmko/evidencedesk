import type { Upload } from './ingest.ts'
export const hosts = [
  'www2.census.gov',
  'www.census.gov',
  'www.bls.gov',
  'www.ons.gov.uk',
  'www.gov.uk',
  'assets.publishing.service.gov.uk',
  'www.nist.gov',
]
export async function publicSource(raw: string, request = fetch): Promise<Upload> {
  const url = new URL(raw)
  if (
    url.protocol !== 'https:' ||
    !hosts.includes(url.hostname) ||
    url.username ||
    url.password ||
    url.port ||
    url.hash ||
    url.search ||
    !/[\w.-]+\.(pdf|csv|txt|md)$/i.test(url.pathname)
  )
    throw Error('Use a direct HTTPS link to an approved public file.')
  const r = await request(url, {
    redirect: 'error',
    credentials: 'omit',
    signal: AbortSignal.timeout(12000),
  })
  if (!r.ok || !r.body || r.headers.get('content-type')?.includes('text/html'))
    throw Error('This publication was not available as a direct file.')
  const chunks: Uint8Array[] = []
  let total = 0
  for await (const chunk of r.body) {
    total += chunk.length
    if (total > 3145728) throw Error('Public file exceeds 3 MiB.')
    chunks.push(chunk)
  }
  return {
    name: decodeURIComponent(url.pathname.split('/').at(-1)!),
    data: Buffer.concat(chunks).toString('base64'),
  }
}
