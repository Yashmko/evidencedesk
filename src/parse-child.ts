import { ingest, type Upload } from './ingest.ts'
import type { Source } from './types.ts'
process.once('message', async ({ report, sources }: { report: Upload; sources: Upload[] }) => {
  try {
    const main = await ingest(report, true)
    const docs: Source[] = []
    for (const f of sources) docs.push(await ingest(f))
    if (docs.reduce((n, d) => n + d.pages.join('').length, 0) > 500000)
      throw Error('Limit the evidence collection to 500,000 characters.')
    process.send!({ report: main, sources: docs })
  } catch (e) {
    process.send!({ error: (e as Error).message })
  }
})
