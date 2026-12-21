import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const mockURL = process.env.LAYOUT_BASE_URL || 'http://127.0.0.1:3237'
const jiraURL = process.env.JIRA_BASE_URL || 'http://127.0.0.1:3238'
const browser = await chromium.launch()
const result = { status: 'running', sources: [], limits: ['합성 담당자·로컬 모드 API 응답', '실제 회사 ID/내용을 조회·기록하지 않음'] }
try {
  for (const [source, baseURL] of [['mock', mockURL], ['jira', jiraURL]]) {
    const page = await browser.newPage()
    const other = source === 'mock' ? 'jira' : 'mock'
    await page.addInitScript(({ other }) => {
      localStorage.setItem(`ax-workhub.assignee-exclusions.v1.${other}`, JSON.stringify({ version: 1, source: other, ids: ['other-source-synthetic'] }))
    }, { other })
    let owner
    if (source === 'jira') {
      owner = { id: 'synthetic-local-owner', displayName: '합성 로컬 담당자' }
      const issue = { key: 'LOCAL-1', project: { key: 'LOCAL', name: '합성 로컬 프로젝트' }, summary: '합성 로컬 업무', status: 'todo', sourceStatus: '예정', assignee: owner, discipline: null, updatedAt: '2026-12-21T00:00:00.000Z' }
      let connected = true
      await page.route('**/api/private-jira/status', route => route.fulfill({ json: { connected, snapshotAt: '', expiresAt: null } }))
      await page.route('**/api/private-jira/disconnect', route => { connected = false; return route.fulfill({ json: { disconnected: true } }) })
      await page.route('**/api/issues', route => route.fulfill({ json: { issues: [issue], dataAsOf: issue.updatedAt, duplicateCount: 0 } }))
      await page.route('**/api/projects', route => route.fulfill({ json: { projects: [issue.project] } }))
    } else owner = (await (await fetch(baseURL + '/api/issues')).json()).issues.find(issue => issue.assignee).assignee
    async function ready() {
      await page.waitForLoadState('networkidle')
      const retry = page.getByRole('button', { name: '담당자 목록 다시 불러오기', exact: true })
      if (await retry.isVisible()) await retry.click()
      await expect(page.getByRole('checkbox', { name: owner.displayName, exact: true })).toBeVisible()
    }
    await page.goto(baseURL + '/settings'); await ready()
    const checkbox = page.getByRole('checkbox', { name: owner.displayName, exact: true })
    await expect(checkbox).not.toBeChecked()
    await checkbox.check()
    if (source === 'mock') {
      await page.locator('#settings-project').selectOption('HUB')
      await page.locator('#settings-tone').selectOption('direct')
      await page.getByRole('button', { name: '기본 설정 저장', exact: true }).click()
    }
    await page.getByRole('button', { name: '담당자 제외 설정 적용', exact: true }).click()
    const key = `ax-workhub.assignee-exclusions.v1.${source}`
    const saved = await page.evaluate(key => localStorage.getItem(key), key)
    assert.deepEqual(JSON.parse(saved), { version: 1, source, ids: [owner.id] })
    assert.ok(!saved.includes(owner.displayName) && !saved.includes('LOCAL'))
    await page.reload(); await ready()
    await expect(checkbox).toBeChecked()
    if (source === 'mock') {
      await page.getByRole('navigation', { name: '주 메뉴' }).locator('a[href="/ai-report"]').click()
      await expect(page.locator('.report-projects input[value="HUB"]')).toBeChecked()
      await page.getByRole('navigation', { name: '주 메뉴' }).locator('a[href="/ai-assistant"]').click()
      await expect(page.locator('select').filter({ has: page.locator('option[value="direct"]') })).toHaveValue('direct')
      await page.getByRole('navigation', { name: '주 메뉴' }).locator('a[href="/settings"]').click()
      await page.waitForLoadState('networkidle')
    }
    if (source === 'jira') {
      await page.getByRole('button', { name: '연결 해제 · 데이터 지우기', exact: true }).click()
      await page.waitForLoadState('networkidle')
      assert.equal(await page.evaluate(key => localStorage.getItem(key), key), saved)
    }
    await page.getByRole('button', { name: '담당자 제외 설정 모두 해제', exact: true }).click()
    assert.equal(await page.evaluate(key => localStorage.getItem(key), key), null)
    assert.ok(await page.evaluate(key => localStorage.getItem(key), `ax-workhub.assignee-exclusions.v1.${other}`))
    await page.reload(); await ready()
    await expect(checkbox).not.toBeChecked()
    result.sources.push(source); await page.close()
  }
  const blocked = await browser.newPage()
  await blocked.addInitScript(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) { if (key.startsWith('ax-workhub.assignee-exclusions.')) throw new Error('synthetic denial'); return set.call(this, key, value) }
  })
  await blocked.goto(mockURL + '/settings'); await blocked.waitForLoadState('networkidle')
  const form = blocked.getByRole('heading', { name: '담당자 집계 제외 설정', exact: true }).locator('..')
  await form.getByRole('checkbox').first().check()
  await blocked.getByRole('button', { name: '담당자 제외 설정 적용', exact: true }).click()
  await expect(blocked.getByText(/담당자 제외 설정을 저장하지 못했습니다/)).toBeVisible()
  await blocked.reload(); await blocked.waitForLoadState('networkidle')
  await expect(form.getByRole('checkbox').first()).not.toBeChecked()
  await blocked.close()
  result.status = 'passed'; console.log(JSON.stringify(result))
} finally {
  await browser.close(); await mkdir('.cache/pm055-evidence', { recursive: true })
  await writeFile('.cache/pm055-evidence/assignee-storage-results.json', JSON.stringify(result, null, 2))
}
