import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeIssues, countIssues, filterIssues, projectQuerySchema } from '../shared/issues'
import { mockIssues, dataAsOf } from '../server/data/issues'

test('합성 협업 데이터의 규모와 역할·예외 구성을 유지한다', () => {
  const { issues } = normalizeIssues(mockIssues)
  assert.equal(mockIssues.length, 23)
  assert.equal(issues.filter(i => i.project.key === 'LAB').length, 6)
  assert.equal(issues.filter(i => i.assignee === null).length, 3)
  const people = new Map(issues.flatMap(i => i.assignee ? [[i.assignee.id, i.assignee.displayName] as const] : []))
  assert.equal(people.size, 7)
  for (const role of ['FE', 'BE', 'PUB', 'PM', 'QA']) assert.ok([...people.values()].some(name => name.endsWith(`(${role})`)))
  assert.deepEqual(new Set(issues.map(i => i.discipline)), new Set(['FE', 'BE', 'FE_BE', null]))
  assert.ok(issues.every(i => Date.parse(i.updatedAt) <= Date.parse(dataAsOf)))
})

test('정규화와 최신 중복 제거는 입력 순서에 영향받지 않는다', () => {
  const result = normalizeIssues(mockIssues)
  assert.equal(result.duplicateCount, 1)
  assert.equal(result.issues.length, 22)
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
  assert.deepEqual(countIssues(issues), { total: 22, todo: 5, in_progress: 6, done: 7, unknown: 4 })
  const web = filterIssues(issues, 'WEB')
  assert.equal(countIssues(web).total, web.length)
  assert.equal(web.find(i => i.key === 'WEB-2')?.status, 'unknown')
  assert.equal(web.find(i => i.key === 'WEB-2')?.assignee, null)
  assert.equal(web.find(i => i.key === 'WEB-2')?.discipline, null)
  assert.deepEqual(countIssues(filterIssues([], 'LAB')), { total: 0, todo: 0, in_progress: 0, done: 0, unknown: 0 })
})
test('프로젝트 입력은 배열·빈 문자열·임의 조건을 거부한다', () => {
  for (const query of [{ projectKey: ['HUB', 'WEB'] }, { projectKey: '' }, { extra: 'x' }]) assert.equal(projectQuerySchema.safeParse(query).success, false)
  assert.deepEqual(projectQuerySchema.parse({ projectKey: ' web ' }), { projectKey: 'WEB' })
})
