import type { Issue } from '../../shared/issues'
import type { CompletionHistory } from '../../shared/completion-history'

// 명시적으로 작성한 합성 상태 전환입니다. updatedAt이나 현재 상태에서 완료일을 만들어내지 않습니다.
const events: Record<string, CompletionHistory['histories'][number]['events']> = {
  'WEB-1': [{ id: 'mock-web-completion-1', occurredAt: '2026-12-15T01:00:00.000Z', fromStatus: 'in_progress', toStatus: 'done' }],
  'HUB-6': [{ id: 'mock-hub-completion-6', occurredAt: '2026-12-15T02:00:00.000Z', fromStatus: 'in_progress', toStatus: 'done' }],
}
export function mockCompletionHistory(issues: Issue[], dataAsOf: string): CompletionHistory {
  return { dataAsOf, histories: issues.map(issue => ({ issueKey: issue.key, complete: true, events: events[issue.key] ?? [] })) }
}
