import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const baseURL = process.env.LAYOUT_BASE_URL || 'http://127.0.0.1:3221'
const request = { previous: { startDate: '2026-12-14', endDate: '2026-12-20' }, current: { startDate: '2026-12-21', endDate: '2026-12-27' } }
const before = await (await fetch(baseURL + '/api/issues')).json()
const response = await fetch(baseURL + '/api/reports/weekly', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request) })
assert.equal(response.status, 200)
const payload = await response.json()
assert.equal(payload.completionReview.state, 'ready')
assert.deepEqual(payload.completionReview.candidates.previous.map(candidate => candidate.issue.key), ['WEB-1'])
const browser = await chromium.launch()
const result = { status: 'running', startedAt: new Date().toISOString(), completedAt: null, widths: [], limits: ['합성 이력·Mock API·Chromium', '실제 Jira 완료 이력 조회/권한·사용자 직접 검수·운영 효과 미검증'] }
async function navigate(page, width, label) {
  const path = label === '프로젝트' ? '/projects' : '/ai-report'
  if (width < 1024) {
    await page.getByRole('button', { name: '메뉴 열기', exact: true }).click()
    await page.getByRole('dialog').locator(`a[href="${path}"]`).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  } else await page.getByRole('navigation', { name: '주 메뉴' }).locator(`a[href="${path}"]`).click()
  await page.waitForURL('**' + path)
  await page.waitForLoadState('networkidle')
}
try {
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
      window.__completionStorageWrites = []
      const original = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) { window.__completionStorageWrites.push(String(value)); return original.call(this, key, value) }
    })
    await page.goto(baseURL + '/ai-report')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: '샘플 TO 채우기', exact: true }).click()
    for (const period of ['previous', 'current']) {
      await page.locator(`#${period}-start`).fill(request[period].startDate)
      await page.locator(`#${period}-end`).fill(request[period].endDate)
    }
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    const review = page.getByRole('heading', { name: '기한 본문에서 빠진 완료 업무 검토', exact: true }).locator('..')
    const checkbox = review.getByRole('checkbox', { name: /WEB-1/ })
    const add = review.getByRole('button', { name: '선택 업무 본문에 반영', exact: true })
    await expect(checkbox).toBeVisible()
    await expect(checkbox).not.toBeChecked()
    await expect(add).toBeDisabled()
    const editor = page.getByLabel('Markdown 편집', { exact: true })
    const original = await editor.inputValue()
    assert.ok(!original.includes('사용자 확인 완료 업무') && !original.includes('검색 화면 개선'))
    const source = await page.locator('.report-evidence').innerText()
    const edited = original + '\n\n## 합성 사용자 메모\n기존 편집을 보존합니다.'
    await editor.fill(edited)
    await checkbox.focus()
    await page.keyboard.press('Space')
    await add.click()
    await expect(editor).toHaveValue(/사용자 확인 완료 업무/)
    const appended = await editor.inputValue()
    assert.ok(appended.startsWith(edited))
    assert.equal(appended.replaceAll('\\', '').split('WEB-1').length - 1, 1)
    await expect(checkbox).toBeDisabled()
    await expect(add).toBeDisabled()
    assert.equal(await page.locator('.report-evidence').innerText(), source)
    for (const name of ['Markdown 복사', '서식 복사', '일반 텍스트 복사']) {
      await page.getByRole('button', { name, exact: true }).click()
      const copied = (await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\\', '')
      assert.ok(copied.includes('사용자 확인 완료 업무') && copied.includes('WEB-1') && copied.includes('완료 전환:'))
      assert.ok(copied.includes('합성 사용자 메모'))
    }
    await navigate(page, width, '프로젝트')
    await navigate(page, width, '주간 보고서')
    await expect(editor).toHaveValue(appended)
    await expect(checkbox).toBeDisabled()
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    await page.getByRole('button', { name: '덮어쓰고 생성', exact: true }).click()
    await expect(editor).not.toHaveValue(/사용자 확인 완료 업무/)
    await expect(checkbox).toBeEnabled()
    await expect(checkbox).not.toBeChecked()
    await page.locator('#current-end').fill('2026-12-26')
    await expect(checkbox).toBeDisabled()
    await expect(review).toContainText('조건이 바뀌었습니다.')
    await page.locator('#current-end').fill(request.current.endDate)
    let scenario = 'unavailable'
    await page.route('**/api/reports/weekly', route => {
      const copy = structuredClone(payload)
      if (scenario === 'partial') { copy.completionReview.state = 'partial'; copy.completionReview.uncheckedIssueKeys = ['HUB-7'] }
      else {
        copy.completionReview.candidates = { previous: [], current: [] }
        copy.completionReview.state = scenario === 'empty' ? 'ready' : scenario
        if (scenario !== 'empty') copy.completionReview.dataAsOf = null
      }
      return route.fulfill({ json: copy })
    })
    for (const [value, text] of [['unavailable', '후보 0건이라는 뜻이 아닙니다.'], ['failed', '완료 실적 없음으로 판단하지 않습니다.'], ['partial', '전체 완료 실적이 아닙니다.'], ['empty', '조건에 맞는 추가 후보가 없습니다.']]) {
      scenario = value
      await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
      await expect(review).toContainText(text)
      if (value === 'partial') await expect(checkbox).toBeVisible()
      else await expect(checkbox).toHaveCount(0)
      await expect(editor).not.toHaveValue('')
    }
    assert.equal(await page.evaluate(() => window.__completionStorageWrites.some(value => value.includes('WEB-1') || value.includes('mock-web-completion'))), false)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    assert.deepEqual(errors, [])
    await context.close()
    result.widths.push({ width, status: 'passed' })
    console.log(`${width}px: 완료 후보 선택·중복 방지·편집/근거 보존·3종 복사·화면 이동·재생성·미조회/실패/부분/빈 결과 통과`)
  }
  assert.deepEqual(await (await fetch(baseURL + '/api/issues')).json(), before)
  result.status = 'passed'
} catch (error) { result.status = 'failed'; result.error = String(error); console.error(error); process.exitCode = 1 }
finally {
  await browser.close(); result.completedAt = new Date().toISOString()
  await mkdir('docs/evidence', { recursive: true })
  await writeFile('docs/evidence/completion-review-results.json', JSON.stringify(result, null, 2) + '\n')
}
