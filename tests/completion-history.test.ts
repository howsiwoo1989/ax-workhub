import test from 'node:test'
import assert from 'node:assert/strict'
import { buildWeeklyReport } from '../shared/reports'
import { completionHistorySchema, completionReviewSchema, type CompletionHistory } from '../shared/completion-history'
import { appendCompletionCandidates } from '../shared/completion-additions'
import { renderReportMarkdown } from '../shared/markdown'
import { readWorkspace } from '../server/repositories/issues'
import { mockCompletionHistory } from '../server/data/completion-history'

const request = { previous: { startDate: '2026-12-14', endDate: '2026-12-18' }, current: { startDate: '2026-12-21', endDate: '2026-12-25' }, projectKeys: ['T'] }
const metadata = { dataAsOf: '2026-12-28T00:00:00.000Z', generatedAt: '2026-12-28T01:00:00.000Z' }
const issue = { key: 'T-1', project: { key: 'T', name: '합성 프로젝트' }, summary: '[합성] 완료 근거 확인', status: 'done', sourceStatus: '완료', assignee: null, discipline: null, updatedAt: metadata.dataAsOf }
const event = (id: string, occurredAt: string, fromStatus: 'todo' | 'done' = 'todo', toStatus: 'todo' | 'done' = 'done') => ({ id, occurredAt, fromStatus, toStatus })
const history = (histories: CompletionHistory['histories']): CompletionHistory => ({ dataAsOf: metadata.dataAsOf, histories })
const completed = (key = 'T-1', occurredAt = '2026-12-15T00:00:00.000Z') => ({ issueKey: key, complete: true, events: [event('synthetic-1', occurredAt)] })
const build = (issues: unknown, input?: unknown) => buildWeeklyReport(issues, request, { ...metadata, completionHistory: input })

test('완료 이력 미조회와 조회 실패를 0건으로 확정하지 않으며 기한 보고서는 생성한다', () => {
  const unavailable = build([issue])
  assert.equal(unavailable.completionReview.state, 'unavailable')
  assert.equal(unavailable.completionReview.dataAsOf, null)
  const failed = build([issue], { invalid: true })
  assert.equal(failed.completionReview.state, 'failed')
  assert.ok(failed.markdown.includes('집계 기준: Jira 기한'))
  assert.equal(build([issue], history([{ issueKey: 'T-1', complete: true, events: [] }])).completionReview.candidates.previous.length, 0)
  assert.equal(build([issue], history([])).completionReview.state, 'partial')
})

test('기한 없음·기간 밖 완료만 후보에 넣고 양쪽 본문 포함 이슈·타 프로젝트·현재 재오픈을 제외한다', () => {
  const data = [issue, { ...issue, key: 'T-2', dueDate: '2027-01-01' }, { ...issue, key: 'T-3', dueDate: '2026-12-21' }, { ...issue, key: 'T-4', status: 'todo', sourceStatus: '재오픈' }, { ...issue, key: 'X-1', project: { key: 'X', name: '다른 합성 프로젝트' } }]
  const before = JSON.stringify(data)
  const report = build(data, history(['T-1', 'T-2', 'T-3', 'T-4', 'X-1'].map(key => completed(key))))
  assert.deepEqual(report.completionReview.candidates.previous.map(candidate => candidate.issue.key), ['T-1', 'T-2'])
  assert.deepEqual(report.completionReview.candidates.current, [])
  assert.deepEqual(report.sourceIssueKeys.current, ['T-3'])
  assert.equal(report.completionReview.state, 'ready')
  assert.doesNotMatch(report.markdown, /사용자 확인 완료 업무|T-1/)
  assert.equal(JSON.stringify(data), before)
})

