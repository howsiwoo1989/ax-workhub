import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const baseURL = process.env.LAYOUT_BASE_URL || 'http://127.0.0.1:3010'
const browser = await chromium.launch()
const evidence = { startedAt: new Date().toISOString(), completedAt: null, status: 'running', widths: [], limits: ['가상 Mock·Chromium 검증', '실제 회사 데이터·레이블·개별 빈 결과 원인은 미조회'] }
try {
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`${baseURL}/ai-report`)
    await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
    const row = { '구분': '가상 팀', '역할': 'FE', '업무 내용': '가상 검증 업무\n다음 줄', 'TO': '0.25' }
    for (const [field, value] of Object.entries(row)) await page.getByLabel(`기본 양식 1행 ${field}`, { exact: true }).fill(value)
    await page.getByRole('button', { name: '기본 양식 1행 복제', exact: true }).focus()
    await page.keyboard.press('Enter')
    for (const [field, value] of Object.entries(row)) await expect(page.getByLabel(`기본 양식 2행 ${field}`, { exact: true })).toHaveValue(value)
    await expect(page.getByLabel('기본 양식 2행 구분', { exact: true })).toBeFocused()
    await page.getByLabel('기본 양식 2행 업무 내용', { exact: true }).fill('가상 수정')
    await expect(page.getByLabel('기본 양식 1행 업무 내용', { exact: true })).toHaveValue(row['업무 내용'])
    await page.getByRole('button', { name: '기본 양식 저장', exact: true }).click()
    for (const [id, date] of [['previous-start', '2026-12-07'], ['previous-end', '2026-12-13'], ['current-start', '2027-01-25'], ['current-end', '2027-01-31']]) await page.locator(`#${id}`).fill(date)
    await page.getByRole('checkbox', { name: '가상 웹 서비스', exact: true }).check()
    await page.getByRole('button', { name: '보고서 생성', exact: true }).click()
    await expect(page.getByTestId('source-current')).toHaveText('해당 기간 업무 없음')
    await expect(page.getByTestId('diagnostic-current')).toContainText('포함 0건 · 기한이 이 기간 이전 3건 · 이 기간 이후 0건')
    await expect(page.getByTestId('diagnostic-current')).toContainText('조회 기준 시각 이후의 기간')
    await expect(page.getByTestId('excluded-outside')).toContainText('전체 2건')
    const diagnostics = page.getByRole('heading', { name: '기간 포함·제외 확인', exact: true }).locator('..')
    await expect(diagnostics).toContainText('WEB-2')
    await expect(diagnostics).toContainText('WEB-3')
    await expect(diagnostics).not.toContainText('HUB-2')
    await page.getByRole('button', { name: '공통 TO 1행 복제', exact: true }).click()
    await expect(page.getByLabel('공통 TO 2행 업무 내용', { exact: true })).toHaveValue(row['업무 내용'])
    await page.getByLabel('공통 TO 2행 TO', { exact: true }).fill('1')
    await expect(page.getByLabel('공통 TO 1행 TO', { exact: true })).toHaveValue('0.25')
    await expect(page.getByLabel('기본 양식 1행 TO', { exact: true })).toHaveValue('0.25')
    await expect(page.getByLabel('기본 양식 2행 업무 내용', { exact: true })).toHaveValue('가상 수정')
    await page.getByRole('button', { name: 'Markdown 복사', exact: true }).click()
    let copied = await page.evaluate(() => navigator.clipboard.readText())
    assert.ok(copied.includes('마지막 수정일·스프린트·실제 완료일 기준이 아닙니다'))
    assert.ok(copied.includes('실제 수행한 업무나 계획이 없다는 뜻은 아닙니다'))
    assert.ok(copied.includes('양쪽 기간 밖 2건'))
    assert.ok(!copied.includes('이 기간에 포함 0건'))
    for (const name of ['서식 복사', '일반 텍스트 복사']) {
      await page.getByRole('button', { name, exact: true }).click()
      copied = await page.evaluate(() => navigator.clipboard.readText())
      assert.ok(copied.includes('마지막 수정일·스프린트·실제 완료일 기준이 아닙니다'))
      assert.ok(copied.includes('실제 수행한 업무나 계획이 없다는 뜻은 아닙니다'))
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    // 기존 한도에서 복제·추가가 함께 막히고 삭제 후 다시 복구되는지 확인합니다.
    await page.evaluate(() => localStorage.setItem('ax-workhub.to-template.v1', JSON.stringify({ version: 1, title: '가상 최대 행', rows: Array.from({ length: 200 }, () => ({ group: '가상 팀', role: 'FE', duties: '가상 업무', to: '0.25' })) })))
    await page.reload()
    await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
    await expect(page.getByRole('button', { name: '기본 양식 1행 복제', exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: '행 추가', exact: true })).toBeDisabled()
    await page.getByRole('button', { name: '기본 양식 200행 삭제', exact: true }).click()
    await expect(page.getByRole('button', { name: '기본 양식 1행 복제', exact: true })).toBeEnabled()
    await page.getByRole('button', { name: '기본 양식 1행 복제', exact: true }).click()
    await expect(page.getByLabel('기본 양식 200행 TO', { exact: true })).toHaveValue('0.25')
    await expect(page.getByRole('button', { name: '기본 양식 1행 복제', exact: true })).toBeDisabled()
    assert.deepEqual(errors, [])
    await context.close()
    evidence.widths.push({ width, status: 'passed' })
    console.log(`${width}px: 양식·공통 TO 행 복제·독립 수정·포커스·200행 제한·기간 진단·3종 복사 통과`)
  }
  evidence.status = 'passed'
} catch (error) { evidence.status = 'failed'; evidence.error = String(error); console.error(error); process.exitCode = 1 }
finally {
  evidence.completedAt = new Date().toISOString()
  await browser.close()
  await mkdir('docs/evidence', { recursive: true })
  await writeFile('docs/evidence/uat025-fixes-results.json', JSON.stringify(evidence, null, 2) + '\n')
}
