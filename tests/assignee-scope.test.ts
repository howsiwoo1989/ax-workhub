import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assigneeOptions, excludedAssigneeIdsSchema, partitionAssignees } from '../shared/assignee-scope'
import { normalizeIssues, type Issue } from '../shared/issues'
import { mockIssues, dataAsOf } from '../server/data/issues'
import { mockCompletionHistory } from '../server/data/completion-history'
import { buildWeeklyReport, weeklyRequestSchema } from '../shared/reports'
import { createAssistantDraft, assistantRequestSchema } from '../shared/assistant'
import { preferencesSchema, defaultPreferences } from '../shared/preferences'

const issues = normalizeIssues(mockIssues).issues
const periods = { previous: { startDate: '2026-12-14', endDate: '2026-12-20' }, current: { startDate: '2026-12-21', endDate: '2026-12-27' } }
test('제외 ID는 중복·순서를 정규화하고 빈 ID·과도한 입력은 거부한다', () => {
  assert.deepEqual(excludedAssigneeIdsSchema.parse(['b', 'a', 'a']), ['a', 'b'])
  for (const ids of [[''], [1], Array(501).fill('a')]) assert.equal(excludedAssigneeIdsSchema.safeParse(ids).success, false)
  assert.equal(weeklyRequestSchema.safeParse({ ...periods, excludedAssigneeIds: [''] }).success, false)
  assert.equal(assistantRequestSchema.safeParse({ template: 'summary', project: '', tone: 'channel', memo: '', excludedAssigneeIds: [''] }).success, false)
  assert.equal(preferencesSchema.safeParse({ ...defaultPreferences(), excludedAssigneeIds: ['a'] }).success, false)
})
test('동명이인은 ID로 구분하고 미지정·알 수 없는 ID·원본을 보존한다', () => {
  const base = issues[0]!
  const data: Issue[] = [{ ...base, key: 'T-1', assignee: { id: 'a', displayName: '동일 이름' }, status: 'todo' }, { ...base, key: 'T-2', assignee: { id: 'b', displayName: '동일 이름' }, status: 'done' }, { ...base, key: 'T-3', assignee: null, status: 'unknown' }]
  const original = JSON.stringify(data)
  assert.deepEqual(assigneeOptions(data).map(owner => owner.label), ['동일 이름 (동명이인 1)', '동일 이름 (동명이인 2)'])
  const result = partitionAssignees(data, ['a', 'unknown'])
  assert.deepEqual(result.includedIssues.map(issue => issue.key), ['T-2', 'T-3'])
  assert.deepEqual(result.handoffIssues.map(issue => issue.key), ['T-1'])
  assert.equal(partitionAssignees(data, ['b']).handoffIssues.length, 0)
  assert.equal(partitionAssignees(data, []).includedIssues.length, 3)
  assert.equal(JSON.stringify(data), original)
})
test('보고서 본문·근거·기한 진단·완료 후보에서 동일 담당자를 제외하고 사유 합계를 맞춘다', () => {
  const owner = issues.find(issue => issue.assignee)!.assignee!
  const data = mockIssues.map(issue => issue.key === 'WEB-1' ? { ...issue, assignee: owner } : issue)
  const ids = [owner.id]
  const request = { ...periods, projectKeys: ['WEB'], excludedAssigneeIds: ids }
  const history = mockCompletionHistory(normalizeIssues(data).issues, dataAsOf)
  const report = buildWeeklyReport(data, request, { dataAsOf, generatedAt: dataAsOf, completionHistory: history })
  assert.ok(report.assigneeExcludedIssues.some(issue => issue.key === 'WEB-1'))
  assert.ok([...report.sourceIssues.previous, ...report.sourceIssues.current, ...report.undatedIssues, ...report.periodExcludedIssues].every(issue => !issue.assignee || !ids.includes(issue.assignee.id)))
  assert.ok([...report.completionReview.candidates.previous, ...report.completionReview.candidates.current].every(candidate => !candidate.issue.assignee || !ids.includes(candidate.issue.assignee.id)))
  assert.equal(report.excludedCount, report.projectExcludedCount + report.assigneeExcludedIssues.length + report.undatedIssues.length + report.periodExcludedCount)
  assert.ok(report.assigneeExcludedIssues.every(issue => issue.project.key === 'WEB'))
  const restored = buildWeeklyReport(data, { ...request, excludedAssigneeIds: [] }, { dataAsOf, generatedAt: dataAsOf, completionHistory: history })
  assert.ok(restored.completionReview.candidates.previous.some(candidate => candidate.issue.key === 'WEB-1'))
})
test('어시스턴트의 모든 템플릿은 기간·프로젝트 뒤 담당자를 제외하며 미지정은 유지한다', () => {
  const now = new Date('2026-12-21T00:00:00Z')
  const owner = issues.find(issue => issue.assignee)!.assignee!
  const data = issues.map(issue => ({ ...issue, updatedAt: now.toISOString() }))
  for (const template of ['check', 'summary', 'followup'] as const) {
    const result = createAssistantDraft(data, { template, scope: 'weekly', project: '', tone: 'channel', memo: '', excludedAssigneeIds: [owner.id] }, now)
    assert.ok(result.evidence.every(issue => issue.assignee?.id !== owner.id))
    assert.ok(result.excludedIssues.length > 0)
    assert.ok(result.excludedIssues.every(issue => issue.assignee?.id === owner.id))
  }
  const ids = assigneeOptions(data).map(owner => owner.id)
  const result = createAssistantDraft(data, { template: 'summary', project: '', tone: 'channel', memo: '', excludedAssigneeIds: ids }, now)
  assert.ok(result.evidence.length > 0 && result.evidence.every(issue => issue.assignee === null))
  assert.equal(createAssistantDraft(data, { template: 'summary', project: 'ABSENT', tone: 'channel', memo: '', excludedAssigneeIds: ids }, now).excludedIssues.length, 0)
})
