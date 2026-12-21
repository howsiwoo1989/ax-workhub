import { z } from 'zod'
import { issueSchema, normalizeIssues, formatIssueStatus, formatDiscipline, disciplineMappingNotes, type Issue } from './issues'
import { buildCompletionReview, completionReviewSchema, unavailableCompletionReview } from './completion-history'
import { excludedAssigneeIdsSchema, partitionAssignees } from './assignee-scope'

const dateSchema = z.iso.date({ error: '날짜를 YYYY-MM-DD 형식으로 입력해 주세요.' })
const periodSchema = z.object({ startDate: dateSchema, endDate: dateSchema }).strict()
export const weeklyRequestSchema = z.object({
  previous: periodSchema,
  current: periodSchema,
  projectKeys: z.array(z.string().trim().min(1).transform(value => value.toUpperCase())).optional(),
  excludedAssigneeIds: excludedAssigneeIdsSchema.optional(),
}).strict().superRefine((value, context) => {
  for (const period of ['previous', 'current'] as const) {
    if (value[period].startDate > value[period].endDate) context.addIssue({ code: 'custom', path: [period, 'endDate'], message: '종료일은 시작일보다 빠를 수 없습니다.' })
  }
  if (value.previous.endDate >= value.current.startDate) context.addIssue({ code: 'custom', path: ['current', 'startDate'], message: '금주 시작일은 전주 종료일보다 늦어야 합니다.' })
})
export type WeeklyRequest = z.infer<typeof weeklyRequestSchema>
const issueKeys = z.object({ previous: z.array(z.string()), current: z.array(z.string()) })
const periodDiagnosticSchema = z.object({ beforeCount: z.number().int().nonnegative(), afterCount: z.number().int().nonnegative(), snapshotBeforeStart: z.boolean() })
export const weeklyResponseSchema = z.object({
  basis: z.literal('dueDate'),
  markdown: z.string(), sourceIssueKeys: issueKeys,
  periods: z.object({ previous: periodSchema, current: periodSchema }),
  sourceIssues: z.object({ previous: z.array(issueSchema), current: z.array(issueSchema) }),
  duplicateCount: z.number().int().nonnegative(), excludedCount: z.number().int().nonnegative(),
  projectExcludedCount: z.number().int().nonnegative(), periodExcludedCount: z.number().int().nonnegative(),
  diagnostics: z.object({
    selectedIssueCount: z.number().int().nonnegative(),
    earliestDueDate: z.iso.date().nullable(), latestDueDate: z.iso.date().nullable(),
    previous: periodDiagnosticSchema, current: periodDiagnosticSchema,
  }),
  periodExcludedIssues: z.array(issueSchema),
  undatedIssues: z.array(issueSchema),
  assigneeExcludedIssues: z.array(issueSchema).default([]),
  completionReview: completionReviewSchema.default(unavailableCompletionReview),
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

export function filterPeriod(issues: Issue[], period: WeeklyRequest['current'], basis: 'dueDate' | 'updatedAt' = 'dueDate') {
  // 수정 시각은 한국 날짜로 변환하며 기존 기한 기준과 양 끝 포함 정책은 유지합니다.
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })
  return issues.filter(issue => {
    const parts = basis === 'updatedAt' ? formatter.formatToParts(new Date(issue.updatedAt)) : []
    const part = (type: string) => parts.find(value => value.type === type)!.value
    const date = basis === 'dueDate' ? issue.dueDate : `${part('year')}-${part('month')}-${part('day')}`
    return date && date >= period.startDate && date <= period.endDate
  })
}

function diagnosePeriod(issues: Issue[], period: WeeklyRequest['current'], dataAsOf: string) {
  const start = Date.parse(`${period.startDate}T00:00:00+09:00`)
  return {
    beforeCount: issues.filter(issue => issue.dueDate && issue.dueDate < period.startDate).length,
    afterCount: issues.filter(issue => issue.dueDate && issue.dueDate > period.endDate).length,
    snapshotBeforeStart: Date.parse(dataAsOf) < start,
  }
}
export function formatReportTime(value: string) {
  return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(value))
}

