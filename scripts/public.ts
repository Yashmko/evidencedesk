import { publicSource } from '../src/online.ts'
import { ingest } from '../src/ingest.ts'
import assert from 'node:assert/strict'
const url =
  'https://www2.census.gov/programs-surveys/decennial/2020/data/apportionment/apportionment-2020-table01.pdf'
const source = await ingest(await publicSource(url))
assert.match(source.pages[0], /5,030,053/)
console.log({ url, sha256: source.sha256, pages: source.pages.length })
