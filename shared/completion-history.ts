import { z } from 'zod'
import { issueSchema, statuses, type Issue } from './issues'

const keySchema = z.string().trim().min(1).transform(value => value.toUpperCase())
const timestamp = z.iso.datetime({ offset: true }).transform(value => new Date(value).toISOString())
export const statusTransitionSchema = z.object({
  id: z.string().trim().min(1).max(200), occurredAt: timestamp,
  fromStatus: z.enum(statuses), toStatus: z.enum(statuses),
}).strict()
export const completionHistorySchema = z.object({
  dataAsOf: timestamp,
  histories: z.array(z.object({ issueKey: keySchema, complete: z.boolean(), events: z.array(statusTransitionSchema) }).strict()),
}).strict()
export type CompletionHistory = z.infer<typeof completionHistorySchema>
export const completionCandidateSchema = z.object({ issue: issueSchema, completedAt: timestamp, transitionId: z.string().min(1) })
export const completionReviewSchema = z.object({
  state: z.enum(['unavailable', 'failed', 'partial', 'ready']),
  dataAsOf: timestamp.nullable(),
  candidates: z.object({ previous: z.array(completionCandidateSchema), current: z.array(completionCandidateSchema) }),
  uncheckedIssueKeys: z.array(keySchema),
}).superRefine((value, context) => {
  const candidates = [...value.candidates.previous, ...value.candidates.current]
  if (['ready', 'partial'].includes(value.state) && !value.dataAsOf) context.addIssue({ code: 'custom', message: '조회된 완료 이력의 기준 시각이 필요합니다.' })
  if (value.state === 'ready' && value.uncheckedIssueKeys.length) context.addIssue({ code: 'custom', message: '확인되지 않은 이력은 부분 조회로 표시합니다.' })
  if (candidates.some(candidate => candidate.issue.status !== 'done' || candidate.completedAt > candidate.issue.updatedAt || (value.dataAsOf && candidate.completedAt > value.dataAsOf))) context.addIssue({ code: 'custom', message: '완료 후보의 상태와 시각을 확인해 주세요.' })
  if (['unavailable', 'failed'].includes(value.state) && candidates.length) context.addIssue({ code: 'custom', message: '미조회·실패 상태에서는 완료 후보를 확정하지 않습니다.' })
  if (new Set(candidates.map(candidate => candidate.issue.key)).size !== candidates.length) context.addIssue({ code: 'custom', message: '완료 후보가 중복됐습니다.' })
})
export type CompletionReview = z.infer<typeof completionReviewSchema>
export type CompletionCandidate = z.infer<typeof completionCandidateSchema>
export function unavailableCompletionReview(): CompletionReview {
  return { state: 'unavailable', dataAsOf: null, candidates: { previous: [], current: [] }, uncheckedIssueKeys: [] }
}
type Periods = Record<'previous' | 'current', { startDate: string; endDate: string }>
const koreanDate = (value: string) => {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value))
  const part = (type: string) => parts.find(value => value.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}
export function buildCompletionReview(selected: Issue[], includedKeys: Set<string>, periods: Periods, dataAsOf: string, input?: unknown): CompletionReview {
  if (input === undefined) return unavailableCompletionReview()
  const eligible = selected.filter(issue => issue.status === 'done' && !includedKeys.has(issue.key))
  const review: CompletionReview = { state: 'ready', dataAsOf, candidates: { previous: [], current: [] }, uncheckedIssueKeys: [] }
  const parsed = completionHistorySchema.safeParse(input)
  if (!parsed.success || parsed.data.dataAsOf !== new Date(dataAsOf).toISOString() || new Set(parsed.data.histories.map(history => history.issueKey)).size !== parsed.data.histories.length) {
    return { ...review, state: 'failed', dataAsOf: null, uncheckedIssueKeys: eligible.map(issue => issue.key) }
  }
  const histories = new Map(parsed.data.histories.map(history => [history.issueKey, history]))
  for (const issue of eligible) {
    const history = histories.get(issue.key)
    if (!history?.complete) { review.uncheckedIssueKeys.push(issue.key); continue }
    const byId = new Map<string, typeof history.events[number]>()
    const byTime = new Map<string, typeof history.events[number]>()
    let invalid = false
    for (const event of history.events) {
      const previous = byId.get(event.id)
      const sameTime = byTime.get(event.occurredAt)
      if ((previous && JSON.stringify(previous) !== JSON.stringify(event)) ||
        (sameTime && (sameTime.fromStatus !== event.fromStatus || sameTime.toStatus !== event.toStatus)) ||
        event.occurredAt > parsed.data.dataAsOf || event.occurredAt > issue.updatedAt) { invalid = true; break }
      byId.set(event.id, event)
      if (!sameTime || event.id < sameTime.id) byTime.set(event.occurredAt, event)
    }
    const events = [...byTime.values()].sort((a, b) => a.occurredAt < b.occurredAt ? -1 : a.occurredAt > b.occurredAt ? 1 : 0)
    for (let index = 1; index < events.length; index++) {
      if (events[index - 1]!.toStatus !== events[index]!.fromStatus) invalid = true
    }
    if (events.length && events.at(-1)!.toStatus !== issue.status) invalid = true
    if (invalid) { review.uncheckedIssueKeys.push(issue.key); continue }
    // 현재 재오픈된 이슈는 eligible에서 제외합니다. 반복 완료는 최종 완료 전환 하나만 사용합니다.
    const completed = events.filter(event => event.fromStatus !== 'done' && event.toStatus === 'done').at(-1)
    if (!completed) continue
    if (completed.fromStatus === 'unknown') { review.uncheckedIssueKeys.push(issue.key); continue }
    const date = koreanDate(completed.occurredAt)
    for (const period of ['previous', 'current'] as const) {
      if (date >= periods[period].startDate && date <= periods[period].endDate) {
        review.candidates[period].push({ issue, completedAt: completed.occurredAt, transitionId: completed.id })
      }
    }
  }
  if (review.uncheckedIssueKeys.length) review.state = 'partial'
  return completionReviewSchema.parse(review)
}
