import { z } from 'zod'
const key = z.string().trim().min(1).transform(v => v.toUpperCase())
export const projectSchema = z.object({ key, name: z.string().trim().min(1) })
export const statuses = ['todo', 'in_progress', 'done', 'unknown'] as const
export const statusLabels = { todo: '예정', in_progress: '진행 중', done: '완료', unknown: '미분류' }
export const disciplineLabels = { FE: 'FE', BE: 'BE', FE_BE: 'FE/BE', PLAN: '기획' } as const
export const disciplineMappingNotes = {
  mapped: 'Jira 레이블 기준',
  missing: '직무 레이블이 비어 있거나 전달되지 않았습니다.',
  unmapped: '등록된 레이블에 기획·프론트엔드·백엔드가 없습니다.',
  conflict: '기획과 개발 레이블이 함께 선택돼 직무 확인이 필요합니다.',
} as const
export const issueSchema = z.object({ key, project: projectSchema, summary: z.string().trim().min(1), status: z.enum(statuses), sourceStatus: z.string().min(1), assignee: z.object({ id: z.string().min(1), displayName: z.string().min(1) }).nullable(), discipline: z.enum(['FE', 'BE', 'FE_BE', 'PLAN']).nullable(), disciplineMapping: z.enum(['mapped', 'missing', 'unmapped', 'conflict']).optional(), updatedAt: z.iso.datetime({ offset: true }).transform(v => new Date(v).toISOString()), dueDate: z.iso.date().optional() })
export type Issue = z.infer<typeof issueSchema>
export const formatIssueStatus = (issue: Issue) => `${statusLabels[issue.status]} (원본: ${issue.sourceStatus.trim() || '알 수 없음'})`
export const formatDiscipline = (value: Issue['discipline']) => value ? disciplineLabels[value] : '직무 미분류'
export const countsSchema = z.object({ total: z.number().int().nonnegative(), todo: z.number().int().nonnegative(), in_progress: z.number().int().nonnegative(), done: z.number().int().nonnegative(), unknown: z.number().int().nonnegative() })
export const projectsResponseSchema = z.object({ projects: z.array(projectSchema) })
export const issuesResponseSchema = z.object({ issues: z.array(issueSchema), dataAsOf: z.iso.datetime(), duplicateCount: z.number().int().nonnegative() })
export const dashboardResponseSchema = z.object({ counts: countsSchema, projects: z.array(z.object({ project: projectSchema, counts: countsSchema })), dataAsOf: z.iso.datetime(), duplicateCount: z.number().int().nonnegative() })
export const projectQuerySchema = z.object({ projectKey: key.optional() }).strict()
export function normalizeIssues(input: unknown) {
  const snapshots = z.array(issueSchema).parse(input)
  const latest = new Map<string, Issue>()
  const seen = new Map<string, string>()
  for (const issue of snapshots) {
    const identity = JSON.stringify([issue.key, issue.updatedAt])
    const signature = JSON.stringify(issue)
    if (seen.has(identity) && seen.get(identity) !== signature) throw new Error('동일 시각의 데이터 충돌')
    seen.set(identity, signature)
    if (!latest.has(issue.key) || latest.get(issue.key)!.updatedAt < issue.updatedAt) latest.set(issue.key, issue)
  }
  const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0
  const issues = [...latest.values()].sort((a, b) => compare(a.project.key, b.project.key) || compare(a.key, b.key))
  return { issues, duplicateCount: snapshots.length - issues.length }
}
export function countIssues(issues: Issue[]) {
  const counts = { total: issues.length, todo: 0, in_progress: 0, done: 0, unknown: 0 }
  for (const issue of issues) counts[issue.status]++
  return counts
}
export function filterIssues(issues: Issue[], projectKey?: string) { return projectKey ? issues.filter(issue => issue.project.key === projectKey) : issues }
