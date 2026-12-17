import { z } from 'zod'
import { renderReportMarkdown } from './markdown'

// 저장된 이전 초안은 빈칸을 포함할 수 있으므로 읽기 검증과 사용 전 필수 검증을 구분합니다.
export const toTableDraftSchema = z.object({
  version: z.literal(1), title: z.string().max(200),
  rows: z.array(z.object({ group: z.string().max(200), role: z.string().max(500), duties: z.string().max(2000), to: z.string().regex(/^(?:\d{1,7}(?:\.\d{1,2})?)?$/, 'TO는 0 이상의 숫자로 소수 둘째 자리까지 입력하세요.') })).max(200)
})
const requiredMessages = { group: '구분을 입력하세요.', role: '직무/등급/역할을 입력하세요.', duties: '업무 내용을 입력하세요.', to: 'TO를 입력하세요.' } as const
export const toTableSchema = toTableDraftSchema.superRefine((table, context) => {
  if (!table.title.trim()) context.addIssue({ code: 'custom', path: ['title'], message: '표 제목을 입력하세요.' })
  if (!table.rows.length) context.addIssue({ code: 'custom', path: ['rows'], message: '업무 행을 한 개 이상 추가하세요.' })
  table.rows.forEach((row, index) => {
    for (const field of Object.keys(requiredMessages) as (keyof typeof requiredMessages)[]) {
      if (!row[field].trim()) context.addIssue({ code: 'custom', path: ['rows', index, field], message: requiredMessages[field] })
    }
  })
})
export function toTableValidationMessages(input: unknown) {
  const result = toTableSchema.safeParse(input)
  return result.success ? [] : result.error.issues.map(issue => `${issue.path[0] === 'rows' && typeof issue.path[1] === 'number' ? `${issue.path[1] + 1}행: ` : ''}${issue.message}`)
}
export type ToTable = z.infer<typeof toTableSchema>
export const emptyToTable = (): ToTable => ({ version: 1, title: '웹개발 TO', rows: [{ group: '', role: '', duties: '', to: '' }] })
export const cloneToTable = (table: ToTable): ToTable => JSON.parse(JSON.stringify(table))
export const TO_STORAGE_KEY = 'ax-workhub.to-template.v1'
export function totalTo(values: string[]) {
  if (values.some(value => !/^\d{1,7}(?:\.\d{1,2})?$/.test(value))) return '미입력'
  const cents = values.reduce((sum, value) => { const [whole = '0', fraction = ''] = value.split('.'); return sum + Number(whole) * 100 + Number(fraction.padEnd(2, '0')) }, 0)
  return (cents / 100).toFixed(2).replace(/\.?0+$/, '') || '0'
}
const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!)).replace(/\r?\n/g, '<br>')
export function renderToTable(input: ToTable) {
  const table = toTableSchema.parse(input)
  const groups = new Map<string, typeof table.rows>()
  for (const row of table.rows) groups.set(row.group, [...(groups.get(row.group) ?? []), row])
  const cell = (text: string, extra = '') => `<td style="border:1px solid #aaa;padding:6px;vertical-align:middle" ${extra}>${escape(text)}</td>`
  let html = `<table aria-label="${escape(table.title).replace(/<br>/g, ' ')}" style="border-collapse:collapse;width:100%;font-size:14px"><thead><tr><th colspan="4" style="border:1px solid #aaa;padding:6px;background:#deebf7">${escape(table.title)}</th><th style="border:1px solid #aaa;padding:6px;background:#deebf7">TO</th></tr><tr>${['구분', '번호', '직무/등급/역할', '업무 내용', 'TO'].map(text => `<th scope="col" style="border:1px solid #aaa;padding:6px;background:#deebf7">${text}</th>`).join('')}</tr></thead><tbody>`
  for (const [name, rows] of groups) {
    rows.forEach((row, index) => { html += `<tr>${index === 0 ? cell(name || '미지정', `rowspan="${rows.length}"`) : ''}${cell(String(index + 1))}${cell(row.role)}${cell(row.duties)}${cell(row.to || '미입력')}</tr>` })
    html += `<tr>${cell(`${name || '미지정'} 소계`, 'colspan="4"')}${cell(totalTo(rows.map(row => row.to)))}</tr>`
  }
  return `${html}<tr>${cell('총합', 'colspan="4"')}${cell(totalTo(table.rows.map(row => row.to)))}</tr></tbody></table>`
}
export const toMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'TO 기준 월을 선택하세요.')
export const remarksSchema = z.string().max(10000, '특이사항·비고는 10,000자 이내로 작성하세요.')
export function defaultToMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' }).formatToParts(now)
  return `${parts.find(part => part.type === 'year')!.value}-${parts.find(part => part.type === 'month')!.value}`
}
function monthLabel(month: string) {
  const valid = toMonthSchema.parse(month)
  return `${valid.slice(0, 4)}년 ${valid.slice(5)}월`
}
export function renderWeeklyDocument(markdown: string, input: ToTable, month: string, remarks: string) {
  const note = remarksSchema.parse(remarks)
  return `<section><h2>월 기준 TO · ${monthLabel(month)}</h2>${renderToTable(input)}</section>${renderReportMarkdown(markdown)}<section><h2>특이사항·비고</h2><p>${note.trim() ? escape(note) : '없음'}</p></section>`
}
const markdownText = (value: string) => value.replace(/([\\`*_[\]{}()#+.!<>|~-])/g, '\\$1')
export function exportReportMarkdown(markdown: string, input: ToTable, month: string, remarks: string) {
  const table = toTableSchema.parse(input)
  const cell = (value: string) => markdownText(value.replace(/[\r\n]+/g, ' '))
  const groups = new Map<string, typeof table.rows>()
  for (const row of table.rows) groups.set(row.group, [...(groups.get(row.group) ?? []), row])
  const rows = [...groups].flatMap(([name, entries]) => [
    ...entries.map((row, index) => `| ${cell(name || '미지정')} | ${index + 1} | ${cell(row.role)} | ${cell(row.duties)} | ${row.to || '미입력'} |`),
    `| ${cell(name || '미지정')} 소계 | | | | ${totalTo(entries.map(row => row.to))} |`
  ])
  const note = remarksSchema.parse(remarks)
  return `## 월 기준 TO · ${monthLabel(month)}\n\n### ${cell(table.title)}\n\n| 구분 | 번호 | 직무/등급/역할 | 업무 내용 | TO |\n| --- | --- | --- | --- | --- |\n${rows.join('\n')}\n| 총합 | | | | ${totalTo(table.rows.map(row => row.to))} |\n\n${markdown.trimEnd()}\n\n## 특이사항·비고\n\n${note.trim() ? markdownText(note) : '없음'}\n`
}