test('완료 시각은 한국 시간 양 끝 포함이며 공백·범위 밖 날짜를 제외한다', () => {
  const times = ['2026-12-13T14:59:59.999Z', '2026-12-13T15:00:00.000Z', '2026-12-18T14:59:59.999Z', '2026-12-18T15:00:00.000Z', '2026-12-20T15:00:00.000Z', '2026-12-25T14:59:59.999Z', '2026-12-25T15:00:00.000Z']
  const data = times.map((_, index) => ({ ...issue, key: `T-${index}` }))
  const report = build(data, history(times.map((time, index) => completed(`T-${index}`, time))))
  assert.deepEqual(report.completionReview.candidates.previous.map(candidate => candidate.issue.key), ['T-1', 'T-2'])
  assert.deepEqual(report.completionReview.candidates.current.map(candidate => candidate.issue.key), ['T-4', 'T-5'])
})

test('반복 완료·중복 이력은 최종 완료 전환 하나만 사용하며 입력 순서에 영향받지 않는다', () => {
  const events = [event('first', '2026-12-15T00:00:00.000Z'), event('reopen', '2026-12-16T00:00:00.000Z', 'done', 'todo'), event('last', '2026-12-22T00:00:00.000Z')]
  const report = build([issue], history([{ issueKey: 'T-1', complete: true, events: [...events, events[2]!] }]))
  assert.equal(report.completionReview.candidates.previous.length, 0)
  assert.equal(report.completionReview.candidates.current.length, 1)
  assert.equal(report.completionReview.candidates.current[0]!.transitionId, 'last')
  assert.deepEqual(report, build([issue], history([{ issueKey: 'T-1', complete: true, events: [...events].reverse() }])))
})

test('불완전·충돌·스냅샷 불일치 이력은 부분 조회로 남기고 정상 후보만 유지한다', () => {
  const data = Array.from({ length: 7 }, (_, index) => ({ ...issue, key: `T-${index + 1}` }))
  const histories: CompletionHistory['histories'] = [
    completed('T-1'),
    { ...completed('T-2'), complete: false },
    { issueKey: 'T-3', complete: true, events: [event('conflict', '2026-12-15T00:00:00.000Z'), event('conflict', '2026-12-16T00:00:00.000Z')] },
    { issueKey: 'T-4', complete: true, events: [event('a', '2026-12-15T00:00:00.000Z'), event('b', '2026-12-15T00:00:00.000Z', 'done', 'todo')] },
    { issueKey: 'T-5', complete: true, events: [event('reopened', '2026-12-15T00:00:00.000Z', 'done', 'todo')] },
    completed('T-6', '2027-01-01T00:00:00.000Z'),
  ]
  const review = build(data, history(histories)).completionReview
  assert.equal(review.state, 'partial')
  assert.deepEqual(review.candidates.previous.map(candidate => candidate.issue.key), ['T-1'])
  assert.deepEqual(review.uncheckedIssueKeys, ['T-2', 'T-3', 'T-4', 'T-5', 'T-6', 'T-7'])
  assert.equal(build([issue], { ...history([completed()]), dataAsOf: '2000-01-01T00:00:00.000Z' }).completionReview.state, 'failed')
  assert.equal(build([issue], history([completed(), completed()])).completionReview.state, 'failed')
  assert.equal(completionHistorySchema.safeParse({ dataAsOf: metadata.dataAsOf, histories: [{ ...completed(), events: [event('bad', 'invalid')] }] }).success, false)
})

test('같은 완료 전환이 서로 다른 ID로 중복돼도 결과와 근거 ID가 결정적이다', () => {
  const events = [event('b', '2026-12-15T00:00:00.000Z'), event('a', '2026-12-15T00:00:00.000Z')]
  const first = build([issue], history([{ issueKey: 'T-1', complete: true, events }]))
  const reverse = build([issue], history([{ issueKey: 'T-1', complete: true, events: [...events].reverse() }]))
  assert.deepEqual(first, reverse)
  assert.equal(first.completionReview.candidates.previous[0]!.transitionId, 'a')
})

test('최신 이슈 스냅샷으로 본문 중복과 완료 시각의 불일치를 확인한다', () => {
  const report = build([
    { ...issue, updatedAt: '2026-12-15T00:00:00.000Z' },
    { ...issue, dueDate: '2026-12-21' },
    { ...issue, key: 'T-2', updatedAt: '2026-12-14T00:00:00.000Z' },
  ], history([completed(), completed('T-2')]))
  assert.deepEqual(report.sourceIssueKeys.current, ['T-1'])
  assert.equal(report.completionReview.candidates.previous.length, 0)
  assert.deepEqual(report.completionReview.uncheckedIssueKeys, ['T-2'])
  assert.equal(report.completionReview.state, 'partial')
})

