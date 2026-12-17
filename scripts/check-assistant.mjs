import { chromium, expect } from '@playwright/test'
const baseURL = process.env.ASSISTANT_BASE_URL || 'http://127.0.0.1:3000'
const browser = await chromium.launch()
try {
 for (const width of [375,1440]) {
  const page = await browser.newPage({ viewport: { width, height: 1000 } })
  await page.goto(baseURL + '/ai-assistant'); await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: '초안 만들기', exact: true }).click()
  const editor = page.locator('#assistant-draft')
  await expect(editor).toHaveValue(/WEB-2/)
  await editor.fill('검토한 초안')
  await page.getByRole('button', { name: '최종 승인(확정 완료)', exact: true }).click()
  await expect(page.getByRole('heading', { name: '생성된 초안 · 확정 완료' })).toBeVisible()
  await editor.fill('재수정 초안')
  await expect(page.getByRole('heading', { name: '생성된 초안 · 검토 필요' })).toBeVisible()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied') } } }))
  await page.getByRole('button', { name: '복사하기', exact: true }).click()
  await expect(page.getByText('복사하지 못했어요.', { exact: false })).toBeVisible()
  await page.locator('select').first().selectOption('LAB')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: '다시 생성', exact: true }).click()
  await expect(page.getByRole('heading', { name: '해당하는 이슈가 없어요' })).toBeVisible()
  await page.getByRole('button', { name: '전체 프로젝트로 다시 만들기' }).click()
  await expect(editor).toBeVisible()
  await page.route('**/api/issues', route => route.fulfill({status: 500, body: '{}'}))
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: '다시 생성', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('기존 초안과 근거는 유지')
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('overflow')
  console.log(width + 'px: 생성·수정·승인 해제·복사 실패·빈 결과·복구·API 오류 보존 통과')
  await page.close()
 }
} finally { await browser.close() }
