import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const baseURL = process.env.LAYOUT_BASE_URL || 'http://127.0.0.1:3000'
const browser = await chromium.launch()
await mkdir('test-results', { recursive: true })
async function expectPaintedChart(page) {
  const canvas = page.getByRole('img', { name: /^업무 상태 차트:/ })
  await expect(canvas).toBeVisible()
  // canvas 요소의 존재와 실제 도넛 영역의 렌더링은 별도로 확인합니다.
  await expect.poll(() => canvas.evaluate(element => {
    const context = element.getContext('2d')
    if (!context || !element.width || !element.height) return 0
    const pixels = context.getImageData(0, 0, element.width, element.height).data
    let colored = 0
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] > 0 && Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) - Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) > 20) colored++
    }
    return colored
  }), { message: '상태별 업무 분포의 실제 색상 영역이 그려져야 합니다.' }).toBeGreaterThan(1000)
}
try {
  for (const width of [375, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (/hydration/i.test(message.text())) errors.push(message.text()) })
    let releaseScripts
    const scriptGate = new Promise(resolve => { releaseScripts = resolve })
    await page.route('**/_nuxt/*.js', async route => { await scriptGate; await route.continue() })
    try {
      await page.goto(`${baseURL}/dashboard`, { waitUntil: 'commit' })
      await expect(page.getByTestId('chart-loading')).toBeVisible()
      await expect(page.locator('.status-chart-frame')).toHaveAttribute('aria-busy', 'true')
      await expect(page.locator('.chart-skeleton')).toHaveCSS('width', '150px')
      await page.screenshot({ path: `test-results/chart-loading-${width}.png`, fullPage: true })
    } finally { releaseScripts() }
    await page.unrouteAll({ behavior: 'wait' })
    await expect(page.getByTestId('total-count')).toHaveText('22')
    await expect(page.getByTestId('issue-row')).toHaveCount(22)
    await expectPaintedChart(page)
    await expect(page.getByTestId('chart-loading')).toHaveCount(0)
    await expect(page.locator('.status-chart-frame')).toHaveAttribute('aria-busy', 'false')
    await page.screenshot({ path: `test-results/chart-initial-${width}.png`, fullPage: true })
    await page.reload()
    await expect(page.getByTestId('total-count')).toHaveText('22')
    await expectPaintedChart(page)
    const filter = page.getByLabel('프로젝트', { exact: true })
    await filter.focus()
    await page.keyboard.press('w')
    await filter.selectOption('WEB')
    await expect(page.getByTestId('issue-row')).toHaveCount(3)
    await expect(page.getByTestId('count-unknown')).toHaveText('1')
    await expect(page.getByText('원본 상태: 검토 대기')).toBeVisible()
    await expectPaintedChart(page)
    await expect(page.locator('canvas')).toHaveAttribute('aria-label', '업무 상태 차트: 예정 0건, 진행 중 1건, 완료 1건, 미분류 1건')
    await filter.selectOption('LAB')
    await expect(page.getByTestId('issue-row')).toHaveCount(6)
    await expect(page.getByTestId('total-count')).toHaveText('6')
    await expectPaintedChart(page)
    // 빈 상태는 LAB의 실제 데이터 구성과 독립적으로 검증합니다.
    await page.route('**/api/issues*', route => route.fulfill({ json: { issues: [], dataAsOf: '2026-12-16T03:00:00.000Z', duplicateCount: 0 } }))
    await page.route('**/api/dashboard*', route => route.fulfill({ json: { counts: { total: 0, todo: 0, in_progress: 0, done: 0, unknown: 0 }, projects: [], dataAsOf: '2026-12-16T03:00:00.000Z', duplicateCount: 0 } }))
    await page.getByRole('button', { name: '새로고침', exact: true }).click()
    await expect(page.getByText('등록된 업무가 없습니다.')).toBeVisible()
    await expect(page.getByTestId('total-count')).toHaveText('0')
    await expect(page.locator('canvas')).toHaveCount(0)
    await page.unroute('**/api/issues*')
    await page.unroute('**/api/dashboard*')
    await page.getByRole('button', { name: '새로고침', exact: true }).click()
    await expect(page.getByTestId('issue-row')).toHaveCount(6)
    await filter.selectOption('')
    await expect(page.getByTestId('issue-row')).toHaveCount(22)
    await expectPaintedChart(page)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await page.screenshot({ path: `test-results/issues-${width}.png`, fullPage: true })
    // 로딩을 유지한 상태에서 마우스·키보드·프로그램 클릭의 중복 요청을 확인합니다.
    let releaseRefresh
    const refreshGate = new Promise(resolve => { releaseRefresh = resolve })
    const requests = { projects: 0, issues: 0, dashboard: 0 }
    for (const name of Object.keys(requests)) {
      await page.route(`**/api/${name}*`, async route => { requests[name]++; await refreshGate; await route.continue() })
    }
    try {
      await page.getByRole('button', { name: '새로고침', exact: true }).click()
      const busyButton = page.getByRole('button', { name: '새로고침 중', exact: true })
      await expect(busyButton).toBeDisabled()
      await expect(busyButton).toHaveAttribute('aria-busy', 'true')
      await expect(busyButton).toHaveCSS('cursor', 'not-allowed')
      await expect(busyButton).toHaveCSS('background-color', 'rgb(218, 220, 224)')
      await expect.poll(() => requests).toEqual({ projects: 1, issues: 1, dashboard: 1 })
      await busyButton.dispatchEvent('click')
      await busyButton.evaluate(button => button.click())
      const box = await busyButton.boundingBox()
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await page.keyboard.press('Enter')
      await page.screenshot({ path: `test-results/refresh-disabled-${width}.png`, fullPage: true })
      assert.deepEqual(requests, { projects: 1, issues: 1, dashboard: 1 })
    } finally { releaseRefresh() }
    await expect(page.getByRole('button', { name: '새로고침', exact: true })).toBeEnabled()
    assert.deepEqual(requests, { projects: 1, issues: 1, dashboard: 1 })
    for (const name of Object.keys(requests)) await page.unroute(`**/api/${name}*`)
    await expectPaintedChart(page)
    await page.route('**/api/issues*', async route => { await new Promise(resolve => setTimeout(resolve, 500)); await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: '검증용 오류' }) }) })
    await page.getByRole('button', { name: '새로고침', exact: true }).click()
    await expect(page.getByText('업무 데이터를 불러오는 중입니다.')).toBeVisible()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByRole('button', { name: '새로고침', exact: true })).toBeEnabled()
    await expect(page.getByTestId('issue-row')).toHaveCount(0)
    await page.unroute('**/api/issues*')
    await page.getByRole('button', { name: '다시 시도', exact: true }).click()
    await expect(page.getByTestId('issue-row')).toHaveCount(22)
    await expectPaintedChart(page)
    await page.getByLabel('프로젝트', { exact: true }).selectOption('HUB')
    await expect(page.getByTestId('total-count')).toHaveText('13')
    await expectPaintedChart(page)
    const nav = width < 1024 ? page.getByRole('dialog') : page.getByRole('navigation', { name: '주 메뉴' })
    if (width < 1024) await page.getByRole('button', { name: '메뉴 열기' }).click()
    await nav.getByRole('link', { name: '프로젝트', exact: true }).click()
    await expect(page.getByRole('heading', { name: '프로젝트', exact: true })).toBeVisible()
    await expect(page.getByLabel('프로젝트', { exact: true })).toHaveValue('HUB')
    await expect(page.getByTestId('issue-row')).toHaveCount(13)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    if (width < 1024) await page.getByRole('button', { name: '메뉴 열기' }).click()
    await nav.getByRole('link', { name: '대시보드', exact: true }).click()
    await expect(page.getByRole('heading', { name: '대시보드', exact: true })).toBeVisible()
    await expect(page.getByTestId('total-count')).toHaveText('13')
    await expectPaintedChart(page)
    assert.deepEqual(errors, [])
    for (const path of ['/api/projects', '/api/issues', '/api/dashboard']) assert.equal((await page.request.get(`${baseURL}${path}`)).status(), 200)
    for (const query of ['projectKey=INVALID', 'projectKey=', 'projectKey=HUB&projectKey=WEB', 'unexpected=x']) assert.equal((await page.request.get(`${baseURL}/api/issues?${query}`)).status(), 400)
    const issues = await (await page.request.get(`${baseURL}/api/issues?projectKey=WEB`)).json()
    const summary = await (await page.request.get(`${baseURL}/api/dashboard?projectKey=WEB`)).json()
    assert.equal(issues.issues.length, summary.counts.total)
    for (const status of ['todo', 'in_progress', 'done', 'unknown']) assert.equal(issues.issues.filter(i => i.status === status).length, summary.counts[status])
    await page.close()
    const chartFailurePage = await browser.newPage({ viewport: { width, height: 1000 } })
    await chartFailurePage.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = function () { throw new Error('검증용 차트 초기화 실패') }
    })
    await chartFailurePage.goto(`${baseURL}/dashboard`)
    await expect(chartFailurePage.getByText('차트를 표시하지 못했습니다. 아래 상태별 건수를 확인해 주세요.')).toBeVisible()
    await expect(chartFailurePage.getByTestId('chart-loading')).toHaveCount(0)
    await expect(chartFailurePage.locator('.status-chart-frame')).toHaveAttribute('aria-busy', 'false')
    await expect(chartFailurePage.getByTestId('total-count')).toHaveText('22')
    await expect(chartFailurePage.getByTestId('issue-row')).toHaveCount(22)
    await chartFailurePage.close()
    console.log(`${width}px: 필터·목록·차트·상태·API 검증 통과`)
  }
} finally { await browser.close() }
