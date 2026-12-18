import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { tsImport } from 'tsx/esm/api'
import { mkdir, writeFile } from 'node:fs/promises'
const { mapJiraIssues } = await tsImport('../shared/private-jira.ts', import.meta.url)
const { buildWeeklyReport } = await tsImport('../shared/reports.ts', import.meta.url)
const baseURL = process.env.JIRA_BASE_URL || 'http://127.0.0.1:3100'
const labels = [['기획'], ['프론트엔드'], ['백엔드'], ['프론트엔드', '백엔드'], ['기획', '백엔드'], [], ['합성 일반 태그']]
const normalized = mapJiraIssues(labels.map((values, index) => ({ key: `LOCAL-${index + 1}`, fields: { summary: '합성 직무 검증 업무', project: { key: 'LOCAL', name: '합성 직무 검증' }, status: { name: '합성 검토', statusCategory: { key: 'unknown' } }, assignee: null, updated: '2026-12-16T10:00+0900', duedate: '2026-12-16', labels: values } })))
const dataAsOf = '2026-12-18T00:00:00.000Z'
const snapshot = { ...normalized, dataAsOf, complete: true }
const counts = { total: 7, todo: 0, in_progress: 0, done: 0, unknown: 7 }
const result = { startedAt: new Date().toISOString(), completedAt: null, status: 'running', widths: [], limits: ['합성 레이블 응답만 사용', '실제 Jira 필드 응답·재조회는 사용자 검수 대기'] }
const browser = await chromium.launch()
try {
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => { window.__writes = []; const originalWrite = Storage.prototype.setItem
      Storage.prototype.setItem = function(key, value) { window.__writes.push({ key, value }); return originalWrite.call(this, key, value) } })
    await page.route('**/api/private-jira/status', route => route.fulfill({ json: { connected: true, expiresAt: null, snapshotAt: dataAsOf } }))
    await page.route('**/api/projects', route => route.fulfill({ json: { projects: [snapshot.issues[0].project] } }))
    await page.route('**/api/issues*', route => route.fulfill({ json: snapshot }))
    await page.route('**/api/dashboard*', route => route.fulfill({ json: { counts, projects: [{ project: snapshot.issues[0].project, counts }], dataAsOf, duplicateCount: 0 } }))
    await page.route('**/api/reports/weekly', route => route.fulfill({ json: buildWeeklyReport(snapshot.issues, route.request().postDataJSON(), { dataAsOf, generatedAt: dataAsOf }) }))
    await page.goto(baseURL + '/dashboard')
    await expect(page.getByRole('button', { name: 'Jira 연결됨', exact: true })).toBeVisible()
    // 첫 SSR의 실제 무세션 오류는 브라우저의 합성 응답 재조회로 대체합니다.
    await page.getByRole('button', { name: '새로고침', exact: true }).click()
    const rows = page.getByTestId('issue-row')
    await expect(rows).toHaveCount(7)
    for (const [key, text] of [['1', '기획'], ['2', 'FE'], ['3', 'BE'], ['4', 'FE/BE'], ['5', '기획과 개발 레이블이 함께 선택'], ['6', '비어 있거나 전달되지'], ['7', '기획·프론트엔드·백엔드가 없습니다']]) {
      await expect(rows.filter({ hasText: `LOCAL-${key}` })).toContainText(text)
    }
    async function navigate(name) {
      if (width === 375) await page.getByRole('button', { name: '메뉴 열기' }).click()
      const nav = width === 375 ? page.getByRole('dialog') : page.getByRole('navigation', { name: '주 메뉴' })
      await nav.getByRole('link', { name, exact: name !== '주간 보고서' }).click()
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    }
    await navigate('AI 어시스턴트')
    await page.getByRole('button', { name: '초안 만들기', exact: true }).click()
    await expect(page.locator('#assistant-draft')).toHaveValue(/직무: 기획/)
    await expect(page.locator('#assistant-draft')).toHaveValue(/직무: FE\/BE/)
    await expect(page.locator('.assistant-evidence')).toContainText('기획과 개발 레이블이 함께 선택')
    await navigate('주간 보고서')
    await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
    for (const [field, value] of [['표 제목', '합성 TO'], ['1행 구분', '가상 팀'], ['1행 역할', '기획'], ['1행 업무 내용', '가상 업무'], ['1행 TO', '1']]) await page.getByLabel(`기본 양식 ${field}`, { exact: true }).fill(value)
    await page.getByRole('button', { name: '기본 양식 저장', exact: true }).click()
    for (const [id, value] of [['previous-start', '2026-12-07'], ['previous-end', '2026-12-13'], ['current-start', '2026-12-14'], ['current-end', '2026-12-20']]) await page.locator(`#${id}`).fill(value)
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    const editor = page.getByLabel('Markdown 편집', { exact: true })
    await expect(editor).toHaveValue(/\(기획\)/)
    await expect(editor).toHaveValue(/\(FE\/BE\)/)
    await expect(editor).toHaveValue(/기획과 개발 레이블이 함께 선택/)
    assert.ok(!(await editor.inputValue()).includes('합성 일반 태그'))
    assert.equal(await page.evaluate(() => window.__writes.every(entry => entry.key === 'nuxt-color-mode' || entry.key === 'ax-workhub.to-template.v1')), true)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    assert.deepEqual(errors, [])
    await context.close()
    result.widths.push({ width, status: 'passed' })
    console.log(`${width}px: 기획·FE·BE·FE/BE·누락/미등록/충돌 표시·보고서·어시스턴트·저장 차단 통과`)
  }
  result.status = 'passed'
} catch (error) { result.status = 'failed'; result.error = String(error); console.error(error); process.exitCode = 1 }
finally {
  result.completedAt = new Date().toISOString()
  await browser.close()
  await mkdir('docs/evidence', { recursive: true })
  await writeFile('docs/evidence/labels-results.json', JSON.stringify(result, null, 2) + '\n')
}
