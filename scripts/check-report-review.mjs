import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { tsImport } from 'tsx/esm/api'
import { mkdir, writeFile } from 'node:fs/promises'

const { buildWeeklyReport } = await tsImport('../shared/reports.ts', import.meta.url)
const baseURL = process.env.LAYOUT_BASE_URL || 'http://127.0.0.1:3219'
const dataAsOf = '2026-12-21T03:00:00.000Z'
const periods = { previous: { startDate: '2026-12-14', endDate: '2026-12-18' }, current: { startDate: '2026-12-21', endDate: '2026-12-25' } }
const base = { project: { key: 'HUB', name: '가상 프로젝트' }, status: 'todo', sourceStatus: '재오픈', assignee: null, discipline: 'BE', updatedAt: dataAsOf }
const issues = [
  { ...base, key: 'HUB-101', summary: '[검토] 완료 점검', status: 'done', sourceStatus: '배포 완료', dueDate: '2026-12-18' },
  { ...base, key: 'HUB-102', summary: '[검토] 재오픈 점검', dueDate: '2026-12-21' },
  { ...base, key: 'HUB-103', summary: '[검토] 홀딩 점검', status: 'unknown', sourceStatus: '홀딩', dueDate: '2026-12-22' },
  { ...base, key: 'HUB-104', summary: '합성 기한 확인 업무', assignee: { id: 'synthetic-reviewer', displayName: '가상 검토자' } },
  { ...base, key: 'HUB-105', summary: '합성 이전 기간 업무', dueDate: '2026-12-13' },
  { ...base, key: 'HUB-106', summary: '합성 공백 날짜 업무', dueDate: '2026-12-19' },
  { ...base, key: 'HUB-107', summary: '합성 이후 기간 업무', dueDate: '2026-12-26' },
]
const evidence = { status: 'running', startedAt: new Date().toISOString(), completedAt: null, widths: [], limits: ['합성 데이터·Mock 개발 서버·Chromium', '실제 Jira 누락 대조·사용자 직접 인수·타 도구 정확도 비교 미실행'] }
const browser = await chromium.launch()
try {
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    let scenario = 'base'
    await page.route('**/api/reports/weekly', async route => {
      if (scenario === 'fail') return route.fulfill({ status: 503, json: { message: '합성 오류' } })
      await new Promise(resolve => setTimeout(resolve, 250))
      await route.fulfill({ json: buildWeeklyReport(scenario === 'empty' ? [] : issues, route.request().postDataJSON(), { dataAsOf, generatedAt: dataAsOf }) })
    })
    await page.goto(baseURL + '/ai-report')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: '샘플 TO 채우기', exact: true }).click()
    for (const period of ['previous', 'current']) {
      await page.locator(`#${period}-start`).fill(periods[period].startDate)
      await page.locator(`#${period}-end`).fill(periods[period].endDate)
    }
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    await expect(page.getByText('보고서를 생성하는 중입니다.', { exact: false })).toBeVisible()
    const review = page.getByRole('heading', { name: '보고서에서 제외된 업무 확인', exact: true }).locator('..')
    await expect(review).toBeVisible()
    await expect(page.getByTestId('excluded-undated')).toContainText('전체 1건')
    await expect(page.getByTestId('excluded-outside')).toContainText('전체 3건')
    await expect(page.getByTestId('excluded-undated')).toContainText('가상 검토자')
    await expect(page.getByTestId('excluded-outside')).toContainText('HUB-106')
    const preview = page.getByRole('region', { name: '미리보기', exact: true })
    await expect(preview).toContainText('상태: 완료 (원본: 배포 완료) / 담당: 미지정')
    await expect(preview).toContainText('상태: 예정 (원본: 재오픈) / 담당: 미지정')
    await expect(preview).toContainText('상태: 미분류 (원본: 홀딩) / 담당: 미지정')
    const editor = page.getByLabel('Markdown 편집', { exact: true })
    const original = await editor.inputValue()
    const search = page.getByLabel('제외 업무 검색', { exact: true })
    for (const [query, count] of [['hub-104', 1], ['가상 검토자', 1], ['재오픈', 4], ['2026-12-19', 1], ['일치하지 않는 검색어', 0]]) {
      await search.fill(query)
      await expect(page.locator('#excluded-search-result')).toContainText(`검색 결과 ${count}건`)
      assert.equal(await editor.inputValue(), original)
    }
    await search.fill('')
    const summary = page.getByTestId('excluded-outside').locator('summary')
    await summary.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('excluded-outside').locator('ul')).not.toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('excluded-outside').locator('ul')).toBeVisible()
    for (const name of ['Markdown 복사', '서식 복사', '일반 텍스트 복사']) {
      await page.getByRole('button', { name, exact: true }).click()
      const copied = await page.evaluate(() => navigator.clipboard.readText())
      const plain = copied.replaceAll('\\', '')
      assert.ok(plain.includes('원본: 재오픈') && plain.includes('원본: 배포 완료'), `${name}: 원본 상태 유지`)
      assert.ok(!copied.includes('완료담당:') && !copied.includes('합성 기한 확인 업무') && !copied.includes('합성 공백 날짜 업무'))
    }
    await page.locator('#current-end').fill('2026-12-24')
    await expect(page.getByText('선택 조건이 생성 당시와 다릅니다.', { exact: false })).toBeVisible()
    await expect(page.getByTestId('excluded-outside')).toContainText('전체 3건')
    await page.locator('#current-end').fill(periods.current.endDate)
    scenario = 'fail'
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('기존 초안은 유지됩니다.')
    assert.equal(await editor.inputValue(), original)
    await expect(review).toBeVisible()
    scenario = 'empty'
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    await expect(review).toContainText('기한 사유로 제외된 업무가 없습니다.')
    await expect(page.locator('#excluded-search-result')).toContainText('검색 결과 0건 / 제외 업무 0건')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    assert.deepEqual(errors, [])
    await context.close()
    evidence.widths.push({ width, status: 'passed' })
    console.log(`${width}px: 제외 근거·검색·원본 상태·3종 복사·조건 변경·로딩/오류/빈 결과·키보드 통과`)
  }
  evidence.status = 'passed'
} catch (error) {
  evidence.status = 'failed'; evidence.error = String(error); console.error(error); process.exitCode = 1
} finally {
  await browser.close()
  evidence.completedAt = new Date().toISOString()
  await mkdir('docs/evidence', { recursive: true })
  await writeFile('docs/evidence/report-review-results.json', JSON.stringify(evidence, null, 2) + '\n')
}
