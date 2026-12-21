import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assistantRequestSchema, createAssistantDraft } from '../shared/assistant'
import { readWorkspace } from '../server/repositories/issues'
import type { Issue } from '../shared/issues'
const issues = readWorkspace().issues
test('점검 대상은 미지정 또는 미분류이며 원본은 보존한다', () => {
  const original = JSON.stringify(issues)
  const result = createAssistantDraft(issues, { scope: 'all', template: 'check', project: '', tone: 'channel', memo: '' })
  assert.deepEqual(result.evidence.map(i => i.key), ['HUB-12', 'HUB-3', 'HUB-8', 'LAB-6', 'WEB-1', 'WEB-2'])
  assert.match(result.draft, /미지정/)
  assert.match(result.draft, /미분류/)
  assert.equal(JSON.stringify(issues), original)
})
test('프로젝트별 요약과 빈 프로젝트', () => {
  const request = { scope: 'all', template: 'summary', project: 'HUB', tone: 'direct', memo: '' } as const
  assert.match(createAssistantDraft(issues, request).draft, /전체 13건 · 예정 4건 · 진행 중 3건 · 완료 4건/)
  assert.deepEqual(createAssistantDraft([], { ...request, project: 'LAB' }), { evidence: [], excludedIssues: [], draft: '' })
})
test('팔로업은 예정·진행만 포함하고 지연 및 메모를 사실로 추정하지 않는다', () => {
  const result = createAssistantDraft(issues, { scope: 'all', template: 'followup', project: '', tone: 'direct', memo: '확인 요청' })
  assert.deepEqual(result.evidence.map(i => i.key), ['HUB-10', 'HUB-13', 'HUB-2', 'HUB-3', 'HUB-4', 'HUB-5', 'HUB-9', 'LAB-1', 'LAB-2', 'LAB-4', 'WEB-3'])
  assert.match(result.draft, /지연 여부를 판단하지 않았습니다/)
  assert.match(result.draft, /사용자 메모\(사실 검증 전\): 확인 요청/)
})

const now = new Date('2026-12-21T00:00:00Z')
const weeklyRequest = { template: 'summary', project: '', tone: 'channel', memo: '' } as const

const followupRequest = { template: 'followup', scope: 'all', project: '', tone: 'channel', memo: '' } as const
const groupedIssues = [
  { ...issues[0]!, key: 'T-1', summary: '[결제] 승인 확인', assignee: { id: 'person-a', displayName: '김담당' }, status: 'todo' as const },
  { ...issues[0]!, key: 'T-2', summary: '[결제] 오류 확인', assignee: { id: 'person-b', displayName: '김담당' }, status: 'in_progress' as const },
  { ...issues[0]!, key: 'T-3', summary: '분류 전 업무', assignee: null, status: 'todo' as const },
  { ...issues[0]!, key: 'T-4', summary: '[계정] 접근 확인', assignee: { id: 'person-a', displayName: '김담당' }, status: 'todo' as const },
]
test('팔로업 기본 담당자 분류는 ID로 구분하고 미지정과 동명이인을 별도 표시한다', () => {
  const original = JSON.stringify(groupedIssues)
  assert.equal(assistantRequestSchema.parse(followupRequest).groupBy, 'assignee')
  const result = createAssistantDraft(groupedIssues, followupRequest)
  assert.match(result.draft, /■ 담당자: 김담당 \(동명이인 1\) · 2건/)
  assert.match(result.draft, /■ 담당자: 김담당 \(동명이인 2\) · 1건/)
  assert.match(result.draft, /■ 담당자: 담당자 미지정 · 1건/)
  assert.doesNotMatch(result.draft, /person-a|person-b/)
  for (const issue of result.evidence) assert.equal(result.draft.split(issue.key + ' · ').length - 1, 1)
  assert.equal(JSON.stringify(groupedIssues), original)
})
test('카테고리는 제목 앞 태그를 재사용하며 태그 없음과 같은 태그를 안전하게 묶는다', () => {
  const result = createAssistantDraft(groupedIssues, { ...followupRequest, groupBy: 'category' })
  assert.match(result.draft, /■ 카테고리: \[결제\] · 2건/)
  assert.match(result.draft, /■ 카테고리: \[계정\] · 1건/)
  assert.match(result.draft, /■ 카테고리: 카테고리 없음 · 1건/)
  assert.deepEqual(result.evidence, groupedIssues)
  for (const issue of result.evidence) assert.equal(result.draft.split(issue.key + ' · ').length - 1, 1)
  assert.match(result.draft, /상태: 진행 중/)
  assert.equal(assistantRequestSchema.safeParse({ ...followupRequest, groupBy: 'invalid' }).success, false)
  const check = { ...followupRequest, template: 'check' } as const
  assert.equal(createAssistantDraft(groupedIssues, check).draft, createAssistantDraft(groupedIssues, { ...check, groupBy: 'category' }).draft)
})
test('팔로업 분류보다 기간·프로젝트·상태 필터가 먼저 적용되고 빈 결과를 유지한다', () => {
  const data: Issue[] = groupedIssues.map(issue => ({ ...issue, updatedAt: now.toISOString() }))
  data[1] = { ...data[1]!, updatedAt: '2000-01-01T00:00:00Z' }
  data[2] = { ...data[2]!, status: 'done' }
  for (const groupBy of ['assignee', 'category'] as const) {
    const request = { ...followupRequest, scope: 'weekly', groupBy, project: data[0]!.project.key } as const
    const result = createAssistantDraft(data, request, now)
    assert.deepEqual(result.evidence.map(issue => issue.key), ['T-1', 'T-4'])
    assert.doesNotMatch(result.draft, /T-2|T-3/)
    assert.deepEqual(createAssistantDraft(data, { ...request, project: 'ABSENT' }, now), { evidence: [], excludedIssues: [], draft: '' })
  }
})
test('기본 주간 범위는 한국 시간 전주 시작부터 금주 종료까지 수정일 기준이다', () => {
  const times = ['2026-12-13T14:59:59.999Z', '2026-12-13T15:00:00Z', '2026-12-27T14:59:59.999Z', '2026-12-27T15:00:00Z']
  const data = times.map((updatedAt, i) => ({ ...issues[0]!, key: `T-${i}`, summary: `경계${i}`, updatedAt, dueDate: '2000-01-01' }))
  assert.equal(assistantRequestSchema.parse(weeklyRequest).scope, 'weekly')
  const result = createAssistantDraft(data, weeklyRequest, now)
  assert.deepEqual(result.evidence.map(issue => issue.key), ['T-1', 'T-2'])
  assert.match(result.draft, /경계1/)
  assert.doesNotMatch(result.draft, /경계0|경계3/)
  assert.equal(createAssistantDraft(data, { ...weeklyRequest, scope: 'all' }, now).evidence.length, 4)
  assert.deepEqual(createAssistantDraft([data[0]!], weeklyRequest, now), { evidence: [], excludedIssues: [], draft: '' })
})
test('기간과 프로젝트·상태 조건을 함께 적용하고 잘못된 scope를 거부한다', () => {
  const data = issues.map(issue => ({ ...issue, updatedAt: now.toISOString() }))
  const request = { ...weeklyRequest, template: 'followup', project: 'HUB' } as const
  const result = createAssistantDraft(data, request, now)
  assert.ok(result.evidence.length > 0)
  assert.ok(result.evidence.every(issue => issue.project.key === 'HUB' && ['todo', 'in_progress'].includes(issue.status)))
  assert.equal(assistantRequestSchema.safeParse({ ...request, scope: 'invalid' }).success, false)
})
