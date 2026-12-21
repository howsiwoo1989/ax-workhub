import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarizeResources } from '../shared/resource'
import { normalizeIssues, type Issue } from '../shared/issues'
import { mockIssues } from '../server/data/issues'
import { navigation } from '../shared/navigation'

const base = normalizeIssues(mockIssues).issues[0]!
const issue = (n: number, changes: Partial<Issue> = {}): Issue => ({ ...base, key: `HUB-${n}`, status: 'todo', assignee: { id: 'a', displayName: '가상 담당자' }, discipline: 'FE', ...changes })
test('리소스 집계는 최신 중복 제거 후 상태·미지정·직무 합계를 일치시킨다', () => {
  const original = JSON.stringify(mockIssues)
  const result = summarizeResources(mockIssues)
  assert.equal(result.counts.total, 22)
  assert.equal(result.duplicateCount, 1)
  assert.equal(result.activeCount, 11)
  assert.equal(result.unassignedCount, 3)
  for (const key of ['total', 'todo', 'in_progress', 'done', 'unknown'] as const) {
    assert.equal(result.assignees.reduce((sum, group) => sum + group.counts[key], 0), result.counts[key])
    assert.equal(result.disciplines.reduce((sum, group) => sum + group.counts[key], 0), result.counts[key])
  }
  assert.deepEqual(result, summarizeResources([...mockIssues].reverse()))
  assert.equal(JSON.stringify(mockIssues), original)
})
test('집중 기준은 활성 3건이며 완료·미분류·미지정은 집중 담당자로 세지 않는다', () => {
  const rows = [issue(1), issue(2, { status: 'in_progress' }), issue(3, { status: 'done' }), issue(4, { status: 'unknown' })]
  assert.equal(summarizeResources(rows).concentratedCount, 0)
  rows.push(issue(5))
  assert.equal(summarizeResources(rows).concentratedCount, 1)
  const unassigned = rows.map(row => ({ ...row, assignee: null }))
  const result = summarizeResources(unassigned)
  assert.equal(result.concentratedCount, 0)
  assert.equal(result.unassignedActiveCount, 3)
  assert.equal(result.unassignedCount, 5)
})
test('담당자 ID로 동명이인을 구분하고 미지정·직무 복합·기획·미분류를 보존한다', () => {
  const result = summarizeResources([issue(1, { discipline: 'FE_BE' }), issue(2, { assignee: { id: 'b', displayName: '가상 담당자' }, discipline: 'PLAN' }), issue(3, { assignee: null, discipline: null })])
  assert.deepEqual(result.assignees.map(group => group.label), ['가상 담당자 (동명이인 1)', '가상 담당자 (동명이인 2)', '담당자 미지정'])
  assert.deepEqual(result.disciplines.map(group => group.counts.total), [0, 0, 1, 1, 1])
  assert.equal(result.assignees.find(group => group.id === 'b')?.issues[0]?.key, 'HUB-2')
})
test('프로젝트 조건은 근거와 집계 모두에 적용하며 빈 결과는 0건이다', () => {
  const rows = [issue(1), issue(2, { project: { key: 'LOCAL', name: '합성 로컬 프로젝트' } })]
  const result = summarizeResources(rows, 'LOCAL')
  assert.equal(result.counts.total, 1)
  assert.ok(result.assignees.flatMap(group => group.issues).every(row => row.project.key === 'LOCAL'))
  assert.equal(summarizeResources(rows, 'WEB').counts.total, 0)
  assert.equal(summarizeResources([]).assignees.length, 0)
  assert.throws(() => summarizeResources([{ ...rows[0], status: 'invalid' }]))
})
test('리소스·설정 메뉴는 구현 완료로 안내한다', () => {
  for (const path of ['/resource', '/settings']) assert.equal(navigation.find(item => item.path === path)?.phase, '구현 완료')
})
