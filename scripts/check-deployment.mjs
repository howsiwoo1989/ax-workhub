import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const baseURL = process.env.DEPLOYMENT_BASE_URL
if (!baseURL || new URL(baseURL).protocol !== 'https:') throw Error('DEPLOYMENT_BASE_URL에 실제 HTTPS 배포 주소를 지정하세요.')
const result = { startedAt: new Date().toISOString(), completedAt: null, baseURL, status: 'running', routes: [], widths: [], authenticatedBrowser: false, limits: ['고정 Mock·Chromium 검증', '실제 Jira·다우오피스·운영 부하·ROI 검증 아님'] }
const browser = await chromium.launch()
try {
  for (const path of ['/', '/dashboard', '/projects', '/ai-report', '/resource', '/ai-assistant', '/settings', '/api/projects', '/api/issues', '/api/dashboard']) {
    const response = await fetch(`${baseURL}${path}`)
    result.routes.push({ path, status: response.status, finalURL: response.url })
    assert.equal(response.status, 200, path)
    assert.equal(new URL(response.url).origin, new URL(baseURL).origin, '외부 로그인 페이지로 이동하지 않음')
  }
  const before = await (await fetch(`${baseURL}/api/issues`)).json()
  assert.equal(before.issues.length, 22)
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] })
    try {
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      await page.goto(`${baseURL}/dashboard`)
      await expect(page.getByTestId('total-count')).toHaveText('22')
      await expect(page.getByRole('img', { name: /^업무 상태 차트:/ })).toBeVisible()
      await page.goto(`${baseURL}/ai-report`)
      await page.waitForLoadState('networkidle')
      await expect(page.getByRole('button', { name: '보고서 생성', exact: true })).toBeDisabled()
      await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
      for (const [field, value] of [['표 제목', '가상 배포 검증 TO'], ['1행 구분', '가상 팀'], ['1행 역할', '개발'], ['1행 업무 내용', '가상 업무'], ['1행 TO', '0.5']]) await page.getByLabel(`기본 양식 ${field}`, { exact: true }).fill(value)
      await page.getByRole('button', { name: '기본 양식 저장', exact: true }).click()
      for (const [id, date] of [['previous-start', '2026-12-07'], ['previous-end', '2026-12-13'], ['current-start', '2026-12-14'], ['current-end', '2026-12-20']]) await page.locator(`#${id}`).fill(date)
      await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
      await expect(page.getByTestId('source-previous')).toHaveText('WEB-1')
      await expect(page.getByTestId('source-current')).toContainText('HUB-1')
      await expect(page.locator('.report-preview table')).toHaveCount(1)
      await page.getByLabel('특이사항·비고', { exact: true }).fill('가상 배포 검증 메모\n다음 줄')
      await page.getByRole('button', { name: '서식 복사', exact: true }).click()
      await expect(page.getByText('서식을 포함한 보고서를 복사했습니다. 붙여넣은 표를 확인하세요.', { exact: true })).toBeVisible()
      const clipboard = await page.evaluate(async () => {
        const [item] = await navigator.clipboard.read()
        return { html: await (await item.getType('text/html')).text(), text: await (await item.getType('text/plain')).text() }
      })
      assert.equal((clipboard.html.match(/<table /g) || []).length, 1)
      assert.ok(clipboard.text.includes('가상 배포 검증 메모'))
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await page.screenshot({ path: `test-results/deployment-${width}.png`, fullPage: true })
      await page.reload()
      await page.waitForLoadState('networkidle')
      await expect(page.getByText('아직 생성한 보고서가 없습니다.')).toBeVisible()
      await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
      await expect(page.getByLabel('기본 양식 표 제목', { exact: true })).toHaveValue('가상 배포 검증 TO')
      assert.deepEqual(errors, [])
      result.widths.push({ width, status: 'passed' })
      console.log(`${width}px: 공개 화면·보고서 생성·서식 복사·기본 양식 저장·새로고침 통과`)
    } finally { await context.close() }
  }
  assert.deepEqual(await (await fetch(`${baseURL}/api/issues`)).json(), before)
  result.status = 'passed'
} catch (error) { result.status = 'failed'; result.error = String(error); process.exitCode = 1; console.error(error) }
finally {
  await browser.close()
  result.completedAt = new Date().toISOString()
  await mkdir('docs/evidence', { recursive: true })
  await writeFile('docs/evidence/deployment-results.json', `${JSON.stringify(result, null, 2)}\n`)
}
