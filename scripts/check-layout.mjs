import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const baseURL = process.env.LAYOUT_BASE_URL || 'http://127.0.0.1:3000'
const browser = await chromium.launch()
const failures = []
await mkdir('test-results', { recursive: true })
try {
  for (const width of [375, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } })
    page.on('pageerror', error => failures.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error' || /hydration/i.test(message.text())) failures.push(message.text())
    })
    await page.goto(baseURL)
    await page.waitForURL('**/dashboard')
    await page.getByRole('heading', { name: '대시보드', exact: true }).waitFor()
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: `test-results/dashboard-${width}.png`, fullPage: true })
    const routes = [
      ['프로젝트', '/projects'], ['주간 보고서', '/ai-report'],
      ['리소스', '/resource'], ['AI 어시스턴트', '/ai-assistant'],
      ['설정', '/settings'], ['대시보드', '/dashboard'],
    ]
    for (const [label, path] of routes) {
      if (width < 1024) {
        const trigger = page.getByRole('button', { name: '메뉴 열기' })
        await trigger.focus()
        await page.keyboard.press('Enter')
        await page.getByRole('dialog').waitFor()
        const nav = page.getByRole('dialog').getByRole('navigation', { name: '주 메뉴' })
        await nav.getByRole('link', { name: label, exact: label !== '주간 보고서' }).focus()
        await page.keyboard.press('Enter')
        await page.getByRole('dialog').waitFor({ state: 'hidden' })
      } else {
        const link = page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: label, exact: label !== '주간 보고서' })
        await link.focus()
        await page.keyboard.press('Enter')
      }
      await page.waitForURL(`**${path}`)
      await page.getByRole('heading', { name: label, exact: true }).waitFor()
      await page.waitForLoadState('networkidle')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${width}px ${path} 가로 넘침`)
    }
    if (width < 1024) {
      const trigger = page.getByRole('button', { name: '메뉴 열기' })
      await trigger.click()
      await page.getByRole('dialog').waitFor()
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      await expect(trigger).toBeFocused()
    }
    console.log(`${width}px: 6개 메뉴, 키보드 이동, 가로 넘침 검사 통과`)
    await page.close()
  }
  assert.deepEqual(failures, [], '브라우저 오류 또는 hydration 경고')
} finally {
  await browser.close()
}
