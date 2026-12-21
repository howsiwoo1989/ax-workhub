import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const baseURL = process.env.JIRA_BASE_URL || 'http://127.0.0.1:3236'
assert.equal((await (await fetch(baseURL + '/api/workspace/mode')).json()).source, 'jira')
const browser = await chromium.launch()
const result = { status: 'running', widths: [], limits: ['로컬 Jira 모드·합성 API 응답', '실계정 전체 조회 직접 UAT 미실행'] }
try {
  for (const width of [375, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } })
    let calls = 0, scenario = 'success', snapshotAt = ''
    let rows = []
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/api/private-jira/status', route => route.fulfill({ json: { connected: true, snapshotAt, expiresAt: null } }))
    await page.route('**/api/projects', route => route.fulfill({ json: { projects: rows.length ? [rows[0].project] : [] } }))
    await page.route('**/api/issues', route => route.fulfill({ json: { issues: rows, dataAsOf: snapshotAt || '2026-12-21T00:00:00.000Z', duplicateCount: 0 } }))
    await page.route('**/api/private-jira/issues', async route => {
      calls++
      assert.equal(route.request().method(), 'POST')
      assert.deepEqual(route.request().postDataJSON(), { full: true })
      await new Promise(resolve => setTimeout(resolve, 500))
      if (scenario === 'failure') { snapshotAt = ''; return route.fulfill({ status: 502, json: { message: '합성 조회 실패' } }) }
      snapshotAt = `2026-12-21T00:00:0${calls}.000Z`
      rows = scenario === 'empty' ? [] : Array.from({ length: calls }, (_, n) => ({ key: `LOCAL-${n + 1}`, project: { key: 'LOCAL', name: '합성 로컬 프로젝트' }, summary: `합성 최신 업무 ${calls}-${n + 1}`, status: 'todo', sourceStatus: '진행 예정', assignee: null, discipline: null, updatedAt: snapshotAt }))
      await route.fulfill({ json: { issues: rows, complete: true, dataAsOf: snapshotAt, duplicateCount: 0 } })
    })
    await page.goto(baseURL + '/resource'); await page.waitForLoadState('networkidle')
    const refresh = page.getByRole('button', { name: '목록 다시 불러오기', exact: true })
    await refresh.click()
    await expect(refresh).toBeDisabled()
    await expect(page.locator('.metric-card strong').first()).toHaveText('1')
    await refresh.click()
    await expect(page.locator('.metric-card strong').first()).toHaveText('2')
    await page.locator('#resource-project').selectOption('LOCAL')
    assert.equal(calls, 2)
    scenario = 'failure'
    await refresh.click()
    await expect(page.getByRole('heading', { name: '업무 현황을 불러오지 못했습니다.', exact: true })).toBeVisible()
    await expect(page.locator('.metric-card')).toHaveCount(0)
    await expect(page.getByText(/Mock으로 대체하지 않습니다/)).toBeVisible()
    scenario = 'empty'
    await page.getByRole('button', { name: '다시 시도', exact: true }).click()
    await expect(page.getByText('선택한 프로젝트의 이슈가 없습니다.', { exact: true })).toBeVisible()
    await expect(page.locator('.metric-card strong').first()).toHaveText('0')
    await expect(page.locator('#resource-project')).toHaveValue('')
    assert.equal(calls, 4)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    assert.deepEqual(errors, [])
    result.widths.push(width); await page.close()
  }
  result.status = 'passed'; console.log(JSON.stringify(result))
} finally {
  await browser.close(); await mkdir('.cache/pm054-evidence', { recursive: true })
  await writeFile('.cache/pm054-evidence/resource-refresh-results.json', JSON.stringify(result, null, 2))
}
