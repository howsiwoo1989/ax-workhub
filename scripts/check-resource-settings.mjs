import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const baseURL = process.env.LAYOUT_BASE_URL || 'http://127.0.0.1:3233'
const jiraURL = process.env.JIRA_BASE_URL
const browser = await chromium.launch()
await mkdir('.cache/pm053-evidence', { recursive: true })
const results = { status: 'running', widths: [], localSynthetic: false, limits: ['Chromium·합성 데이터 검증', '실계정 Jira 직접 UAT·운영 효과 미측정'] }
async function navigate(page, width, path) {
  if (width < 1024) {
    await page.getByRole('button', { name: '메뉴 열기', exact: true }).click()
    await page.getByRole('dialog').locator(`a[href="${path}"]`).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  } else await page.getByRole('navigation', { name: '주 메뉴' }).locator(`a[href="${path}"]`).click()
  await page.waitForURL('**' + path)
  await page.waitForLoadState('networkidle')
}
async function noOverflow(page) { assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)) }
try {
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(baseURL + '/resource')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('.metric-card strong').first()).toHaveText('11')
    await expect(page.locator('.metric-card strong').nth(3)).toHaveText('3')
    await page.getByRole('button', { name: '담당자 미지정', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#resource-detail .issue-row')).toHaveCount(3)
    await page.locator('#resource-project').selectOption('WEB')
    assert.ok((await page.locator('.source-note').allTextContents()).join('').includes('전체 3건'))
    await expect(page.locator('#resource-detail .issue-row')).toHaveCount(0)
    await noOverflow(page)
    await page.screenshot({ path: `.cache/pm053-evidence/resource-${width}.png`, fullPage: true })
    await navigate(page, width, '/settings')
    await page.locator('#settings-project').selectOption('WEB')
    await page.locator('#settings-completion').uncheck()
    await page.locator('#settings-tone').selectOption('direct')
    await page.getByRole('button', { name: '기본 설정 저장', exact: true }).click()
    await page.reload()
    await expect(page.locator('#settings-project')).toHaveValue('WEB')
    await expect(page.locator('#settings-completion')).not.toBeChecked()
    await expect(page.locator('#settings-tone')).toHaveValue('direct')
    await noOverflow(page)
    await page.screenshot({ path: `.cache/pm053-evidence/settings-${width}.png`, fullPage: true })
    await navigate(page, width, '/ai-report')
    await expect(page.locator('.report-projects input[value="WEB"]')).toBeChecked()
    await page.getByRole('button', { name: '샘플 TO 채우기', exact: true }).click()
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    const editor = page.getByLabel('Markdown 편집', { exact: true })
    await expect(editor).toBeVisible()
    await expect(page.locator('#completion-review-region')).toBeHidden()
    await page.getByRole('button', { name: '완료 업무 후보 검토 표시', exact: true }).click()
    await expect(page.locator('#completion-review-region')).toBeVisible()
    await editor.fill('합성 편집 보존 확인')
    await navigate(page, width, '/settings')
    await page.evaluate(() => localStorage.setItem('synthetic-preserve', 'keep'))
    await page.getByRole('button', { name: '기본 설정 초기화', exact: true }).click()
    assert.equal(await page.evaluate(() => localStorage.getItem('synthetic-preserve')), 'keep')
    assert.equal(await page.evaluate(() => localStorage.getItem('ax-workhub.preferences.v1')), null)
    await expect(page.locator('#settings-project')).toHaveValue('')
    await navigate(page, width, '/ai-report')
    await expect(editor).toHaveValue('합성 편집 보존 확인')
    await expect(page.locator('.report-projects input[value="WEB"]')).toBeChecked()
    await page.getByRole('button', { name: '저장한 기본 설정 적용', exact: true }).click()
    await expect(page.locator('.report-projects input[value="WEB"]')).not.toBeChecked()
    await expect(editor).toHaveValue('합성 편집 보존 확인')
    await navigate(page, width, '/settings')
    await page.locator('#settings-project').selectOption('HUB')
    await page.locator('#settings-tone').selectOption('direct')
    await page.getByRole('button', { name: '기본 설정 저장', exact: true }).click()
    await navigate(page, width, '/ai-assistant')
    await expect(page.locator('select').filter({ has: page.locator('option[value="HUB"]') })).toHaveValue('HUB')
    const tone = page.locator('select').filter({ has: page.locator('option[value="direct"]') })
    await expect(tone).toHaveValue('direct')
    await page.locator('select').filter({ has: page.locator('option[value="all"]') }).selectOption('all')
    await page.getByRole('button', { name: '초안 만들기', exact: true }).click()
    await expect(page.locator('#assistant-draft')).toBeVisible()
    await page.locator('#assistant-draft').fill('합성 어시스턴트 편집')
    await tone.selectOption('channel')
    await page.getByRole('button', { name: '저장한 기본 설정 적용', exact: true }).click()
    await expect(tone).toHaveValue('direct')
    await expect(page.locator('#assistant-draft')).toHaveValue('합성 어시스턴트 편집')
    await noOverflow(page)
    // 재조회 오류·빈 목록·로딩을 명시적으로 재현합니다.
    await navigate(page, width, '/resource')
    await page.route('**/api/issues', route => route.fulfill({ status: 503, json: { message: 'synthetic failure' } }))
    await page.getByRole('button', { name: '목록 다시 불러오기', exact: true }).click()
    await expect(page.getByRole('heading', { name: '업무 현황을 불러오지 못했습니다.', exact: true })).toBeVisible()
    await page.unroute('**/api/issues')
    await page.route('**/api/issues', async route => {
      await new Promise(resolve => setTimeout(resolve, 500))
      await route.fulfill({ json: { issues: [], dataAsOf: '2026-12-21T00:00:00.000Z', duplicateCount: 0 } })
    })
    await page.getByRole('button', { name: '다시 시도', exact: true }).click()
    await expect(page.getByText('업무 현황을 불러오는 중입니다.', { exact: true })).toBeVisible()
    await expect(page.getByText('선택한 프로젝트의 이슈가 없습니다.', { exact: true })).toBeVisible()
    assert.deepEqual(errors, [])
    results.widths.push(width)
    await context.close()
  }
  const blocked = await browser.newPage()
  await blocked.addInitScript(() => {
    const set = Storage.prototype.setItem
    const remove = Storage.prototype.removeItem
    Storage.prototype.setItem = function (key, value) { if (key === 'ax-workhub.preferences.v1') throw new Error('synthetic storage denial'); return set.call(this, key, value) }
    Storage.prototype.removeItem = function (key) { if (key === 'ax-workhub.preferences.v1') throw new Error('synthetic storage denial'); return remove.call(this, key) }
  })
  await blocked.goto(baseURL + '/settings')
  await blocked.getByRole('button', { name: '기본 설정 저장', exact: true }).click()
  await expect(blocked.getByText('브라우저에 저장하지 못했습니다. 현재 탭에만 적용됩니다.', { exact: true })).toBeVisible()
  await blocked.getByRole('button', { name: '기본 설정 초기화', exact: true }).click()
  await expect(blocked.getByText(/저장소 삭제 실패로/)).toBeVisible()
  await blocked.close()
  if (jiraURL) {
    assert.equal((await (await fetch(jiraURL + '/api/workspace/mode')).json()).source, 'jira')
    const page = await browser.newPage()
    const rows = [{ key: 'LOCAL-1', project: { key: 'LOCAL', name: '합성 로컬 프로젝트' }, summary: '합성 로컬 업무', status: 'todo', sourceStatus: '진행 예정', assignee: null, discipline: null, updatedAt: '2026-12-21T00:00:00.000Z' }]
    await page.route('**/api/private-jira/status', route => route.fulfill({ json: { connected: true, snapshotAt: '2026-12-21T00:00:00.000Z', expiresAt: null } }))
    await page.route('**/api/projects', route => route.fulfill({ json: { projects: [rows[0].project] } }))
    await page.route('**/api/issues', route => route.fulfill({ json: { issues: rows, duplicateCount: 0, dataAsOf: '2026-12-21T00:00:00.000Z' } }))
    let fullRefreshes = 0
    await page.route('**/api/private-jira/issues', route => {
      assert.deepEqual(route.request().postDataJSON(), { full: true })
      fullRefreshes++
      return route.fulfill({ json: { issues: rows, complete: true, duplicateCount: 0, dataAsOf: '2026-12-21T00:00:00.000Z' } })
    })
    await page.goto(jiraURL + '/resource')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: '목록 다시 불러오기', exact: true }).click()
    await expect(page.locator('.metric-card strong').first()).toHaveText('1')
    assert.equal(fullRefreshes, 1)
    await expect(page.locator('#resource-project option')).toHaveCount(2)
    await navigate(page, 1440, '/settings')
    await expect(page.locator('a[href="/private-jira"]')).toBeVisible()
    await page.locator('#settings-project').selectOption('LOCAL')
    await page.getByRole('button', { name: '기본 설정 저장', exact: true }).click()
    const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }))
    assert.ok(!storage.includes('LOCAL') && !storage.includes('합성 로컬 업무'))
    await navigate(page, 1440, '/resource')
    await expect(page.locator('#resource-project')).toHaveValue('LOCAL')
    await page.route('**/api/issues', route => route.fulfill({ status: 401, json: { message: 'synthetic disconnected' } }))
    await page.getByRole('button', { name: '목록 다시 불러오기', exact: true }).click()
    await expect(page.getByText(/Mock으로 대체하지 않습니다/)).toBeVisible()
    await expect(page.locator('.metric-card')).toHaveCount(0)
    await page.close()
    results.localSynthetic = true
  }
  results.status = 'passed'
  console.log(JSON.stringify(results))
} finally {
  await browser.close()
  await mkdir('.cache/pm053-evidence', { recursive: true })
  await writeFile('.cache/pm053-evidence/ui.json', JSON.stringify(results, null, 2))
}
