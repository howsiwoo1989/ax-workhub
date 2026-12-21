import { z } from 'zod'
import { normalizeIssues } from './issues'

// 공개 테스트용 식별자입니다. 실제 로컬 사이트·프로젝트는 서버 환경변수로만 읽습니다.
export const JIRA_PROJECT = 'LOCAL'
export const jiraFields = ['summary', 'project', 'status', 'assignee', 'updated', 'labels', 'duedate', 'duedate']
// MCP는 초를 생략한 분 단위 문자열도 반환합니다. 두 정밀도를 명시적으로
// 검증하며 시간대 없는 값·잘못된 달력 날짜를 Date.parse로 느슨하게 허용하지 않습니다.
export const jiraUpdatedSchema = z.string()
  .transform(value => value.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))
  .pipe(z.union([z.iso.datetime({ offset: true }), z.iso.datetime({ offset: true, precision: -1 })]))
  .transform(value => new Date(value).toISOString())
export const jiraProjectKeySchema = z.string().regex(/^[A-Z][A-Z0-9_]{0,39}$/)
function jiraRowSchema(projectKey = JIRA_PROJECT) {
  const project = jiraProjectKeySchema.parse(projectKey)
  return z.object({
  key: z.string().regex(new RegExp(`^${project}-\\d+$`)),
  fields: z.object({
    summary: z.string().trim().min(1),
    project: z.object({ key: z.literal(project), name: z.string().trim().min(1) }),
    status: z.object({ name: z.string(), statusCategory: z.object({ key: z.string() }).nullish() }).nullish(),
    assignee: z.object({ accountId: z.string(), displayName: z.string().nullish() }).nullish(),
    updated: jiraUpdatedSchema,
    labels: z.array(z.string()).nullish(),
    duedate: z.iso.date().nullish(),
  }),
})
}
export function createJiraPageSchema(projectKey = JIRA_PROJECT) { return z.object({
  issues: z.array(jiraRowSchema(projectKey)).max(100), isLast: z.boolean(), nextPageToken: z.string().min(1).nullish(),
}).superRefine((page, ctx) => {
  if (!page.isLast && !page.nextPageToken) ctx.addIssue({ code: 'custom', message: '페이지 토큰 누락' })
}) }
export const jiraPageSchema = createJiraPageSchema()
export function mapDisciplineLabels(labels?: string[] | null) {
  const values = new Set((labels ?? []).map(value => value.trim()).filter(Boolean))
  if (!values.size) return { discipline: null, disciplineMapping: 'missing' } as const
  const plan = values.has('기획'), fe = values.has('프론트엔드'), be = values.has('백엔드')
  if (plan && (fe || be)) return { discipline: null, disciplineMapping: 'conflict' } as const
  if (plan) return { discipline: 'PLAN', disciplineMapping: 'mapped' } as const
  if (fe && be) return { discipline: 'FE_BE', disciplineMapping: 'mapped' } as const
  if (fe) return { discipline: 'FE', disciplineMapping: 'mapped' } as const
  if (be) return { discipline: 'BE', disciplineMapping: 'mapped' } as const
  return { discipline: null, disciplineMapping: 'unmapped' } as const
}
export function mapJiraIssues(input: unknown, projectKey = JIRA_PROJECT) {
  const rows = z.array(jiraRowSchema(projectKey)).parse(input)
  return normalizeIssues(rows.map(({ key, fields: f }) => ({
    key, project: f.project, summary: f.summary,
    status: ({ new: 'todo', indeterminate: 'in_progress', done: 'done' } as Record<string, string>)[f.status?.statusCategory?.key ?? ''] ?? 'unknown',
    sourceStatus: f.status?.name.trim() || '알 수 없음',
    assignee: f.assignee?.accountId.trim() ? { id: f.assignee.accountId.trim(), displayName: f.assignee.displayName?.trim() || '알 수 없음' } : null,
    ...mapDisciplineLabels(f.labels), updatedAt: f.updated,
    ...(f.duedate ? { dueDate: f.duedate } : {}),
  })))
}

// 외부 응답 본문은 예외 메시지에 포함하지 않습니다.
export function unwrapMcpResult(input: unknown) {
  const result = z.object({ isError: z.boolean().optional(), structuredContent: z.unknown().optional(), content: z.unknown().optional() }).parse(input)
  if (result.isError) throw new Error('MCP 조회 실패')
  let payload: unknown = result.structuredContent
  if (payload == null) {
    const blocks = z.array(z.object({ type: z.string(), text: z.string().optional() })).parse(result.content)
    const text = blocks.find(block => block.type === 'text')?.text
    if (!text || text.length > 4_000_000) throw new Error('MCP 응답 확인 필요')
    payload = JSON.parse(text)
  }
  const wrapper = z.object({ data: z.unknown().optional() }).parse(payload)
  return wrapper.data ?? payload
}

// 값·자유 형식 키·Zod 메시지는 기록하지 않고 계약의 고정 필드와 타입만 반환합니다.
export function safeJiraShape(input: unknown, depth = 0): unknown {
  if (input === null) return 'null'
  if (Array.isArray(input)) return { type: 'array', length: input.length, first: depth < 4 ? safeJiraShape(input[0], depth + 1) : undefined }
  if (typeof input !== 'object') return typeof input
  const allowed = ['data', 'result', 'content', 'structuredContent', 'isError', 'type', 'text', 'issues', 'isLast', 'nextPageToken', 'key', 'fields', 'summary', 'project', 'name', 'status', 'statusCategory', 'assignee', 'accountId', 'displayName', 'updated', 'labels', 'duedate', 'total', 'startAt', 'maxResults']
  const entries = Object.entries(input as Record<string, unknown>)
  return { type: 'object', unknownKeys: entries.filter(([key]) => !allowed.includes(key)).length,
    fields: Object.fromEntries(entries.filter(([key]) => allowed.includes(key)).map(([key, value]) => [key, depth < 4 ? safeJiraShape(value, depth + 1) : typeof value])) }
}
export function safeJiraValidation(error: unknown) {
  const allowed = new Set(['data', 'result', 'content', 'structuredContent', 'issues', 'isLast', 'nextPageToken', 'key', 'fields', 'summary', 'project', 'name', 'status', 'statusCategory', 'assignee', 'accountId', 'displayName', 'updated', 'labels', 'duedate'])
  return error instanceof z.ZodError ? error.issues.slice(0, 8).map(issue => ({ code: issue.code, path: issue.path.map(key => typeof key === 'number' ? '*' : allowed.has(String(key)) ? key : '?') })) : [{ code: error instanceof SyntaxError ? 'invalid_json' : 'response_error' }]
}
