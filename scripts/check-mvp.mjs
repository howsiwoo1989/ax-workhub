import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, readdir, writeFile } from 'node:fs/promises'

const baseURL = process.env.LAYOUT_BASE_URL || 'http://127.0.0.1:3010'
const evidence = { version: 1, startedAt: new Date().toISOString(), completedAt: null, baseURL, node: process.version, platform: process.platform, browser: null, widths: [375, 1440], checks: [], status: 'running', limits: ['로컬 Mock·Chromium 검증', '실제 Jira·다우오피스·운영 성능·ROI 검증 아님', '전체 접근성 표준 준수 판정 아님'] }
await mkdir('test-results', { recursive: true })
await mkdir('docs/evidence', { recursive: true })

async function check(name, task) {
  const result = { name, status: 'running' }
  evidence.checks.push(result)
  try { await task(); result.status = 'passed'; console.log(`${name}: 통과`) }
  catch (error) { result.status = 'failed'; result.error = String(error); throw error }
}
async function command(args) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: 'inherit', env: { ...process.env, LAYOUT_BASE_URL: baseURL }, windowsHide: true })
    child.once('error', reject)
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`검사 종료 코드 ${code}: ${args.join(' ')}`)))
  })
}
async function navigate(page, label, width) {
  if (width < 1024) { await page.getByRole('button', { name: '메뉴 열기' }).focus(); await page.keyboard.press('Enter') }
  const nav = width < 1024 ? page.getByRole('dialog') : page.getByRole('navigation', { name: '주 메뉴' })
  await nav.getByRole('link', { name: label, exact: label !== '주간 보고서' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: label, exact: true })).toBeVisible()
}
async function auditPage(page) {
  const errors = await page.evaluate(() => {
    const problems = []
    if (document.documentElement.lang !== 'ko') problems.push('문서 언어')
    if (document.querySelectorAll('main h1').length !== 1) problems.push('주 제목 개수')
    if (document.documentElement.scrollWidth > innerWidth) problems.push('페이지 가로 넘침')
    const ids = [...document.querySelectorAll('[id]')].map(element => element.id)
    if (new Set(ids).size !== ids.length) problems.push('중복 id')
    for (const element of document.querySelectorAll('main input, main select, main textarea, main button')) {
      if (!element.getClientRects().length) continue
      const labelled = element.getAttribute('aria-label') || element.getAttribute('aria-labelledby') || element.labels?.length || (element.tagName === 'BUTTON' && element.textContent.trim())
      if (!labelled) problems.push(`이름 없는 입력/버튼: ${element.tagName}`)
      for (const attr of ['aria-describedby', 'aria-labelledby']) {
        for (const id of (element.getAttribute(attr) || '').split(/\s+/).filter(Boolean)) if (!document.getElementById(id)) problems.push(`${attr} 대상 없음: ${id}`)
      }
    }
    return problems
  })
  assert.deepEqual(errors, [], '검사한 접근성·문서 구조 조건')
}
async function userFlow(width, browser) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, timezoneId: width === 375 ? 'America/Los_Angeles' : 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (/hydration/i.test(message.text())) errors.push(message.text()) })
    await page.goto(baseURL)
    await page.waitForURL('**/dashboard')
    await expect(page.getByTestId('issue-row')).toHaveCount(22)
    const initial = await (await page.request.get(`${baseURL}/api/issues`)).json()
    const projects = await (await page.request.get(`${baseURL}/api/projects`)).json()
    for (const project of projects.projects) {
      await page.getByLabel('프로젝트', { exact: true }).selectOption(project.key)
      const api = await (await page.request.get(`${baseURL}/api/issues`, { params: { projectKey: project.key } })).json()
      const summary = await (await page.request.get(`${baseURL}/api/dashboard`, { params: { projectKey: project.key } })).json()
      await expect(page.getByTestId('total-count')).toHaveText(String(api.issues.length))
      await expect(page.getByTestId('issue-row')).toHaveCount(api.issues.length)
      assert.equal(summary.counts.total, api.issues.length)
      assert.equal(['todo', 'in_progress', 'done', 'unknown'].reduce((sum, status) => sum + summary.counts[status], 0), api.issues.length)
      for (const status of ['todo', 'in_progress', 'done', 'unknown']) {
        assert.equal(summary.counts[status], api.issues.filter(issue => issue.status === status).length)
        await expect(page.getByTestId(`count-${status}`)).toHaveText(String(summary.counts[status]))
      }
    }
    await page.getByLabel('프로젝트', { exact: true }).selectOption('WEB')
    await expect(page.getByTestId('issue-row')).toHaveCount(3)
    await auditPage(page)
    await navigate(page, '프로젝트', width)
    await expect(page.getByLabel('프로젝트', { exact: true })).toHaveValue('WEB')
    await expect(page.getByTestId('issue-row')).toHaveCount(3)
    await auditPage(page)
    await navigate(page, '주간 보고서', width)
    await expect(page.getByRole('button', { name: '보고서 생성', exact: true })).toBeDisabled()
    await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
    for (const [field, value] of [['표 제목', '가상 검증 TO'], ['1행 구분', '가상 팀'], ['1행 역할', '개발'], ['1행 업무 내용', '가상 업무'], ['1행 TO', '0.5']]) await page.getByLabel(`기본 양식 ${field}`, { exact: true }).fill(value)
    await page.getByRole('button', { name: '기본 양식 저장', exact: true }).click()
    for (const [id, date] of [['previous-start', '2026-12-07'], ['previous-end', '2026-12-13'], ['current-start', '2026-12-14'], ['current-end', '2026-12-20']]) await page.locator(`#${id}`).fill(date)
    // 목록 필터와 별도로 보고서 대상 프로젝트를 명시적으로 선택합니다.
    await page.getByRole('checkbox', { name: '가상 웹 서비스', exact: true }).check()
    const responsePromise = page.waitForResponse(response => response.url().endsWith('/api/reports/weekly') && response.request().method() === 'POST')
    await page.getByRole('button', { name: '보고서 생성', exact: true }).focus()
    await page.keyboard.press('Enter')
    const response = await responsePromise
    assert.equal(response.status(), 200)
    const report = await response.json()
    assert.deepEqual(response.request().postDataJSON().projectKeys, ['WEB'])
    assert.deepEqual([...report.sourceIssueKeys.previous, ...report.sourceIssueKeys.current].sort(), initial.issues.filter(issue => issue.project.key === 'WEB').map(issue => issue.key).sort())
    await expect(page.getByTestId('source-previous')).toHaveText('WEB-1')
    await expect(page.getByTestId('source-current')).toHaveText('WEB-2, WEB-3')
    await expect(page.locator('.report-preview table')).toHaveCount(1)
    await expect(page.locator('.report-preview')).not.toContainText('가상 업무 허브')
    await page.getByLabel('TO 기준 월', { exact: true }).fill('2027-01')
    const note = '가상 통합 검수 메모\n다음 줄'
    await page.getByLabel('특이사항·비고', { exact: true }).fill(note)
    const editor = page.getByLabel('Markdown 편집', { exact: true })
    const edited = `${await editor.inputValue()}\n\n**가상 수정 내용**`
    await editor.fill(edited)
    await auditPage(page)
    await page.getByRole('button', { name: '서식 복사', exact: true }).click()
    await expect(page.getByText('서식을 포함한 보고서를 복사했습니다. 붙여넣은 표를 확인하세요.', { exact: true })).toBeVisible()
    const copied = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read()
      return { html: await (await item.getType('text/html')).text(), text: await (await item.getType('text/plain')).text() }
    })
    assert.equal((copied.html.match(/<table /g) || []).length, 1)
    assert.ok(copied.text.replace(/\r\n/g, '\n').includes(note))
    assert.ok(copied.text.includes('2027년 01월') && copied.text.includes('가상 수정 내용'))
    assert.ok(!copied.text.includes('**가상 수정 내용**'))
    await navigate(page, '대시보드', width)
    await expect(page.getByLabel('프로젝트', { exact: true })).toHaveValue('WEB')
    await navigate(page, '주간 보고서', width)
    await expect(editor).toHaveValue(edited)
    await expect(page.getByLabel('특이사항·비고', { exact: true })).toHaveValue(note)
    assert.deepEqual(await (await page.request.get(`${baseURL}/api/issues`)).json(), initial)
    await page.screenshot({ path: `test-results/mvp-flow-${width}.png`, fullPage: true })
    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(page.getByText('아직 생성한 보고서가 없습니다.')).toBeVisible()
    await page.getByText('반복 사용할 TO 기본 양식', { exact: true }).click()
    await expect(page.getByLabel('기본 양식 표 제목', { exact: true })).toHaveValue('가상 검증 TO')
    await auditPage(page)
    assert.deepEqual(errors, [])
  } finally { await context.close() }
}
try {
  const tests = (await readdir('tests')).filter(file => file.endsWith('.test.ts')).sort().map(file => `tests/${file}`)
  await check('규칙 단위 검사', () => command(['--import', 'tsx', '--test', ...tests]))
  for (const name of ['layout', 'issues', 'reports', 'to-tables']) await check(`기존 ${name} 회귀`, () => command([`scripts/check-${name}.mjs`]))
  const browser = await chromium.launch()
  evidence.browser = browser.version()
  try { for (const width of evidence.widths) await check(`전체 업무 흐름·접근성 기초 ${width}px`, () => userFlow(width, browser)) }
  finally { await browser.close() }
  evidence.status = 'passed'
} catch (error) { evidence.status = 'failed'; console.error(error); process.exitCode = 1 }
finally {
  evidence.completedAt = new Date().toISOString()
  await writeFile('docs/evidence/mvp-results.json', `${JSON.stringify(evidence, null, 2)}\n`)
}