test('이전 상태가 미분류인 전환을 새로운 완료라고 추측하지 않는다', () => {
  const report = build([issue], history([{ issueKey: 'T-1', complete: true, events: [{ id: 'unknown-origin', occurredAt: '2026-12-15T00:00:00.000Z', fromStatus: 'unknown', toStatus: 'done' }] }]))
  assert.equal(report.completionReview.state, 'partial')
  assert.deepEqual(report.completionReview.uncheckedIssueKeys, ['T-1'])
  assert.deepEqual(report.completionReview.candidates, { previous: [], current: [] })
})

test('명시적으로 선택한 완료 업무만 기존 편집 끝에 추가하고 재선택·중복 클릭으로 중복 반영하지 않는다', () => {
  const report = build([issue, { ...issue, key: 'T-2' }], history([completed(), completed('T-2')]))
  const original = JSON.stringify(report)
  const edited = report.markdown + '\n\n## 사용자가 작성한 메모\n유지할 내용'
  const result = appendCompletionCandidates(edited, report, ['T-1', 'T-1'], [])
  assert.ok(result.markdown.startsWith(edited))
  assert.equal(result.markdown.split('T\\-1').length - 1, 1)
  assert.deepEqual(result.appliedKeys, ['T-1'])
  assert.doesNotMatch(result.markdown, /T\\-2/)
  assert.match(result.markdown, /사용자 확인 완료 업무/)
  assert.match(renderReportMarkdown(result.markdown), /현재 담당: 미지정/)
  assert.deepEqual(appendCompletionCandidates(result.markdown, report, ['T-1'], result.appliedKeys), result)
  assert.throws(() => appendCompletionCandidates(edited, report, ['UNKNOWN'], []))
  assert.throws(() => appendCompletionCandidates(edited, build([issue]), ['T-1'], []))
  assert.equal(JSON.stringify(report), original)
})

test('추가 완료 업무의 외부 문자열을 이스케이프하고 완료 행위자를 추측하지 않는다', () => {
  const dangerous = { ...issue, summary: '[합성] **제목**\n## 삽입 <img src=x>', assignee: { id: 'synthetic-owner', displayName: '[현재 담당](javascript:alert(1))' } }
  const report = build([dangerous], history([completed()]))
  const result = appendCompletionCandidates(report.markdown, report, ['T-1'], [])
  const html = renderReportMarkdown(result.markdown)
  assert.doesNotMatch(html, /<img|href=|완료담당:/)
  assert.match(html, /현재 담당자는 완료 행위자를 뜻하지 않습니다|담당자는 현재 담당자이며 실제 완료 행위자를 뜻하지 않습니다/)
})

test('Mock 기본 주간 범위에서 기한 밖 완료 후보를 제공하고 기존 업무 건수·기한 집계는 유지한다', () => {
  const workspace = readWorkspace()
  const periods = { previous: { startDate: '2026-12-14', endDate: '2026-12-20' }, current: { startDate: '2026-12-21', endDate: '2026-12-27' } }
  const report = buildWeeklyReport(workspace.issues, periods, { ...workspace, generatedAt: workspace.dataAsOf, completionHistory: mockCompletionHistory(workspace.issues, workspace.dataAsOf) })
  assert.equal(workspace.issues.length, 22)
  assert.equal(report.completionReview.state, 'ready')
  assert.deepEqual(report.completionReview.candidates.previous.map(candidate => candidate.issue.key), ['WEB-1'])
  const withoutHistory = buildWeeklyReport(workspace.issues, periods, { ...workspace, generatedAt: workspace.dataAsOf })
  assert.equal(report.markdown, withoutHistory.markdown)
  assert.deepEqual(report.sourceIssueKeys, withoutHistory.sourceIssueKeys)
  const invalid = { ...report.completionReview, state: 'unavailable' }
  assert.equal(completionReviewSchema.safeParse(invalid).success, false)
})
