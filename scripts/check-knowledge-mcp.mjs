import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'

// 실제 enterprise-knowledge-mcp 합성 스냅샷으로 설정한 로컬 개발 서버 대상입니다.
const baseURL = process.env.KNOWLEDGE_TEST_BASE_URL || 'http://127.0.0.1:3028'
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(baseURL)) throw new Error('로컬 서버만 검사합니다.')
const browser = await chromium.launch()
await mkdir('.cache/knowledge-mcp', { recursive: true })
const errors = []
try {
  for (const width of [375, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } })
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (/hydration/i.test(message.text())) errors.push(message.text()) })
    let requests = 0
    page.on('request', request => { if (request.url().endsWith('/api/knowledge-mcp')) requests++ })
    await page.goto(baseURL + '/dashboard')
    await page.getByRole('heading', { name: '대시보드', exact: true }).waitFor()
    await page.waitForLoadState('networkidle')
    if (width < 1024) {
      await page.getByRole('button', { name: '메뉴 열기' }).click()
      await page.getByRole('dialog').waitFor()
      const link = page.getByRole('dialog').getByRole('link', { name: '지식 MCP 체험', exact: true })
      await link.focus(); await page.keyboard.press('Enter')
    } else {
      const link = page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '지식 MCP 체험', exact: true })
      await link.focus(); await page.keyboard.press('Enter')
    }
    await page.waitForURL('**/knowledge-mcp')
    await page.getByRole('heading', { name: '지식 MCP 체험', exact: true }).waitFor()
    assert.equal(requests, 0, '진입 시 프로세스 호출 없음')
    await page.getByLabel('검색어', { exact: true }).fill('잠금')
    const choices = page.getByRole('group', { name: 'MCP 체험 선택' })
    const run = page.getByRole('button', { name: '조회 실행', exact: true })
    await run.focus(); await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: '검색 결과 · 2개', exact: true })).toBeVisible()
    await expect(page.getByText('REQ-001', { exact: false }).first()).toBeVisible()
    const details = page.locator('.knowledge-json')
    await expect(details).not.toHaveAttribute('open', '')
    await details.locator('summary').focus(); await page.keyboard.press('Enter')
    await expect(details).toHaveAttribute('open', '')
    await expect(details.locator('pre').first()).toContainText('search_knowledge')
    await details.locator('summary').click()

    await choices.getByRole('button', { name: /^영향 범위 분석/ }).click(); await run.click()
    await expect(page.getByRole('heading', { name: '영향 경로 · 11개', exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: '근거 경로' })).toContainText('TC-006')
    await page.getByLabel('탐색 깊이 (1~6)').fill('1'); await run.click()
    await expect(page.getByText('PARTIAL · 일부 범위 결과', { exact: true })).toBeVisible()
    await expect(page.getByText('탐색 깊이 제한 (DEPTH_LIMIT)', { exact: true })).toBeVisible()
    await page.getByLabel('탐색 깊이 (1~6)').fill('7')
    const beforeInvalid = requests; await run.click(); assert.equal(requests, beforeInvalid)

    await choices.getByRole('button', { name: /^누락·차단 탐지/ }).click(); await run.click()
    await expect(page.getByRole('heading', { name: '연결 누락 · 3개', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: '차단 항목 · 3개', exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: '누락 요구사항' })).toContainText('REQ-012')
    await page.getByLabel('차단 항목도 확인').uncheck(); await run.click()
    await expect(page.getByText('차단 항목을 요청하지 않았습니다. 차단 여부는 미조회 상태입니다.', { exact: true })).toBeVisible()

    await choices.getByRole('button', { name: /^근거 추적/ }).click()
    await page.getByLabel('탐색 깊이 (1~6)').fill('2'); await run.click()
    await expect(page.getByRole('heading', { name: 'TC 작성용 원문 검증 포인트', exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: 'TC 원문 근거' })).toContainText('연속 인증 실패 5회에 계정을 잠근다')
    await expect(page.getByText('PARTIAL · 일부 범위 결과', { exact: true })).toBeVisible()
    await page.getByLabel('TC 작성용 원문 근거 포함').uncheck(); await run.click()
    await expect(page.getByText('TC 원문 근거 옵션을 요청하지 않았습니다. 위 근거 체인만 조회했습니다.', { exact: true })).toBeVisible()
    await page.getByLabel('근거를 찾을 항목 ID').fill('MISSING'); await run.click()
    await expect(page.getByRole('alert')).toContainText('해당 ID를 찾지 못했습니다.')

    await choices.getByRole('button', { name: /^검색/ }).click()
    await page.getByLabel('검색어', { exact: true }).fill('없는합성키워드'); await run.click()
    await expect(page.getByText('조건에 맞는 결과가 없습니다.', { exact: true })).toBeVisible()
    await page.route('**/api/knowledge-mcp', async route => {
      await new Promise(resolve => setTimeout(resolve, 250))
      await route.fulfill({ json: { status: 'disabled', message: '로컬 MCP 설정이 없어 실행하지 않았습니다' } })
    })
    await run.click(); await expect(page.getByRole('button', { name: '조회 중', exact: true })).toBeDisabled()
    await expect(page.getByRole('heading', { name: '로컬 MCP 설정이 없어 실행하지 않았습니다', exact: true })).toBeVisible()
    await page.unroute('**/api/knowledge-mcp')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}px 가로 넘침`)
    await page.screenshot({ path: `.cache/knowledge-mcp/screen-${width}.png`, fullPage: true })
    await page.close()
    console.log(`${width}px: LNB·키보드·4개 실제 Tool·빈 결과·오류·PARTIAL·토글·JSON·로딩·안내·가로 넘침 통과`)
  }
  assert.deepEqual(errors, [], '브라우저 오류·hydration 경고')
} finally { await browser.close() }
