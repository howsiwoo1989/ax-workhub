import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { tsImport } from 'tsx/esm/api'
const { buildWeeklyReport } = await tsImport('../shared/reports.ts', import.meta.url)
const local = process.env.JIRA_BASE_URL || 'http://127.0.0.1:3100'
const publicURL = process.env.LAYOUT_BASE_URL || 'http://127.0.0.1:3010'
const browser = await chromium.launch()
const issue = { key: 'LOCAL-1', project: { key: 'LOCAL', name: '합성 검증 프로젝트' }, summary: '합성 검증 업무', status: 'unknown', sourceStatus: '합성 검토', assignee: null, discipline: null, dueDate: '2026-12-16', updatedAt: '2026-12-16T00:00:00.000Z' }
const dataAsOf = '2026-12-18T00:00:00.000Z'
const snapshot = { issues: [issue], dataAsOf, duplicateCount: 0, complete: true }
const counts = { total: 1, todo: 0, in_progress: 0, done: 0, unknown: 1 }
const result = { startedAt: new Date().toISOString(), completedAt: null, node: process.version, browser: browser.version(), local, publicURL, status: 'running', widths: [], limits: ['합성 응답만 사용', '실제 OAuth·이슈 조회는 사용자 검수 대기'] }
try {
  assert.deepEqual(await (await fetch(`${publicURL}/api/workspace/mode`)).json(), { source: 'mock' })
  assert.equal((await (await fetch(`${publicURL}/api/issues`)).json()).issues.length, 22)
  assert.equal((await fetch(`${publicURL}/api/private-jira/status`)).status, 404)
  assert.deepEqual(await (await fetch(`${local}/api/workspace/mode`)).json(), { source: 'jira' })
  assert.equal((await fetch(`${local}/api/issues`)).status, 401)
  const session = await fetch(`${local}/api/private-jira/status`)
  const mainCookie = session.headers.getSetCookie().find(cookie => /Path=\/(?:;|$)/.test(cookie) && /HttpOnly/i.test(cookie) && /SameSite=Lax/i.test(cookie))
  assert.ok(mainCookie)
  assert.doesNotMatch(mainCookie, /(?:Max-Age|Expires)=/i)
  assert.equal((await session.json()).expiresAt, null)
  const cookies = session.headers.getSetCookie().map(cookie => cookie.split(';')[0]).filter(cookie => !cookie.endsWith('=')).join('; ')
  for (const path of ['/api/projects', '/api/issues', '/api/dashboard']) {
    const response = await fetch(local + path, { headers: { cookie: cookies } })
    assert.equal(response.status, 401)
    assert.match(response.headers.get('cache-control'), /no-store/)
    assert.ok(!(await response.text()).includes('HUB-1'))
  }
  const reportResponse = await fetch(`${local}/api/reports/weekly`, { method: 'POST', headers: { cookie: cookies, origin: local, 'content-type': 'application/json' }, body: JSON.stringify({ previous: { startDate: '2026-12-07', endDate: '2026-12-13' }, current: { startDate: '2026-12-14', endDate: '2026-12-20' } }) })
  assert.equal(reportResponse.status, 401)
  assert.equal((await fetch(`${local}/api/issues`, { headers: { origin: 'https://invalid.test' } })).status, 403)
  assert.equal((await fetch(`${local}/api/issues`, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403)
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
      window.__writes = []
      window.__reads = []
      const originalRead = Storage.prototype.getItem
      Storage.prototype.getItem = function(key) { window.__reads.push(key); return originalRead.call(this, key) }
      const originalWrite = Storage.prototype.setItem
      Storage.prototype.setItem = function(key, value) { window.__writes.push({ key, value }); return originalWrite.call(this, key, value) }
    })
    let loaded = false
    let fail = false
    let delayedReport
    let releaseReport
    let connected = false
    await page.route('**/api/private-jira/status', route => route.fulfill({ json: { connected, expiresAt: null, snapshotAt: loaded ? dataAsOf : '' } }))
    await page.route('**/api/private-jira/issues', async route => {
      assert.deepEqual(route.request().postDataJSON(), { full: true })
      loaded = !fail
      await route.fulfill(fail ? { status: 502, json: { data: { code: 'JIRA_QUERY_FAILED' } } } : { json: snapshot })
    })
    await page.route('**/api/private-jira/disconnect', route => { loaded = false; return route.fulfill({ json: { disconnected: true } }) })
    const missing = route => route.fulfill({ status: 409, json: { message: '전체 조회 필요' } })
    await page.route('**/api/projects', route => loaded ? route.fulfill({ json: { projects: [issue.project] } }) : missing(route))
    await page.route('**/api/issues*', route => loaded ? route.fulfill({ json: snapshot }) : missing(route))
    await page.route('**/api/dashboard*', route => loaded ? route.fulfill({ json: { counts, projects: [{ project: issue.project, counts }], dataAsOf, duplicateCount: 0 } }) : missing(route))
    await page.route('**/api/reports/weekly', async route => {
      const request = route.request().postDataJSON()
      assert.deepEqual(request.projectKeys, ['LOCAL'])
      const response = buildWeeklyReport(snapshot.issues, request, { dataAsOf, generatedAt: dataAsOf })
      if (delayedReport) {
        await delayedReport
        try { await route.fulfill({ json: response }) } catch { /* 연결 해제로 요청이 이미 취소될 수 있습니다. */ }
        return
      }
      return loaded ? route.fulfill({ json: response }) : missing(route)
    })
    await page.goto(local + '/ai-report')
    await page.waitForLoadState('networkidle')
    await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
    for (const [field, value] of [['표 제목', '연결 전 가상 양식'], ['1행 구분', '가상 팀'], ['1행 역할', '개발'], ['1행 업무 내용', '연결 전 가상 업무'], ['1행 TO', '1']]) await page.getByLabel(`기본 양식 ${field}`, { exact: true }).fill(value)
    await page.getByRole('button', { name: '기본 양식 저장', exact: true }).click()
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('ax-workhub.to-template.v1'))).title, '연결 전 가상 양식')
    connected = true
    await page.goto(local + '/dashboard')
    await expect(page.getByRole('heading', { name: '대시보드', exact: true })).toBeVisible()
    await expect(page.getByTestId('issue-row')).toHaveCount(0)
    await page.getByRole('button', { name: 'Jira 전체 조회 · 새로고침', exact: true }).click()
    await expect(page.getByTestId('total-count')).toHaveText('1')
    await expect(page.getByTestId('issue-row')).toContainText('LOCAL-1')
    await expect(page.getByTestId('issue-row')).not.toContainText('HUB-')
    async function navigate(label) {
      if (width === 375) await page.getByRole('button', { name: '메뉴 열기' }).click()
      const nav = width === 375 ? page.getByRole('dialog') : page.getByRole('navigation', { name: '주 메뉴' })
      await nav.getByRole('link', { name: label, exact: label !== '주간 보고서' }).click()
      await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible()
    }
    await navigate('프로젝트')
    await expect(page.getByTestId('issue-row')).toContainText('LOCAL-1')
    await navigate('주간 보고서')
    await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
    for (const [field, value] of [['표 제목', '합성 전용 TO'], ['1행 구분', '합성 팀'], ['1행 역할', '개발'], ['1행 업무 내용', '합성 검증 업무'], ['1행 TO', '1']]) await page.getByLabel(`기본 양식 ${field}`, { exact: true }).fill(value)
    await page.getByRole('button', { name: '기본 양식 저장', exact: true }).click()
    const savedTemplate = await page.evaluate(() => localStorage.getItem('ax-workhub.to-template.v1'))
    assert.deepEqual(JSON.parse(savedTemplate), { version: 1, title: '합성 전용 TO', rows: [{ group: '합성 팀', role: '개발', duties: '합성 검증 업무', to: '1' }] })
    for (const [id, date] of [['previous-start', '2026-12-07'], ['previous-end', '2026-12-13'], ['current-start', '2026-12-14'], ['current-end', '2026-12-20']]) await page.locator(`#${id}`).fill(date)
    await page.getByRole('checkbox', { name: issue.project.name }).check()
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    await expect(page.getByTestId('source-current')).toHaveText('LOCAL-1')
    await expect(page.getByLabel('Markdown 편집', { exact: true })).toHaveValue(/합성 검증 업무/)
    assert.equal(await page.evaluate(() => window.__writes.every(entry => entry.key === 'nuxt-color-mode' || entry.key === 'ax-workhub.to-template.v1')), true)
    assert.equal(await page.evaluate(() => window.__reads.includes('ax-workhub.to-template.v1')), true)
    delayedReport = new Promise(resolve => { releaseReport = resolve })
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    await expect(page.getByRole('button', { name: '보고서 생성 중', exact: true })).toBeDisabled()
    await page.getByRole('button', { name: '연결 해제 · 데이터 지우기', exact: true }).click()
    releaseReport()
    await page.waitForTimeout(300)
    delayedReport = undefined
    await expect(page.getByLabel('Markdown 편집', { exact: true })).toHaveCount(0)
    await expect(page.getByLabel('기본 양식 1행 업무 내용', { exact: true })).toHaveValue('합성 검증 업무')
    await page.reload()
    await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
    await expect(page.getByLabel('기본 양식 표 제목', { exact: true })).toHaveValue('합성 전용 TO')
    assert.equal(await page.evaluate(() => localStorage.getItem('ax-workhub.to-template.v1')), savedTemplate)
    await page.getByRole('button', { name: 'Jira 전체 조회 · 새로고침', exact: true }).click()
    await navigate('AI 어시스턴트')
    await page.locator('select').first().selectOption('LOCAL')
    await page.getByRole('button', { name: '초안 만들기', exact: true }).click()
    await expect(page.locator('#assistant-draft')).toHaveValue(/LOCAL-1/)
    await page.getByRole('button', { name: '연결 해제 · 데이터 지우기', exact: true }).click()
    await expect(page.locator('#assistant-draft')).toHaveCount(0)
    await navigate('주간 보고서')
    await expect(page.getByLabel('Markdown 편집', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: '아직 생성한 보고서가 없습니다.' })).toBeVisible()
    await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
    await expect(page.getByLabel('기본 양식 1행 TO', { exact: true })).toHaveValue('1')
    await page.reload()
    await page.getByRole('button', { name: 'Jira 전체 조회 · 새로고침', exact: true }).click()
    await navigate('대시보드')
    await expect(page.getByTestId('issue-row')).toHaveCount(1)
    fail = true
    await page.getByRole('button', { name: 'Jira 전체 조회 · 새로고침', exact: true }).click()
    await expect(page.getByTestId('issue-row')).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: 'Jira 조회를 완료하지 못했습니다' })).toBeVisible()
    fail = false
    await page.getByRole('button', { name: 'Jira 전체 조회 · 새로고침', exact: true }).click()
    await expect(page.getByTestId('issue-row')).toHaveCount(1)
    await page.clock.install()
    await page.clock.fastForward(31 * 60_000)
    await expect(page.getByTestId('issue-row')).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Jira 연결됨', exact: true })).toBeVisible()
    // 시간 경과와 별개로 서버 종료·외부 인증 유실은 화면에 반영합니다.
    connected = false; loaded = false
    await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
    await expect(page.getByTestId('issue-row')).toHaveCount(0, { timeout: 5000 })
    await expect(page.getByRole('button', { name: 'Atlassian 계정으로 연결', exact: true })).toBeVisible()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    assert.equal(await page.evaluate(() => window.__writes.every(entry => entry.key === 'nuxt-color-mode' || entry.key === 'ax-workhub.to-template.v1')), true)
    assert.equal(await page.evaluate(() => localStorage.getItem('ax-workhub.to-template.v1')), savedTemplate)
    assert.deepEqual(errors, [])
    await context.close()
    result.widths.push({ width, status: 'passed' })
    console.log(`${width}px: 연결 전 기본 양식 저장·해제/재조회/새로고침 유지·실제 데이터 메모리·31분 연결 유지 통과`)
  }
  result.status = 'passed'
} catch (error) { result.status = 'failed'; result.error = String(error); console.error(error); process.exitCode = 1 }
finally {
  result.completedAt = new Date().toISOString()
  await browser.close()
  await mkdir('docs/evidence', { recursive: true })
  await writeFile('docs/evidence/workspace-source-results.json', JSON.stringify(result, null, 2) + '\n')
}
