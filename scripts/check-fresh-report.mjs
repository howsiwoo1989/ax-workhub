import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { tsImport } from 'tsx/esm/api'
import { mkdir, writeFile } from 'node:fs/promises'
const { buildWeeklyReport } = await tsImport('../shared/reports.ts', import.meta.url)
const baseURL = process.env.JIRA_BASE_URL || 'http://127.0.0.1:3220'
assert.equal((await (await fetch(baseURL + '/api/workspace/mode')).json()).source, 'jira')
const periods = { previous: { startDate: '2026-12-14', endDate: '2026-12-18' }, current: { startDate: '2026-12-21', endDate: '2026-12-25' } }
for (const [origin, body, expected] of [[baseURL, JSON.stringify(periods), 401], [baseURL, '{invalid', 400], ['https://invalid.test', JSON.stringify(periods), 403]]) {
  const response = await fetch(baseURL + '/api/reports/weekly', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body })
  assert.equal(response.status, expected)
}
const browser = await chromium.launch()
const result = { status: 'running', startedAt: new Date().toISOString(), completedAt: null, widths: [], limits: ['서버 파이프라인은 합성 MCP 단위 시험', '화면은 합성 API 응답·로컬 Jira 모드', '실계정 연결·Jira 추가 조회 미실행'] }
try {
  for (const width of [375, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } })
    let snapshotAt = '2000-01-01T00:00:00.000Z'
    let statusCalls = 0
    let reportCalls = 0
    let scenario = 'success'
    let holdStatus = false
    let releaseStatus
    await page.route('**/api/private-jira/status', async route => {
      statusCalls++
      const response = { connected: true, expiresAt: null, snapshotAt }
      if (holdStatus) { holdStatus = false; await new Promise(resolve => { releaseStatus = resolve }) }
      await route.fulfill({ json: response })
    })
    await page.route('**/api/projects', route => route.fulfill({ json: { projects: [{ key: 'LOCAL', name: '합성 프로젝트' }] } }))
    await page.route('**/api/reports/weekly', async route => {
      reportCalls++
      await new Promise(resolve => setTimeout(resolve, 250))
      if (scenario === 'fail') { snapshotAt = ''; return route.fulfill({ status: 502, json: { message: '합성 전체 조회 실패' } }) }
      snapshotAt = `2026-12-21T03:00:0${reportCalls}.000Z`
      const issues = scenario === 'empty' ? [] : [{ key: 'LOCAL-1', project: { key: 'LOCAL', name: '합성 프로젝트' }, summary: `최신 합성 업무 ${reportCalls}`, status: 'todo', sourceStatus: '재오픈', assignee: null, discipline: null, updatedAt: snapshotAt, dueDate: '2026-12-21' }]
      await route.fulfill({ json: buildWeeklyReport(issues, route.request().postDataJSON(), { dataAsOf: snapshotAt, generatedAt: snapshotAt }) })
    })
    await page.goto(baseURL + '/ai-report')
    await page.waitForLoadState('networkidle')
    const projectRetry = page.getByRole('button', { name: '프로젝트 다시 불러오기', exact: true })
    if (await projectRetry.isVisible()) await projectRetry.click()
    await expect(page.getByRole('checkbox', { name: '합성 프로젝트', exact: true })).toBeVisible()
    await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
    for (const [field, value] of [['표 제목', '합성 검증 TO'], ['1행 구분', '합성 팀'], ['1행 역할', 'FE'], ['1행 업무 내용', '합성 업무'], ['1행 TO', '1']]) await page.getByLabel(`기본 양식 ${field}`, { exact: true }).fill(value)
    for (const period of ['previous', 'current']) {
      await page.locator(`#${period}-start`).fill(periods[period].startDate)
      await page.locator(`#${period}-end`).fill(periods[period].endDate)
    }
    await page.getByRole('button', { name: '보고서 생성', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByText('Jira 전체 재조회 후 보고서를 생성하는 중입니다.', { exact: false })).toBeVisible()
    const during = statusCalls
    await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
    assert.equal(statusCalls, during)
    const editor = page.getByLabel('Markdown 편집', { exact: true })
    await expect(editor).toHaveValue(/최신 합성 업무 1/)
    await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
    await page.waitForLoadState('networkidle')
    await expect(editor).toHaveValue(/최신 합성 업무 1/)
    holdStatus = true
    await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
    await expect.poll(() => Boolean(releaseStatus)).toBe(true)
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    await expect(editor).toHaveValue(/최신 합성 업무 2/)
    releaseStatus()
    await page.waitForLoadState('networkidle')
    await expect(editor).toHaveValue(/최신 합성 업무 2/)
    const edited = (await editor.inputValue()) + '\n\n## 합성 사용자 메모'
    await editor.fill(edited)
    scenario = 'fail'
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    assert.equal(reportCalls, 2)
    await page.getByRole('button', { name: '덮어쓰고 생성', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('기존 초안은 최신 조회 결과가 아니므로')
    await expect(editor).toHaveValue(edited)
    await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
    await page.waitForLoadState('networkidle')
    await expect(editor).toHaveValue(edited)
    scenario = 'empty'
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    await page.getByRole('button', { name: '덮어쓰고 생성', exact: true }).click()
    await expect(page.getByTestId('source-current')).toHaveText('해당 기간 업무 없음')
    await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
    await page.waitForLoadState('networkidle')
    await expect(page.getByTestId('source-current')).toHaveText('해당 기간 업무 없음')
    assert.equal(reportCalls, 4)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    result.widths.push({ width, status: 'passed' })
    await page.close()
    console.log(`${width}px: 전체 재조회 안내·중복 방지·오래된 상태 응답 무시·실패 시 편집 초안 보존·빈 결과 통과`)
  }
  result.status = 'passed'
} catch (error) { result.status = 'failed'; result.error = String(error); console.error(error); process.exitCode = 1 }
finally {
  await browser.close(); result.completedAt = new Date().toISOString()
  await mkdir('docs/evidence', { recursive: true })
  await writeFile('docs/evidence/fresh-report-results.json', JSON.stringify(result, null, 2) + '\n')
}
