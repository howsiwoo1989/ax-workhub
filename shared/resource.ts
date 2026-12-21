import { countIssues, formatDiscipline, normalizeIssues, type Issue } from './issues'

export const concentrationThreshold = 3

export function summarizeResources(input: unknown, projectKey = '') {
  const normalized = normalizeIssues(input)
  const issues = normalized.issues.filter(issue => !projectKey || issue.project.key === projectKey)
  const counts = countIssues(issues)
  const groups = new Map<string | null, Issue[]>()
  for (const issue of issues) {
    const id = issue.assignee?.id ?? null
    groups.set(id, [...(groups.get(id) ?? []), issue])
  }
  const ids = [...groups.keys()].filter((id): id is string => id !== null).sort()
  const assignees = [...groups].map(([id, rows]) => {
    const name = rows[0]!.assignee?.displayName ?? '담당자 미지정'
    const sameNames = ids.filter(key => groups.get(key)![0]!.assignee?.displayName === name)
    const label = id !== null && sameNames.length > 1 ? `${name} (동명이인 ${sameNames.indexOf(id) + 1})` : name
    const counts = countIssues(rows)
    const activeCount = counts.todo + counts.in_progress
    return { id, label, counts, activeCount, concentrated: id !== null && activeCount >= concentrationThreshold, issues: rows }
  }).sort((a, b) => a.id === null ? 1 : b.id === null ? -1 : b.activeCount - a.activeCount || a.label.localeCompare(b.label, 'ko') || a.id.localeCompare(b.id))
  const disciplines = (['FE', 'BE', 'FE_BE', 'PLAN', null] as const).map(key => {
    const counts = countIssues(issues.filter(issue => issue.discipline === key))
    return { key, label: formatDiscipline(key), counts, activeCount: counts.todo + counts.in_progress }
  })
  const unassigned = assignees.find(group => group.id === null)
  // 계정 활성 여부는 현재 Issue 계약에 없습니다. 이름·업무량으로 퇴사 여부를 추측하지 않습니다.
  return { counts, issues, assignees, disciplines, activeCount: counts.todo + counts.in_progress,
    unassignedCount: unassigned?.counts.total ?? 0, unassignedActiveCount: unassigned?.activeCount ?? 0,
    concentratedCount: assignees.filter(group => group.concentrated).length, duplicateCount: normalized.duplicateCount }
}
