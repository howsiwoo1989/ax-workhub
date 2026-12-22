import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { writeFile } from 'node:fs/promises'

const baseURL = process.env.KNOWLEDGE_TEST_BASE_URL || 'http://127.0.0.1:3039'
const publicDemo = baseURL === 'https://ax-workhub-tau.vercel.app'
if (!publicDemo && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(baseURL)) throw new Error('로컬 검증 서버 또는 지정된 공개 데모만 허용합니다.')
const local = process.env.KNOWLEDGE_TEST_MODE === 'local-stdio'
if (publicDemo && local) throw new Error('공개 데모에서 로컬 모드를 검증할 수 없습니다.')
const browser = await chromium.launch()
const errors = []
try {
  for (const width of [375, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } })
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (/hydration/i.test(message.text())) errors.push(message.text()) })
    let calls = 0
    page.on('request', request => { if (new URL(request.url()).pathname === '/api/knowledge-mcp') calls++ })
    await page.goto(baseURL + '/knowledge-mcp')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(local ? '로컬 실서버 stdio 호출' : '공개 데모: 동일 스냅샷 미리보기', { exact: true })).toBeVisible()
    assert.equal(calls, 0, '진입 시 Tool 자동 실행 없음')
    const examples = page.getByRole('group', { name: '대표 예시 바로 실행' }).getByRole('button')
    assert.equal(await examples.count(), 5)
    for (let i = 0; i < 5; i++) {
      const before = calls
      const response = page.waitForResponse(response => new URL(response.url()).pathname === '/api/knowledge-mcp' && response.request().method() === 'POST')
      await examples.nth(i).focus(); await page.keyboard.press('Enter')
      const result = await (await response).json()
      assert.equal(result.status, 'success')
      assert.equal(result.mode, local ? 'local-stdio' : 'snapshot-preview')
      await expect(page.locator('.knowledge-status')).toBeVisible()
      assert.equal(calls, before + 1, '한 번 클릭으로 요청 한 번')
    }
    await expect(page.getByRole('region', { name: 'TC 원문 근거' })).toContainText('연속 인증 실패 5회에 계정을 잠근다')
    await page.locator('.knowledge-json summary').focus(); await page.keyboard.press('Enter')
    await expect(page.locator('.knowledge-json pre').last()).toContainText('"ok": true')
    await page.getByLabel('근거를 찾을 항목 ID').fill('MISSING')
    await page.getByRole('button', { name: '조회 실행', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText(local ? '해당 ID를 찾지 못했습니다.' : '지원하지 않는 시나리오')
    await page.route('**/api/knowledge-mcp', async route => {
      await new Promise(resolve => setTimeout(resolve, 300))
      await route.abort()
    })
    await examples.first().click()
    await expect(page.getByRole('button', { name: '조회 중', exact: true })).toBeDisabled()
    await expect(examples.first()).toBeDisabled()
    await expect(page.getByRole('alert')).toContainText('요청을 완료하지 못했습니다.')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}px 가로 넘침 없음`)
    await page.close()
  }
  assert.deepEqual(errors, [])
  const result = { checkedAt: new Date().toISOString(), baseURL, mode: local ? 'local-stdio' : 'snapshot-preview', widths: [375, 1440], examples: 5, keyboard: '통과', errors: 0, limits: ['Chromium 자동 검증', '사용자 직접 수행·실제 조직 데이터 검증 아님'] }
  if (process.env.KNOWLEDGE_TEST_EVIDENCE) await writeFile(process.env.KNOWLEDGE_TEST_EVIDENCE, JSON.stringify(result, null, 2) + '\n', 'utf8')
  console.log(JSON.stringify(result))
} finally { await browser.close() }
