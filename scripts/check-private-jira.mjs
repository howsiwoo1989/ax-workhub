import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
const base = process.env.AX_TEST_URL || 'http://127.0.0.1:3100'
const browser = await chromium.launch({ headless: true })
try {
  const response = await fetch(`${base}/api/private-jira/status`)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('cache-control'), /no-store/)
  const cookie = response.headers.get('set-cookie').split(';')[0]
  const rejected = await fetch(`${base}/api/private-jira/issues`, { method: 'POST', headers: { cookie, origin: 'https://invalid.test', 'content-type': 'application/json' }, body: '{"full":true}' })
  assert.equal(rejected.status, 403)
  const unauthenticated = await fetch(`${base}/api/private-jira/issues`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: '{"full":true}' })
  assert.equal(unauthenticated.status, 401)
  const badState = await fetch(`${base}/api/private-jira/callback?state=invalid&code=synthetic`, { headers: { cookie }, redirect: 'manual' })
  assert.equal(badState.status, 303)
  assert.equal(badState.headers.get('location'), '/private-jira?connection=failed')
  // 실제 브라우저의 cross-site 최상위 OAuth 복귀를 재현합니다.
  const callbackContext = await browser.newContext()
  await callbackContext.request.get(`${base}/api/private-jira/status`)
  const callbackPage = await callbackContext.newPage()
  await callbackPage.route('https://invalid.test/**', route => route.fulfill({ contentType: 'text/html', body: `<a href="${base}/api/private-jira/callback?state=invalid&code=synthetic">return</a>` }))
  await callbackPage.goto('https://invalid.test/')
  const callbackResponse = callbackPage.waitForResponse(response => response.url().includes('/api/private-jira/callback'))
  await callbackPage.getByRole('link', { name: 'return' }).click()
  assert.equal((await callbackResponse).status(), 303)
  await callbackPage.getByRole('heading', { name: 'LOCAL 비공개 업무' }).waitFor()
  await callbackContext.close()
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } })
    const page = await context.newPage()
    let scenario = 'sample'
    let storageWrites = 0
    await page.addInitScript(() => {
      window.__storageWrites = []
      const original = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) { window.__storageWrites.push(String(value)); return original.call(this, key, value) }
    })
    page.on('pageerror', () => storageWrites++)
    await page.route('**/api/private-jira/status', route => route.fulfill({ json: { connected: true, expiresAt: null } }))
    await page.route('**/api/private-jira/disconnect', route => route.fulfill({ json: { disconnected: true } }))
    await page.route('**/api/private-jira/issues', async route => {
      if (scenario === 'error') return route.fulfill({ status: 502, json: { data: { code: 'JIRA_RESPONSE_INVALID' } } })
      if (scenario === 'pending') await new Promise(resolve => setTimeout(resolve, 700))
      return route.fulfill({ json: { issues: scenario === 'empty' ? [] : [{ key: 'LOCAL-1', project: { key: 'LOCAL', name: '합성 프로젝트' }, summary: '합성 업무 <script>금지</script>', status: 'unknown', sourceStatus: '합성 상태', assignee: null, discipline: null, dueDate: '2026-12-16', updatedAt: '2026-12-17T00:00:00.000Z' }], duplicateCount: 0, complete: scenario !== 'sample', dataAsOf: '2026-12-17T00:00:00.000Z' } })
    })
    await page.goto(`${base}/private-jira`)
    await page.getByRole('button', { name: '20개 표본 조회' }).click()
    await page.getByRole('heading', { name: '표본 결과 · 전체 아님' }).waitFor()
    assert.equal(await page.getByRole('button', { name: '규칙 기반 초안 생성' }).isDisabled(), true)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    scenario = 'pending'
    await page.getByRole('button', { name: '전체 조회 (최대 5,000개)' }).click()
    await page.getByText('요청을 처리하고 있습니다.', { exact: false }).waitFor()
    await page.getByRole('heading', { name: '전체 조회 결과' }).waitFor()
    await page.getByRole('button', { name: '규칙 기반 초안 생성' }).click()
    await page.getByLabel('초안 검토·수정').waitFor()
    await page.getByLabel('초안 검토·수정').fill('합성 수정 초안')
    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('denied') } }, configurable: true }) })
    await page.getByRole('button', { name: '검토한 Markdown 복사' }).click()
    await page.getByText('복사하지 못했습니다.', { exact: false }).waitFor()
    assert.equal(await page.getByLabel('초안 검토·수정').inputValue(), '합성 수정 초안')
    scenario = 'error'
    await page.getByRole('button', { name: '전체 조회 (최대 5,000개)' }).click()
    await page.getByText('Jira 응답 형식을 확인하지 못했습니다.', { exact: false }).waitFor()
    assert.equal(await page.getByLabel('초안 검토·수정').inputValue(), '합성 수정 초안')
    scenario = 'empty'
    await page.getByRole('button', { name: '전체 조회 (최대 5,000개)' }).click()
    await page.getByText('조회된 업무가 없습니다.').waitFor()
    await page.getByRole('button', { name: '연결 해제 · 데이터 지우기' }).focus()
    await page.keyboard.press('Enter')
    assert.equal(await page.getByRole('heading', { name: '전체 조회 결과' }).count(), 0)
    assert.equal(storageWrites, 0)
    assert.equal(await page.evaluate(() => window.__storageWrites.some(value => /합성|LOCAL/.test(value))), false)
    await context.close()
    console.log(`${width}px: 표본/전체·로딩·오류·빈 상태·편집·복사 실패·키보드·저장 차단 통과 (합성 응답)`)
  }
  console.log('실서버: no-store·잘못된 Origin·무세션·OAuth state 차단 통과')
} finally { await browser.close() }