export function escapeMarkdown(value: string) {
  return value.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\\/g, '\\\\').replace(/[!"#$%&'()*+,\-./:;<=>?@[\]^_\x60{|}~]/g, '\\$&')
}
export function splitReportTitle(summary: string) {
  const value = summary.trim()
  const match = /^\[([^\]\r\n]+)\]\s*([\s\S]*)$/.exec(value)
  if (!match?.[1]?.trim()) return { tag: null, title: value }
  return { tag: match[1].trim(), title: match[2]?.trim() || value }
}
function reportLine(issue: Issue, title: string) {
  const discipline = formatDiscipline(issue.discipline)
  const owner = escapeMarkdown(issue.assignee?.displayName ?? '미지정')
  const assignment = `상태: ${escapeMarkdown(formatIssueStatus(issue))} / 담당: ${owner}`
  const mappingNote = issue.disciplineMapping && issue.disciplineMapping !== 'mapped' ? ` / 직무 확인: ${disciplineMappingNotes[issue.disciplineMapping]}` : ''
  return `- **${escapeMarkdown(title)}** (${discipline}), — ${assignment}${mappingNote}`
}
function groupedLines(issues: Issue[]) {
  const groups = new Map<string | null, { issue: Issue; title: string }[]>()
  for (const issue of issues) {
    const { tag, title } = splitReportTitle(issue.summary)
    const rows = groups.get(tag)
    if (rows) rows.push({ issue, title })
    else groups.set(tag, [{ issue, title }])
  }
  const compare = (a: string | null, b: string | null) => a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1
  return [...groups].sort(([a], [b]) => compare(a, b)).map(([tag, rows]) =>
    `**${tag === null ? '제목 태그 없음' : escapeMarkdown(`[${tag}]`)}**\n\n${rows.map(row => reportLine(row.issue, row.title)).join('\n')}`
  ).join('\n\n')
}
function section(title: string, period: WeeklyRequest['current'], issues: Issue[], diagnostic: z.infer<typeof periodDiagnosticSchema>) {
  const emptyNote = !issues.length ? '\n\n현재 조회 결과에 이 기간으로 기한이 설정된 업무가 없다는 뜻이며, 실제 수행한 업무나 계획이 없다는 뜻은 아닙니다.' : ''
  const snapshotNote = diagnostic.snapshotBeforeStart ? '\n\n조회 기준 시각 이후의 기간입니다. 이미 등록된 기한으로 분류하며, 이후 기한 변경은 전체 재조회 후 반영됩니다.' : ''
  return `## ${title} (${period.startDate} ~ ${period.endDate})\n\n${issues.length ? groupedLines(issues) : '해당 기간 업무 없음 (기한 기준)'}${emptyNote}${snapshotNote}`
}
export function buildWeeklyReport(input: unknown, requestInput: unknown, metadata: { dataAsOf: string; generatedAt: string; duplicateCount?: number; completionHistory?: unknown }): WeeklyReport {
  const request = weeklyRequestSchema.parse(requestInput)
  // 중복 제거를 기간 필터보다 먼저 수행해야 오래된 스냅샷이 다시 포함되지 않습니다.
  const normalized = normalizeIssues(input)
  const projectKeys = new Set(request.projectKeys ?? [])
  const projectSelected = normalized.issues.filter(issue => !projectKeys.size || projectKeys.has(issue.project.key))
  const { includedIssues: selected, excludedIssues: assigneeExcludedIssues } = partitionAssignees(projectSelected, request.excludedAssigneeIds)
  const previous = filterPeriod(selected, request.previous)
  const current = filterPeriod(selected, request.current)
  const projectExcludedCount = normalized.issues.length - projectSelected.length
  const undatedIssues = selected.filter(issue => !issue.dueDate)
  const includedKeys = new Set([...previous, ...current].map(issue => issue.key))
  const periodExcludedIssues = selected.filter(issue => issue.dueDate && !includedKeys.has(issue.key))
  const periodExcludedCount = periodExcludedIssues.length
  const dueDates = selected.flatMap(issue => issue.dueDate ? [issue.dueDate] : []).sort()
  const diagnostics = {
    selectedIssueCount: selected.length,
    earliestDueDate: dueDates[0] ?? null, latestDueDate: dueDates.at(-1) ?? null,
    previous: diagnosePeriod(selected, request.previous, metadata.dataAsOf),
    current: diagnosePeriod(selected, request.current, metadata.dataAsOf),
  }
  const datedCount = selected.length - undatedIssues.length
  const policy = `집계 기준: Jira 기한(duedate), 시작일·종료일 포함. 마지막 수정일·스프린트·실제 완료일 기준이 아닙니다. 기한은 예정 일정이며 상태·담당자는 조회 시점의 현재 값입니다.\n\n조회 기준 시각: ${formatReportTime(metadata.dataAsOf)} (한국 시간).\n\n기한이 있는 선택 프로젝트 업무 ${datedCount}건 중 전주·금주 양쪽 기간 밖 ${periodExcludedCount}건은 기간 본문에서 제외했습니다. 두 기간 사이의 공백 날짜도 제외 대상입니다. 기간별 이전·이후 건수에는 다른 보고 기간의 업무가 포함될 수 있습니다. 동일한 제목도 이슈 키가 다르면 각각 표시합니다.`
  return weeklyResponseSchema.parse({
    basis: 'dueDate',
    markdown: `${policy}${assigneeExcludedIssues.length ? `\n\n담당자 집계 제외 설정으로 선택 프로젝트의 업무 ${assigneeExcludedIssues.length}건을 제외했습니다. 원본 이슈 기록은 변경하지 않았습니다.` : ''}\n\n${section('전주업무', request.previous, previous, diagnostics.previous)}\n\n${section('금주업무', request.current, current, diagnostics.current)}\n`,
    sourceIssueKeys: { previous: previous.map(issue => issue.key), current: current.map(issue => issue.key) },
    periods: { previous: request.previous, current: request.current }, sourceIssues: { previous, current },
    duplicateCount: normalized.duplicateCount + (metadata.duplicateCount ?? 0),
    excludedCount: projectExcludedCount + assigneeExcludedIssues.length + periodExcludedCount + undatedIssues.length, projectExcludedCount, periodExcludedCount,
    diagnostics, periodExcludedIssues, undatedIssues, assigneeExcludedIssues,
    completionReview: buildCompletionReview(selected, includedKeys, request, metadata.dataAsOf, metadata.completionHistory),
    dataAsOf: metadata.dataAsOf, generatedAt: metadata.generatedAt, mode: 'rules',
  })
}
