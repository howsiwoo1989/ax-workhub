import { z } from 'zod'
import { type Issue } from './issues'

// 계정 활성 상태나 재직 여부는 추측하지 않고 사용자가 지정한 ID만 제외합니다.
export const excludedAssigneeIdsSchema = z.array(z.string().min(1).max(256)).max(500).transform(ids => [...new Set(ids)].sort())
export function partitionAssignees(issues: Issue[], ids: readonly string[] = []) {
  const excluded = new Set(ids)
  const includedIssues: Issue[] = [], excludedIssues: Issue[] = []
  for (const issue of issues) (issue.assignee && excluded.has(issue.assignee.id) ? excludedIssues : includedIssues).push(issue)
  return { includedIssues, excludedIssues, handoffIssues: excludedIssues.filter(issue => issue.status === 'todo' || issue.status === 'in_progress') }
}
export function assigneeOptions(issues: Issue[]) {
  const owners = new Map<string, string>()
  for (const issue of [...issues].sort((a, b) => a.key.localeCompare(b.key))) if (issue.assignee) owners.set(issue.assignee.id, issue.assignee.displayName)
  return [...owners].sort(([a], [b]) => a.localeCompare(b)).map(([id, name]) => {
    const same = [...owners].filter(([, value]) => value === name).map(([key]) => key).sort()
    return { id, label: same.length > 1 ? `${name} (동명이인 ${same.indexOf(id) + 1})` : name }
  })
}
