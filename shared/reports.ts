import { z } from 'zod'
import { issueSchema, normalizeIssues, statusLabels, type Issue } from './issues'

const dateSchema = z.iso.date({ error: '날짜를 YYYY-MM-DD 형식으로 입력해 주세요.' })
const periodSchema = z.object({ startDate: dateSchema, endDate: dateSchema }).strict()
export const weeklyRequestSchema = z.object({
  previous: periodSchema,
  current: periodSchema,
  projectKeys: z.array(z.string().trim().min(1).transform(value => value.toUpperCase())).optional(),
}).strict().superRefine((value, context) => {
  for (const period of ['previous', 'current'] as const) {
    if (value[period].startDate > value[period].endDate) context.addIssue({ code: 'custom', path: [period, 'endDate'], message: '종료일은 시작일보다 빠를 수 없습니다.' })
  }
  if (value.previous.endDate >= value.current.startDate) context.addIssue({ code: 'custom', path: ['current', 'startDate'], message: '금주 시작일은 전주 종료일보다 늦어야 합니다.' })
})
export type WeeklyRequest = z.infer<typeof weeklyRequestSchema>
const issueKeys = z.object({ previous: z.array(z.string()), current: z.array(z.string()) })
export const weeklyResponseSchema = z.object({
  markdown: z.string(), sourceIssueKeys: issueKeys,
  periods: z.object({ previous: periodSchema, current: periodSchema }),
  sourceIssues: z.object({ previous: z.array(issueSchema), current: z.array(issueSchema) }),
  duplicateCount: z.number().int().nonnegative(), excludedCount: z.number().int().nonnegative(),
  projectExcludedCount: z.number().int().nonnegative(), periodExcludedCount: z.number().int().nonnegative(),
  dataAsOf: z.iso.datetime(), generatedAt: z.iso.datetime(), mode: z.literal('rules'),
})
export type WeeklyReport = z.infer<typeof weeklyResponseSchema>
const DAY = 86_400_000

export function defaultWeeklyPeriods(now = new Date()): WeeklyRequest {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const part = (type: string) => parts.find(value => value.type === type)!.value
  const today = Date.parse(`${part('year')}-${part('month')}-${part('day')}T00:00:00Z`)
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY
  const date = (offset: number) => new Date(monday + offset * DAY).toISOString().slice(0, 10)
  return { previous: { startDate: date(-7), endDate: date(-1) }, current: { startDate: date(0), endDate: date(6) }, projectKeys: [] }
}

export function filterPeriod(issues: Issue[], period: WeeklyRequest['current']) {
  const start = Date.parse(`${period.startDate}T00:00:00+09:00`)
  const end = Date.parse(`${period.endDate}T00:00:00+09:00`) + DAY
  return issues.filter(issue => { const time = Date.parse(issue.updatedAt); return time >= start && time < end })
}

export function escapeMarkdown(value: string) {
  return value.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\\/g, '\\\\').replace(/[!"#$%&'()*+,\-./:;<=>?@[\]^_\x60{|}~]/g, '\\$&')
}
function reportLine(issue: Issue) {
  const discipline = issue.discipline === 'FE_BE' ? 'FE/BE' : issue.discipline ?? '직무 미분류'
  const owner = escapeMarkdown(issue.assignee?.displayName ?? '미지정')
  const assignment = issue.status === 'done' ? `완료담당: ${owner}` : `담당: ${owner} / 상태: ${statusLabels[issue.status]}`
  return `[${escapeMarkdown(issue.project.name)}] **${escapeMarkdown(issue.summary)}** (${discipline}), — ${assignment}`
}
function section(title: string, period: WeeklyRequest['current'], issues: Issue[]) {
  const groups: string[] = []
  let previousProject = ''
  for (const issue of issues) {
    if (previousProject && issue.project.key !== previousProject) groups.push('')
    groups.push(reportLine(issue))
    previousProject = issue.project.key
  }
  return `## ${title} (${period.startDate} ~ ${period.endDate})\n\n${groups.length ? groups.join('\n') : '해당 기간 업무 없음'}`
}
export function buildWeeklyReport(input: unknown, requestInput: unknown, metadata: { dataAsOf: string; generatedAt: string; duplicateCount?: number }): WeeklyReport {
  const request = weeklyRequestSchema.parse(requestInput)
  // 중복 제거를 기간 필터보다 먼저 수행해야 오래된 스냅샷이 다시 포함되지 않습니다.
  const normalized = normalizeIssues(input)
  const projectKeys = new Set(request.projectKeys ?? [])
  const selected = normalized.issues.filter(issue => !projectKeys.size || projectKeys.has(issue.project.key))
  const previous = filterPeriod(selected, request.previous)
  const current = filterPeriod(selected, request.current)
  const projectExcludedCount = normalized.issues.length - selected.length
  const periodExcludedCount = selected.length - previous.length - current.length
  return weeklyResponseSchema.parse({
    markdown: `${section('전주업무', request.previous, previous)}\n\n${section('금주업무', request.current, current)}\n`,
    sourceIssueKeys: { previous: previous.map(issue => issue.key), current: current.map(issue => issue.key) },
    periods: { previous: request.previous, current: request.current }, sourceIssues: { previous, current },
    duplicateCount: normalized.duplicateCount + (metadata.duplicateCount ?? 0),
    excludedCount: projectExcludedCount + periodExcludedCount, projectExcludedCount, periodExcludedCount,
    dataAsOf: metadata.dataAsOf, generatedAt: metadata.generatedAt, mode: 'rules',
  })
}
