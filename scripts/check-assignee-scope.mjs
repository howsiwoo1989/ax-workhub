import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const baseURL = process.env.LAYOUT_BASE_URL || 'http://127.0.0.1:3235'
const issues = (await (await fetch(baseURL + '/api/issues')).json()).issues
const owner = issues.find(issue => issue.assignee && ['todo', 'in_progress'].includes(issue.status)).assignee
const excluded = issues.filter(issue => issue.assignee?.id === owner.id)
const active = issues.filter(issue => ['todo', 'in_progress'].includes(issue.status)).length
const handoff = excluded.filter(issue => ['todo', 'in_progress'].includes(issue.status)).length
const browser = await chromium.launch()
const result = { status: 'running', widths: [], limits: ['합성 Mock·Chromium', '실계정 직접 UAT·퇴사 판별·운영 효과 미검증'] }
async function navigate(page, width, path) {
  if (width < 1024) {
    await page.getByRole('button', { name: '메뉴 열기', exact: true }).click()
    await page.getByRole('dialog').locator(`a[href="${path}"]`).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  } else await page.getByRole('navigation', { name: '주 메뉴' }).locator(`a[href="${path}"]`).click()
  await page.waitForURL('**' + path); await page.waitForLoadState('networkidle')
}
try {
  await mkdir('.cache/pm054-evidence', { recursive: true })
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(baseURL + '/settings'); await page.waitForLoadState('networkidle')
    const form = page.getByRole('heading', { name: '담당자 집계 제외 설정', exact: true }).locator('..')
    await expect(form.getByRole('checkbox')).toHaveCount(new Set(issues.flatMap(issue => issue.assignee ? [issue.assignee.id] : [])).size)
    await form.getByRole('checkbox', { name: owner.displayName, exact: true }).focus(); await page.keyboard.press('Space')
    await page.getByRole('button', { name: '담당자 제외 설정 적용', exact: true }).click()
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ax-workhub.assignee-exclusions.v1.mock')))
    assert.deepEqual(saved, { version: 1, source: 'mock', ids: [owner.id] })
    await navigate(page, width, '/resource')
    await expect(page.locator('.metric-card strong').first()).toHaveText(String(active - handoff))
    await expect(page.getByRole('region', { name: '인수인계 점검', exact: true }).locator('.issue-row')).toHaveCount(handoff)
    await expect(page.locator('.resource-table button', { hasText: owner.displayName })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '담당자 미지정', exact: true })).toBeVisible()
    await page.locator('.exclusion-notice summary').click()
    await expect(page.locator('.exclusion-notice li')).toHaveCount(excluded.length)
    await page.locator('#resource-project').selectOption('LAB')
    const labExcluded = excluded.filter(issue => issue.project.key === 'LAB').length
    if (!labExcluded) await expect(page.locator('.exclusion-notice')).toHaveCount(0)
    await page.locator('#resource-project').selectOption('')
    await page.screenshot({ path: `.cache/pm054-evidence/resource-${width}.png`, fullPage: true })
    await navigate(page, width, '/ai-report')
    await page.getByRole('button', { name: '샘플 TO 채우기', exact: true }).click()
    const reportResponse = page.waitForResponse(response => response.url().endsWith('/api/reports/weekly') && response.ok())
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    const editor = page.getByLabel('Markdown 편집', { exact: true })
    await expect(editor).toBeVisible()
    const reportPayload = await (await reportResponse).json()
    assert.ok(reportPayload.assigneeExcludedIssues.length === excluded.length)
    assert.ok([...reportPayload.sourceIssues.previous, ...reportPayload.sourceIssues.current, ...reportPayload.completionReview.candidates.previous.map(c => c.issue), ...reportPayload.completionReview.candidates.current.map(c => c.issue)].every(issue => issue.assignee?.id !== owner.id))
    await editor.fill('제외 설정 변경 전 합성 편집 메모')
    await navigate(page, width, '/settings')
    await page.getByRole('button', { name: '담당자 제외 설정 모두 해제', exact: true }).click()
    await navigate(page, width, '/ai-report')
    await expect(editor).toHaveValue('제외 설정 변경 전 합성 편집 메모')
    await expect(page.getByText(/선택 조건이 생성 당시와 다릅니다/)).toBeVisible()
    await navigate(page, width, '/settings')
    await form.getByRole('checkbox', { name: owner.displayName, exact: true }).check()
    await page.getByRole('button', { name: '담당자 제외 설정 적용', exact: true }).click()
    await navigate(page, width, '/ai-assistant')
    await page.locator('input[name="assistant-template"][value="summary"]').check()
    await page.locator('select').filter({ has: page.locator('option[value="all"]') }).selectOption('all')
    await page.getByRole('button', { name: '초안 만들기', exact: true }).click()
    await expect(page.locator('#assistant-draft')).toBeVisible()
    assert.ok(!(await page.locator('#assistant-draft').inputValue()).includes(owner.displayName))
    await page.locator('.exclusion-notice summary').click()
    await expect(page.locator('.exclusion-notice li')).toHaveCount(excluded.length)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    // 저장한 제외 ID는 새로고침 후 복원되며 명시 해제로만 삭제합니다.
    await page.goto(baseURL + '/settings'); await page.waitForLoadState('networkidle')
    await expect(form.getByRole('checkbox', { name: owner.displayName, exact: true })).toBeChecked()
    const allStorage = JSON.stringify(await page.evaluate(() => ({ ...localStorage })))
    assert.ok(!allStorage.includes(owner.displayName) && !allStorage.includes(excluded[0].summary))
    await navigate(page, width, '/resource')
    await expect(page.locator('.metric-card strong').first()).toHaveText(String(active - handoff))
    await navigate(page, width, '/settings')
    await page.getByRole('button', { name: '담당자 제외 설정 모두 해제', exact: true }).click()
    await page.reload(); await page.waitForLoadState('networkidle')
    await expect(form.getByRole('checkbox', { name: owner.displayName, exact: true })).not.toBeChecked()
    assert.equal(await page.evaluate(() => localStorage.getItem('ax-workhub.assignee-exclusions.v1.mock')), null)
    await navigate(page, width, '/resource')
    await expect(page.locator('.metric-card strong').first()).toHaveText(String(active))
    await expect(page.getByRole('region', { name: '인수인계 점검', exact: true })).toHaveCount(0)
    assert.deepEqual(errors, [])
    result.widths.push(width)
    await context.close()
  }
  result.status = 'passed'; console.log(JSON.stringify(result))
} finally {
  await browser.close()
  await writeFile('.cache/pm054-evidence/assignee-scope-results.json', JSON.stringify(result, null, 2))
}
