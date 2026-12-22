import { chromium, expect } from '@playwright/test'

// production Mock 서버 또는 URL 미설정 개발 서버에서만 실행합니다.
const baseURL = process.env.TEAMS_TEST_BASE_URL || 'http://127.0.0.1:3017'
const browser = await chromium.launch()
try {
  for (const width of [375, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } })
    let sends = 0
    page.on('request', request => { if (request.url().endsWith('/api/teams/send')) sends++ })
    await page.goto(baseURL + '/ai-assistant')
    await page.getByRole('button', { name: '초안 만들기', exact: true }).click()
    const editor = page.locator('#assistant-draft')
    await expect(editor).not.toHaveValue('')
    await editor.fill('합성 채널 전송 검증')
    const send = page.getByRole('button', { name: 'Teams 채널 전송 확인', exact: true })
    await expect(send).toBeDisabled()
    await page.getByRole('button', { name: '최종 승인(확정 완료)', exact: true }).click()
    await expect(send).toBeEnabled()
    page.once('dialog', dialog => dialog.dismiss())
    await send.click()
    expect(sends).toBe(0)
    page.once('dialog', dialog => dialog.accept())
    await send.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByText('Mock 완료:', { exact: false })).toBeVisible()
    expect(sends).toBe(1)
    for (const status of ['accepted', 'failed', 'unknown']) {
      await page.route('**/api/teams/send', async route => {
        await new Promise(resolve => setTimeout(resolve, 200))
        await route.fulfill({ json: { status, reason: '합성 응답 ' + status } })
      })
      page.once('dialog', dialog => dialog.accept())
      await send.click()
      await expect(editor).toBeDisabled()
      await expect(page.getByText('합성 응답 ' + status, { exact: false })).toBeVisible()
      await expect(editor).toBeEnabled()
      await page.unroute('**/api/teams/send')
    }
    await page.route('**/api/teams/send', route => route.abort())
    page.once('dialog', dialog => dialog.accept())
    await send.click()
    await expect(page.getByText('결과를 확인하지 못했습니다.', { exact: false })).toBeVisible()
    await expect(editor).toHaveValue('합성 채널 전송 검증')
    await editor.fill('수정한 합성 초안')
    await expect(send).toBeDisabled()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    console.log(`${width}px: 확인 취소·키보드 전송·Mock·접수·실패·미확인·로딩·오류 보존·수정 재승인 통과`)
    await page.close()
  }
} finally {
  await browser.close()
}
