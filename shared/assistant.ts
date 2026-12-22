import { z } from 'zod'
import { defaultWeeklyPeriods, filterPeriod, splitReportTitle } from './reports'
import { countIssues, statusLabels, formatDiscipline, type Issue } from './issues'
import { excludedAssigneeIdsSchema, partitionAssignees } from './assignee-scope'
export const assistantTemplates = [
  { key: 'check', title: '미배정·미분류 이슈 점검 요청 메시지 작성', description: '담당자가 없거나 상태가 미분류인 이슈를 확인해요.' },
  { key: 'summary', title: '프로젝트별 진행 현황 한눈에 요약', description: '프로젝트별 현재 상태와 업무 수를 정리해요.' },
  { key: 'followup', title: '지연·진행 중 이슈 팔로업 안내 초안', description: '예정·진행 중 이슈를 확인해요. 지연 여부는 단정하지 않아요.' },
] as const
export const assistantRequestSchema = z.object({
  scope: z.enum(['weekly', 'all']).default('weekly'),
  groupBy: z.enum(['assignee', 'category']).default('assignee'),
  template: z.enum(['check', 'summary', 'followup']),
  project: z.string().trim().max(40).regex(/^[A-Z][A-Z0-9_]*$|^$/),
  tone: z.enum(['channel', 'direct']),
  memo: z.string().trim().max(200),
  excludedAssigneeIds: excludedAssigneeIdsSchema.optional(),
})
export type AssistantRequest = z.infer<typeof assistantRequestSchema>
export function assistantPeriod(now = new Date()) {
  const periods = defaultWeeklyPeriods(now)
  return { startDate: periods.previous.startDate, endDate: periods.current.endDate }
}
function issueLine(issue: Issue) {
  return issue.key + ' · ' + issue.summary + ' / 상태: ' + statusLabels[issue.status] + ' / 담당자: ' + (issue.assignee?.displayName ?? '미지정') + (issue.discipline ? ' / 직무: ' + formatDiscipline(issue.discipline) : '')
}
function followupLines(issues: Issue[], groupBy: AssistantRequest['groupBy']) {
  const groups = new Map<string | null, { label: string; issues: Issue[] }>()
  for (const issue of issues) {
    const category = splitReportTitle(issue.summary).tag
    const key = groupBy === 'assignee' ? issue.assignee?.id ?? null : category
    const label = groupBy === 'assignee' ? issue.assignee?.displayName ?? '담당자 미지정' : category === null ? '카테고리 없음' : `[${category}]`
    const group = groups.get(key)
    if (group) group.issues.push(issue)
    else groups.set(key, { label, issues: [issue] })
  }
  const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0
  const sorted = [...groups].sort(([a, left], [b, right]) => a === null ? 1 : b === null ? -1 : compare(left.label, right.label) || compare(a, b))
  const names = new Map<string, number>()
  return sorted.flatMap(([key, group]) => {
    // 담당자 ID는 분류에만 쓰고 초안에는 노출하지 않습니다. 동명이인은 별도 그룹으로 표시합니다.
    const sameName = groupBy === 'assignee' && key !== null && sorted.filter(([id, value]) => id !== null && value.label === group.label).length > 1
    const index = (names.get(group.label) ?? 0) + 1
    names.set(group.label, index)
    const label = group.label + (sameName ? ` (동명이인 ${index})` : '')
    return [`■ ${groupBy === 'assignee' ? '담당자' : '카테고리'}: ${label} · ${group.issues.length}건`, ...group.issues.map(issue => '- ' + issueLine(issue)), '']
  })
}
export function createAssistantDraft(issues: Issue[], request: z.input<typeof assistantRequestSchema>, now = new Date()) {
  const input = assistantRequestSchema.parse(request)
  const periodSelected = input.scope === 'weekly' ? filterPeriod(issues, assistantPeriod(now), 'updatedAt') : issues
  const { includedIssues: selected, excludedIssues } = partitionAssignees(periodSelected.filter(issue => !input.project || issue.project.key === input.project), input.excludedAssigneeIds)
  const evidence = selected.filter(issue => (input.template === 'summary' || (input.template === 'check'
      ? issue.assignee === null || issue.status === 'unknown'
      : issue.status === 'in_progress' || issue.status === 'todo')))
  if (!evidence.length) return { evidence, excludedIssues, draft: '' }
  const lines = [input.tone === 'channel' ? '팀 여러분, 아래 이슈 현황을 공유드립니다.' : '안녕하세요. 아래 이슈의 현재 상황을 확인 부탁드립니다.']
  if (input.template === 'summary') {
    for (const project of [...new Set(evidence.map(issue => issue.project.key))]) {
      const counts = countIssues(evidence.filter(issue => issue.project.key === project))
      lines.push(project + ': 전체 ' + counts.total + '건 · 예정 ' + counts.todo + '건 · 진행 중 ' + counts.in_progress + '건 · 완료 ' + counts.done + '건 · 미분류 ' + counts.unknown + '건')
    }
  }
  lines.push('', ...(input.template === 'followup' ? followupLines(evidence, input.groupBy) : evidence.map(issueLine)), '')
  lines.push(input.template === 'check' ? '미지정 담당자와 미분류 상태를 확인하고 필요한 정보를 보완해 주세요.' : input.template === 'followup' ? '진행 상황과 지원이 필요한 내용을 알려 주세요. 이 데이터만으로 지연 여부를 판단하지 않았습니다.' : '현재 상태 기준 요약입니다. 과거 변경 이력이나 실제 완료 행위자를 의미하지 않습니다.')
  if (input.memo) lines.push('', '사용자 메모(사실 검증 전): ' + input.memo)
  return { evidence, excludedIssues, draft: lines.join('\n') }
}
