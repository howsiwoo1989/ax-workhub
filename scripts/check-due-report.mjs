import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { tsImport } from 'tsx/esm/api'
import { mkdir, writeFile } from 'node:fs/promises'
const { buildWeeklyReport } = await tsImport('../shared/reports.ts', import.meta.url)
const baseURL = process.env.LAYOUT_BASE_URL || 'http://127.0.0.1:3010'
const dataAsOf = '2026-12-18T03:00:00.000Z'
const periods = { previous: { startDate: '2026-12-14', endDate: '2026-12-18' }, current: { startDate: '2026-12-21', endDate: '2026-12-25' } }
const base = { project: { key: 'HUB', name: '가상 프로젝트 A' }, status: 'done', sourceStatus: '완료', assignee: { id: 'mock-check', displayName: '가상 담당자 A' }, discipline: 'BE', updatedAt: dataAsOf }
const issues = [
  { ...base, key: 'HUB-101', summary: '[가상 A] BE 화면 연동', dueDate: '2026-12-21' },
  { ...base, key: 'WEB-101', project: { key: 'WEB', name: '가상 프로젝트 B' }, summary: '[가상 A] BE 화면 연동', dueDate: '2026-12-22' },
  { ...base, key: 'HUB-102', summary: '[가상 B] API 점검', dueDate: '2026-12-25' },
  { ...base, key: 'HUB-103', summary: '태그 없는 점검', dueDate: '2026-12-21' },
  { ...base, key: 'HUB-104', summary: '[가상 A] 전주 검토', dueDate: '2026-12-18' },
  { ...base, key: 'HUB-105', summary: '[가상 B] 기한 확인' },
  { ...base, key: 'HUB-106', summary: '[가상 C] 기간 밖 점검', dueDate: '2027-01-31' },
]
const browser = await chromium.launch()
const result = { startedAt: new Date().toISOString(), completedAt: null, status: 'running', widths: [], limits: ['합성 업무·담당자만 사용', '실제 Jira 기한 응답·사용자 인수는 대기'] }
try {
  const response = await fetch(baseURL + '/api/reports/weekly', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(periods) })
  assert.equal(response.status, 200)
  assert.equal((await response.json()).basis, 'dueDate')
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/api/reports/weekly', route => route.fulfill({ json: buildWeeklyReport(issues, route.request().postDataJSON(), { dataAsOf, generatedAt: dataAsOf }) }))
    await page.goto(baseURL + '/ai-report')
    await page.waitForLoadState('networkidle')
    await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
    for (const [field, value] of [['표 제목', '가상 TO'], ['1행 구분', '가상 팀'], ['1행 역할', 'BE'], ['1행 업무 내용', '가상 업무'], ['1행 TO', '1']]) await page.getByLabel(`기본 양식 ${field}`, { exact: true }).fill(value)
    for (const [id, value] of [['previous-start', periods.previous.startDate], ['previous-end', periods.previous.endDate], ['current-start', periods.current.startDate], ['current-end', periods.current.endDate]]) await page.locator(`#${id}`).fill(value)
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    await expect(page.getByTestId('source-current')).toHaveText('HUB-101, HUB-102, HUB-103, WEB-101')
    await expect(page.getByTestId('diagnostic-current')).toContainText('포함 4건')
    await expect(page.getByTestId('diagnostic-current')).toContainText('이미 등록된 기한 업무도 포함')
    const preview = page.getByRole('region', { name: '미리보기' })
    await expect(preview).not.toContainText('가상 프로젝트 A')
    await expect(preview).not.toContainText('가상 프로젝트 B')
    await expect(preview.getByRole('heading', { name: '기한 미지정', exact: true })).toHaveCount(0)
    await expect(preview).not.toContainText('기한 확인')
    await expect(preview).toContainText('제목 태그 없음')
    const currentHtml = await preview.evaluate(region => {
      const heading = [...region.querySelectorAll('h2')].find(node => node.textContent.startsWith('금주업무'))
      let html = ''; let node = heading.nextElementSibling
      while (node && node.tagName !== 'H2') { html += node.outerHTML; node = node.nextElementSibling }
      return html
    })
    assert.equal((currentHtml.match(/<strong>\[가상 A\]<\/strong>/g) ?? []).length, 1)
    assert.equal((currentHtml.match(/<li><strong>BE 화면 연동<\/strong>/g) ?? []).length, 2)
    for (const name of ['Markdown 복사', '서식 복사', '일반 텍스트 복사']) {
      await page.getByRole('button', { name, exact: true }).click()
      const copied = await page.evaluate(() => navigator.clipboard.readText())
      assert.ok(copied.includes('기한(duedate)'))
      assert.ok(copied.includes('BE 화면 연동'))
      assert.ok(!copied.includes('이 기간에 포함') && !/기간 이전 \d+건/.test(copied))
      assert.ok(!copied.includes('기한 미지정') && !copied.includes('기한 확인'))
      assert.ok(!copied.includes('가상 프로젝트 A') && !copied.includes('가상 프로젝트 B'))
      if (name === 'Markdown 복사') assert.ok(copied.includes('- **BE 화면 연동** (BE)'))
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    assert.deepEqual(errors, [])
    await context.close()
    result.widths.push({ width, status: 'passed' })
    console.log(`${width}px: 금요일 조회의 다음 주 기한·태그 묶음·프로젝트명 숨김·동일 제목 보존·미지정·3종 복사 통과`)
  }
  result.status = 'passed'
} catch (error) { result.status = 'failed'; result.error = String(error); console.error(error); process.exitCode = 1 }
finally {
  result.completedAt = new Date().toISOString()
  await browser.close(); await mkdir('docs/evidence', { recursive: true })
  await writeFile('docs/evidence/due-report-results.json', JSON.stringify(result, null, 2) + '\n')
}
