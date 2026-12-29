import { engine, session } from './session.ts'
import { setTimeout as wait } from 'node:timers/promises'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import type { Audit } from '../src/types.ts'
const browser = await engine()
const app = await session(3150, 375)
const frame = { width: 1366, height: 768 }
mkdirSync('artifacts', { recursive: true })
const ctx = await browser.newContext({ viewport: frame, recordVideo: { dir: 'artifacts', size: frame } })
const page = await ctx.newPage()
const t = Date.now()
const cues: { at: number; text: string }[] = []
function caption(text: string) {
  const at = Date.now() - t
  cues.push({ at, text })
  console.log(at, text)
}
const click = async (name: string) => {
  const loc = page.getByRole('button', { name, exact: true })
  await loc.hover()
  await wait(420)
  await loc.click()
}
const visible = async (s: string) => page.getByText(s, { exact: true }).first().waitFor()
const view = async (name: string) => {
  await page.goto('about:blank')
  await page.setContent(readFileSync('docs/' + name + '.html', 'utf8'))
}
try {
  caption('EvidenceDesk   /   Every number should have a witness.')
  await page.goto(app.url)
  await visible('Upload report')
  await wait(5000)
  caption('A draft claims a 25% improvement. Would you publish it?')
  await wait(5000)
  await page.locator('.drop').hover()
  await page.locator('input[type=file]').first().setInputFiles('fixtures/performance.txt')
  caption('Start with the draft. This example uses a synthetic performance report.')
  await wait(4800)
  await page.getByText('Add evidence').hover()
  await page.locator('input[type=file]').last().setInputFiles('fixtures/latency.csv')
  caption('Attach the measurements as CSV. All processing here runs locally.')
  await wait(4500)
  await click('Verify report')
  await visible('Approve correction')
  caption('Omega locates evidence. Decimal arithmetic checks the author’s calculation.')
  await wait(5600)
  await click('View evidence')
  caption('The highlighted row is the exact source. Latency fell from 250 to 200 milliseconds.')
  await wait(6500)
  await click('Close')
  caption('Divide the 50 ms drop by the original 250 ms. The decrease is 20%, not 25%.')
  await wait(6100)
  await click('New audit')
  await click('Try a sample')
  caption('Now consider a real statistic cited for the wrong year.')
  await wait(3000)
  await page.getByText('A citation from another year').click()
  await page
    .getByText(/Period mismatch/)
    .first()
    .waitFor()
  caption(
    'The US Census table covers 2020. The report says 2021. The number alone cannot prove the claim.',
  )
  await wait(7400)
  await click('New audit')
  await click('Try a sample')
  caption('The live test   /   Verify 50 states and interrupt the worker halfway.')
  await wait(3400)
  await page.getByText(/Fifty states/).click()
  await page.getByText(/^[1-9]\d? \/ 50 claims checked/).waitFor()
  const id = page.url().split('#')[1]
  const audit = async (): Promise<Audit> => (await fetch(app.url + '/api/audit/' + id)).json()
  caption('The worker runs separately from the browser. SQLite saves tool results and checkpoints.')
  await wait(4000)
  await page.locator('summary').click()
  await wait(3500)
  const old = app.workerPid()
  await app.stopWorker()
  const saved = await audit()
  assert.ok(saved.done > 0 && saved.done < 50)
  caption(
    'SIGKILL sent to worker ' + old + '. Progress stopped with ' + saved.done + ' of 50 findings saved.',
  )
  await wait(4800)
  await page.reload()
  await page.getByText(saved.done + ' / 50 claims checked').waitFor()
  caption('Reloading the browser reads the same saved findings. The worker is still offline.')
  await wait(4000)
  const pid = app.startWorker()
  caption('Starting a new Omega worker, PID ' + pid + '. It opens the existing audit.')
  await page.waitForFunction(
    (n) => Number(document.querySelector('.summary strong')?.textContent?.split(' ')[0]) > n,
    saved.done,
    { timeout: 22000 },
  )
  caption('Verification continues from the saved work. The original audit ID stays the same.')
  await wait(3800)
  await page.locator('article button').nth(9).click()
  await visible('All 50 claims verified.')
  const final = await audit()
  assert.deepEqual(final.findings.slice(0, saved.done), saved.findings)
  assert.equal(new Set(final.findings.map((f) => f.id)).size, 50)
  caption('50 unique findings. The saved records match their pre-crash copies exactly.')
  await wait(4500)
  await click('History')
  caption('Return to the first audit to make the editorial decision.')
  await wait(3300)
  await page.getByText('performance.txt', { exact: false }).first().click()
  await visible('Approve correction')
  await wait(2800)
  await click('Approve correction')
  caption('A reviewer approves the change. The original report stays intact.')
  await wait(4300)
  await click('Final audit')
  caption('Export the evidence, a reproducible ledger or a draft with approved edits only.')
  await wait(4500)
  const download = page.waitForEvent('download')
  await page.getByText('Draft with approved edits only').click()
  const d = await download
  assert.match(readFileSync(await d.path(), 'utf8'), /decreased by 20%/)
  await wait(1300)
  await view('traceai')
  caption(
    'Future AGI TraceAI captured extraction, retrieval, comparison, citation checks and publication.',
  )
  await wait(5000)
  await page.evaluate(() => window.scrollTo({ top: 510, behavior: 'smooth' }))
  caption(
    'A failed control missed counts like “1929 parcels”. We added contextual year parsing and a regression test.',
  )
  await wait(5800)
  await view('evaluation')
  caption('Agent Learning Kit scored 162 held-out synthetic claims. V2 missed nine paraphrases.')
  await wait(6500)
  caption('EvidenceDesk   /   Check the source. Recompute the result. Keep the final decision human.')
  await wait(4900)
  caption('')
} finally {
  await ctx.close()
  await browser.close()
  await app.close()
}
const video = await page.video()!.path()
writeFileSync('artifacts/cues.json', JSON.stringify({ video, cues }, null, 2))
function timestamp(ms: number) {
  return new Date(ms).toISOString().slice(11, 23).replace('.', ',')
}
writeFileSync(
  'artifacts/captions.srt',
  cues
    .slice(0, -1)
    .map(
      (c, i) =>
        i + 1 + '\n' + timestamp(c.at) + ' --> ' + timestamp(cues[i + 1].at) + '\n' + c.text + '\n',
    )
    .join('\n'),
)
execFileSync(
  'ffmpeg',
  [
    '-v',
    'error',
    '-y',
    '-i',
    video,
    '-vf',
    `pad=1366:860:0:0:color=0x153e30,subtitles=artifacts/captions.srt:force_style='FontName=DejaVu Sans,FontSize=8,Alignment=2,MarginV=11,Outline=0,Shadow=0,PrimaryColour=&H00FFFFFF',trim=start=2:end=${cues.at(-1)!.at / 1000},setpts=PTS-STARTPTS,fade=t=out:st=${cues.at(-1)!.at / 1000 - 2.5}:d=0.5`,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-threads',
    '2',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    'artifacts/EvidenceDesk.mp4',
  ],
  { stdio: 'inherit' },
)
