import { engine, session } from './session.ts'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { check } from './check.ts'
import assert from 'node:assert/strict'
import { ingest } from '../src/ingest.ts'
const browser = await engine(),
  app = await session(3145, 200)
const page = await browser.newPage()
page.setDefaultTimeout(25000)
mkdirSync('artifacts', { recursive: true })
mkdirSync('docs/screens', { recursive: true })
const errors: string[] = []
page.on('pageerror', (e) => errors.push(e.message))
const size = (width: number) => page.setViewportSize({ width, height: width < 900 ? 844 : 768 })
const button = (name: string) => page.getByRole('button', { name, exact: true }).click()
const shot = async (name: string) => {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'docs/screens/' + name + '.png', fullPage: true })
}
const widths = [320, 375, 390, 768, 1024, 1366, 1440, 1920]
async function sweep(name: string) {
  for (const width of widths) {
    await size(width)
    await page.evaluate(() => document.fonts.ready)
    const { w, items } = await page.evaluate(() => ({
      w: document.documentElement.scrollWidth,
      items: [...document.querySelectorAll('button,summary,a,h1')]
        .filter((x) => x.getBoundingClientRect().right > innerWidth + 1)
        .map((x) => x.textContent),
    }))
    assert.ok(w <= width && items.length === 0, JSON.stringify({ name, width, w, items }))
    if ([390, 1366].includes(width)) await shot(name + (width === 390 ? '-mobile' : ''))
  }
  await size(1366)
}
try {
  await page.goto(app.url)
  await page.waitForSelector('.sheet')
  await sweep('home')
  await button('Settings')
  await page.keyboard.press('Escape')
  await button('How it works')
  await page.keyboard.press('Escape')
  await page.locator('input[type=file]').first().setInputFiles('fixtures/performance.txt')
  await page.locator('input[type=file]').last().setInputFiles('fixtures/latency.csv')
  await button('Verify report')
  await page.getByText('Approve correction').waitFor()
  await sweep('audit')
  const id = page.url().split('#')[1]
  await button('View evidence')
  await page.locator('mark').waitFor()
  await shot('source')
  await sweep('evidence')
  await page.keyboard.press('Escape')
  await button('Reject')
  await button('Undo')
  await button('Approve correction')
  await page.getByText('Correction approved', { exact: true }).waitFor()
  await button('Final audit')
  await shot('final')
  await sweep('exports')
  for (const f of ['html', 'json', 'md', 'pdf', 'csv']) {
    const response = await page.request.get(app.url + '/api/export/' + id + '/' + f)
    assert.ok(response.ok(), f)
    writeFileSync('artifacts/audit.' + f, await response.body())
  }
  const raw = JSON.parse(readFileSync('artifacts/audit.json', 'utf8'))
  assert.equal(check(raw, 'fixtures').files, 2)
  assert.equal(
    readFileSync('artifacts/audit.md', 'utf8'),
    readFileSync('fixtures/performance.txt', 'utf8').replace('25%', '20%'),
  )
  for (const f of ['html', 'csv'])
    assert.match(readFileSync('artifacts/audit.' + f, 'utf8'), /CONTRADICTED/)
  const pdf = await ingest({ name: 'audit.pdf', data: readFileSync('artifacts/audit.pdf', 'base64') })
  assert.match(pdf.pages.join(''), /CONTRADICTED/)
  const standalone = await browser.newPage({
    viewport: { width: 320, height: 844 },
    javaScriptEnabled: false,
  })
  await standalone.setContent(readFileSync('artifacts/audit.html', 'utf8'))
  assert.match(await standalone.locator('blockquote').innerText(), /Response latency,250,200,ms/)
  assert.match(await standalone.locator('blockquote').innerText(), /metric,before,after,unit/)
  assert.match(await standalone.locator('strong').innerText(), /decreased by 20%/)
  assert.ok(await standalone.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await standalone.screenshot({ path: 'artifacts/standalone-mobile.png', fullPage: true })
  await standalone.close()
  await app.restart()
  await page.reload()
  await page.getByText('Correction approved', { exact: true }).waitFor()
  await size(320)
  await page.locator('article button').first().click()
  await page.getByText('Correction approved', { exact: true }).waitFor()
  await sweep('trace')
  await size(390)
  await button('Back to report & findings')
  await button('Findings (1)')
  await page.locator('select').selectOption({ label: 'Contradicted' })
  await page.locator('.row').first().click()
  await button('New audit')
  await button('Paste text')
  await page.locator('textarea').fill('Cedar had 79 maps in 2024.')
  await button('Verify report')
  await page.getByText('Final audit').waitFor()
  await page.locator('article button').first().click()
  await page.getByText('No matching evidence in the supplied collection.').waitFor()
  await button('New audit')
  await size(1366)
  await button('Try a sample')
  await page.getByText('A citation from another year').click()
  await page
    .getByText(/Period mismatch/)
    .first()
    .waitFor()
  await shot('mismatch')
  await button('New audit')
  await button('Try a sample')
  await page.getByText(/Fifty states/).click()
  await page.getByText(/^[1-9]\d? \/ 50 claims checked/).waitFor()
  await shot('investigation')
  await button('Cancel')
  await button('Resume')
  await page.getByText('Final audit').waitFor()
  await button('History')
  await shot('history')
  await page.getByLabel('Search audits').fill('Pasted')
  page.once('dialog', (d) => d.accept())
  await button('Delete Pasted report.txt')
  await page.getByText('Pasted report.txt').waitFor({ state: 'hidden' })
  await page.keyboard.press('Escape')
  await button('New audit')
  const upload = (name: string, body: string) => ({
    name,
    buffer: Buffer.from(body),
    mimeType: name.endsWith('csv') ? 'text/csv' : 'text/plain',
  })
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(
      upload('sales.txt', 'In 2024, revenue was 30% higher in North than in South.\nProfit was -$50.'),
    )
  await page
    .locator('input[type=file]')
    .last()
    .setInputFiles([
      upload('regions.csv', 'region,metric,year,value\nNorth,revenue,2024,125\nSouth,revenue,2024,100'),
      upload('finance.csv', 'metric,value\nProfit,-$35'),
    ])
  await button('Verify report')
  await page.getByText('Final audit').waitFor()
  await page.getByText(/Baseline · regions/).waitFor()
  await page.getByText(/Comparison · regions/).waitFor()
  await sweep('comparison')
  await button('Approve correction')
  await page.getByText('Correction approved', { exact: true }).waitFor()
  await page.locator('article button').last().click()
  await button('Approve correction')
  await page.getByText('Correction approved', { exact: true }).waitFor()
  const paired = await (
    await page.request.get(app.url + '/api/export/' + page.url().split('#')[1] + '/json')
  ).json()
  assert.equal(check(paired).calculations, 2)
  assert.equal(paired.draft, 'In 2024, revenue was 25% higher in North than in South.\nProfit was -$35.')
  paired.findings[0].candidates[1].row = 3
  assert.throws(() => check(paired))
  paired.findings[0].candidates[1].row = 2
  paired.findings[0].calculation.operands = ['145', '120', '100']
  assert.throws(() => check(paired))
  assert.deepEqual(errors, [])
  console.log(
    'Browser, restart, upload, cancellation, decisions, exports and viewport checks passed.',
    widths,
  )
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(0, 720))
  throw e
} finally {
  await browser.close()
  await app.close()
}
