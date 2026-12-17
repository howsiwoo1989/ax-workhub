import test from 'node:test'
import assert from 'node:assert/strict'
import { cloneToTable, defaultToMonth, emptyToTable, exportReportMarkdown, remarksSchema, renderWeeklyDocument, renderToTable, totalTo, toMonthSchema, toTableDraftSchema, toTableSchema, toTableValidationMessages } from '../shared/to-table'
import { renderReportMarkdown } from '../shared/markdown'
const validTable = () => ({ ...emptyToTable(), rows: [{ group: '가상 팀', role: '개발', duties: '가상 업무', to: '0' }] })

test('제목과 모든 행 필수값·공백·빈 행 목록을 거부하며 0은 허용한다', () => {
  assert.equal(toTableSchema.safeParse(validTable()).success, true)
  for (const blank of ['', '  \t\n', '\u3000']) {
    assert.equal(toTableSchema.safeParse({ ...validTable(), title: blank }).success, false)
    for (const field of ['group', 'role', 'duties', 'to']) {
      const table = validTable()
      Object.assign(table.rows[0]!, { [field]: blank })
      assert.equal(toTableSchema.safeParse(table).success, false)
      assert.throws(() => renderWeeklyDocument('', table, '2026-12', ''))
      assert.throws(() => exportReportMarkdown('', table, '2026-12', ''))
    }
  }
  assert.equal(toTableSchema.safeParse({ ...validTable(), rows: [] }).success, false)
  const second = validTable()
  second.rows.push({ group: '', role: '', duties: '', to: '' })
  assert.match(toTableValidationMessages(second).join('\n'), /2행:/)
})

test('이전 버전의 빈 양식은 읽어서 보존하되 저장·출력에는 필수 검사를 적용한다', () => {
  const draft = emptyToTable()
  draft.rows[0]!.group = '보존할 가상 구분'
  assert.deepEqual(toTableDraftSchema.parse(draft), draft)
  assert.equal(toTableSchema.safeParse(draft).success, false)
  assert.equal(toTableSchema.safeParse(toTableDraftSchema.parse(JSON.parse(JSON.stringify(validTable())))).success, true)
})

test('TO 합계는 소수 둘째 자리까지 정확하며 미입력을 추측하지 않는다', () => {
  assert.equal(totalTo(['0.1', '0.2', '1.50']), '1.8')
  assert.equal(totalTo(['100']), '100')
  assert.equal(totalTo(['0']), '0')
  assert.equal(totalTo(['', '0.5']), '미입력')
  assert.equal(totalTo([]), '0')
  for (const to of ['-1', 'NaN', '1.001', 'Infinity', '1e2']) assert.equal(toTableSchema.safeParse({ ...emptyToTable(), rows: [{ group: '', role: '', duties: '', to }] }).success, false)
})
test('표는 같은 구분을 병합하고 입력 HTML을 이스케이프한다', () => {
  const table = emptyToTable()
  table.rows = ['0.5', '1'].map(to => ({ group: '<팀>', role: '<script>alert(1)</script>', duties: '첫줄\n다음줄', to }))
  const html = renderToTable(table)
  assert.match(html, /rowspan="2"/)
  assert.match(html, />1.5<\/td>/)
  assert.match(html, /&lt;script&gt;/)
  assert.doesNotMatch(html, /<script>/)
})
test('공통 표는 기본 양식과 독립적이며 업무 본문 앞에 한 번만 출력한다', () => {
  const template = validTable()
  const table = cloneToTable(template)
  table.rows[0]!.to = '0.5'
  assert.equal(template.rows[0]!.to, '0')
  const markdown = '## 전주업무 (기간)\n\n**업무**\n\n## 금주업무 (기간)\n\n업무\n'
  const html = renderWeeklyDocument(markdown, table, '2026-12', '이번 주 메모')
  assert.equal((html.match(/<table /g) ?? []).length, 1)
  assert.ok(html.indexOf('</table>') < html.indexOf('전주업무'))
  assert.ok(html.indexOf('금주업무') < html.indexOf('특이사항·비고'))
  assert.match(html, /2026년 12월/)
  assert.match(html, /<strong>업무<\/strong>/)
  assert.doesNotMatch(html, /:::to-/)
})
test('기준 월은 한국 시간 월 경계를 따르고 잘못된 월을 거부한다', () => {
  assert.equal(defaultToMonth(new Date('2026-12-31T14:59:59Z')), '2026-12')
  assert.equal(defaultToMonth(new Date('2026-12-31T15:00:00Z')), '2027-01')
  for (const month of ['', '2026-00', '2026-13', '2026-1', '<script>']) {
    assert.equal(toMonthSchema.safeParse(month).success, false)
    assert.throws(() => renderWeeklyDocument('', emptyToTable(), month, ''))
  }
})
test('비고는 일반 문자와 줄바꿈을 유지하고 HTML을 실행하지 않는다', () => {
  const note = '<script>alert(1)</script>\n**원래 기호** & 다음 줄'
  const html = renderWeeklyDocument('**업무**', validTable(), '2026-12', note)
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;<br>\*\*원래 기호\*\* &amp; 다음 줄/)
  assert.doesNotMatch(html, /<script>/)
  assert.match(renderWeeklyDocument('', validTable(), '2026-12', '  \n'), /없음/)
  assert.equal(remarksSchema.safeParse('가'.repeat(10001)).success, false)
})
test('Markdown 복사도 공통 표 한 개·소계·월·하단 비고를 보존한다', () => {
  const table = emptyToTable()
  table.rows[0] = { group: '가상 팀', role: 'FE|BE', duties: '<태그>', to: '0.5' }
  const output = exportReportMarkdown('## 전주업무\n\n업무\n\n## 금주업무\n\n업무', table, '2027-01', '## 원래 기호\n<script>메모</script>')
  const html = renderReportMarkdown(output)
  assert.equal((html.match(/<table>/g) ?? []).length, 1)
  assert.match(output, /2027년 01월/)
  assert.match(output, /가상 팀 소계/)
  assert.match(html, /FE\|BE/)
  assert.match(html, /## 원래 기호/)
  assert.match(html, /&lt;script&gt;메모&lt;\/script&gt;/)
  assert.doesNotMatch(html, /<script>/)
  assert.ok(output.indexOf('금주업무') < output.indexOf('특이사항·비고'))
})
