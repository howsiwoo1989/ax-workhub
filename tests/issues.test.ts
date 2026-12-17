import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeIssues, countIssues, filterIssues, projectQuerySchema } from '../shared/issues'
import { mockIssues } from '../server/data/issues'

test('정규화와 최신 중복 제거는 입력 순서에 영향받지 않는다', () => {
  const result = normalizeIssues(mockIssues)
  assert.equal(result.duplicateCount, 1)
  assert.equal(result.issues.length, 6)
  assert.equal(result.issues.find(i => i.key === 'HUB-1')?.status, 'done')
  assert.deepEqual(result, normalizeIssues([...mockIssues].reverse()))
})
test('같은 시각의 상충 스냅샷과 잘못된 데이터는 거부한다', () => {
  const issue = mockIssues[1]!
  assert.throws(() => normalizeIssues([issue, { ...issue, summary: '다른 내용' }]))
  for (const change of [{ updatedAt: '2026-12-16T10:00:00' }, { updatedAt: '2026-02-30T10:00:00Z' }, { key: ' ' }, { status: 'closed' }, { summary: '' }]) assert.throws(() => normalizeIssues([{ ...issue, ...change }]))
})
test('같은 순간의 서로 다른 시간대 표현은 같은 스냅샷이다', () => {
  const issue = mockIssues[1]!
  assert.equal(normalizeIssues([issue, { ...issue, updatedAt: '2026-12-13T15:00:00Z' }]).duplicateCount, 1)
})
test('미지정과 미분류를 보존하고 필터·집계가 일치한다', () => {
  assert.deepEqual(normalizeIssues([]), { issues: [], duplicateCount: 0 })
  const { issues } = normalizeIssues(mockIssues)
  assert.deepEqual(countIssues(issues), { total: 6, todo: 1, in_progress: 2, done: 2, unknown: 1 })
  const web = filterIssues(issues, 'WEB')
  assert.equal(countIssues(web).total, web.length)
  assert.equal(web.find(i => i.key === 'WEB-2')?.status, 'unknown')
  assert.equal(web.find(i => i.key === 'WEB-2')?.assignee, null)
  assert.equal(web.find(i => i.key === 'WEB-2')?.discipline, null)
  assert.deepEqual(countIssues(filterIssues(issues, 'LAB')), { total: 0, todo: 0, in_progress: 0, done: 0, unknown: 0 })
})
test('프로젝트 입력은 배열·빈 문자열·임의 조건을 거부한다', () => {
  for (const query of [{ projectKey: ['HUB', 'WEB'] }, { projectKey: '' }, { extra: 'x' }]) assert.equal(projectQuerySchema.safeParse(query).success, false)
  assert.deepEqual(projectQuerySchema.parse({ projectKey: ' web ' }), { projectKey: 'WEB' })
})
