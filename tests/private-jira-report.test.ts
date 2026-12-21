const syntheticSettings = { site: 'https://synthetic-test.atlassian.net', projectKey: 'LOCAL' }
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildFreshJiraReport } from '../server/utils/private-jira-report'

type Session = Parameters<typeof buildFreshJiraReport>[0]
const request = { previous: { startDate: '2026-12-14', endDate: '2026-12-18' }, current: { startDate: '2026-12-21', endDate: '2026-12-25' }, projectKeys: ['LOCAL'] }
function row(key: string, summary: string) {
  return { key, fields: { summary, project: { key: 'LOCAL', name: '합성 프로젝트' }, status: { name: '재오픈', statusCategory: { key: 'new' } }, assignee: null, updated: '2026-12-21T00:00:00Z', labels: [], duedate: '2026-12-21' } }
}
function sessionWith(callTool: (...args: unknown[]) => Promise<unknown>) {
  return { client: { callTool }, tool: 'searchJiraIssuesUsingJql', closed: false, busy: false, snapshot: { issues: [], complete: true, dataAsOf: '2000-01-01T00:00:00Z', duplicateCount: 0 } } as unknown as Session
}
test('보고서 생성은 기존 스냅샷 대신 전체 페이지를 새로 조회한 결과와 시각을 사용한다', async () => {
  const calls: unknown[] = []
  const session = sessionWith(async input => {
    calls.push(input)
    assert.equal(session.busy, true)
    if (calls.length === 1) return { structuredContent: { issues: [row('LOCAL-1', '최신 첫 페이지')], isLast: false, nextPageToken: 'synthetic-page-2' } }
    assert.equal((input as { arguments: { nextPageToken: string } }).arguments.nextPageToken, 'synthetic-page-2')
    return { structuredContent: { issues: [row('LOCAL-2', '최신 둘째 페이지')], isLast: true } }
  })
  const report = await buildFreshJiraReport(session, request, syntheticSettings)
  assert.equal(calls.length, 2)
  assert.equal((calls[0] as { arguments: { maxResults: number } }).arguments.maxResults, 100)
  assert.deepEqual(report.sourceIssueKeys.current, ['LOCAL-1', 'LOCAL-2'])
  assert.match(report.markdown, /최신 첫 페이지/)
  assert.match(report.markdown, /최신 둘째 페이지/)
  assert.equal(report.dataAsOf, session.snapshot?.dataAsOf)
  assert.equal(report.completionReview.state, 'unavailable')
  assert.notEqual(report.dataAsOf, '2000-01-01T00:00:00Z')
  assert.equal(session.busy, false)
})
test('재조회 중 오류는 부분·이전 스냅샷으로 보고서를 만들지 않고 재시도를 허용한다', async () => {
  let calls = 0
  const session = sessionWith(async () => {
    if (++calls === 1) return { structuredContent: { issues: [row('LOCAL-1', '부분 결과')], isLast: false, nextPageToken: 'synthetic-next' } }
    throw Error('합성 장애')
  })
  await assert.rejects(buildFreshJiraReport(session, request, syntheticSettings), /합성 장애/)
  assert.equal(session.snapshot, undefined)
  assert.equal(session.busy, false)
  session.client = { callTool: async () => ({ structuredContent: { issues: [], isLast: true } }) } as unknown as Session['client']
  const report = await buildFreshJiraReport(session, request, syntheticSettings)
  assert.deepEqual(report.sourceIssueKeys, { previous: [], current: [] })
  assert.equal(report.diagnostics.selectedIssueCount, 0)
})
test('동시 생성은 409로 거부하고 진행 중 해제된 응답은 보고서로 확정하지 않는다', async () => {
  let finish!: (value: unknown) => void
  const session = sessionWith(() => new Promise(resolve => { finish = resolve }))
  const running = buildFreshJiraReport(session, request, syntheticSettings)
  await assert.rejects(buildFreshJiraReport(session, request, syntheticSettings), (error: unknown) => (error as { statusCode: number }).statusCode === 409)
  session.closed = true
  finish({ structuredContent: { issues: [row('LOCAL-1', '늦은 응답')], isLast: true } })
  await assert.rejects(running, /SESSION_REQUIRED/)
  assert.equal(session.snapshot, undefined)
  assert.equal(session.busy, false)
})
test('50페이지 상한에 도달하면 전체 조회 성공으로 간주하지 않는다', async () => {
  let calls = 0
  const session = sessionWith(async () => ({ structuredContent: { issues: [], isLast: false, nextPageToken: `synthetic-${++calls}` } }))
  await assert.rejects(buildFreshJiraReport(session, request, syntheticSettings), /JIRA_INCOMPLETE/)
  assert.equal(calls, 50)
  assert.equal(session.snapshot, undefined)
})
