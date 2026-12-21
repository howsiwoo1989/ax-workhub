const syntheticSettings = { site: 'https://synthetic-test.atlassian.net', projectKey: 'LOCAL' }
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { workspaceFromSnapshot } from '../shared/workspace-source'
import { normalizeIssues } from '../shared/issues'
import { mockIssues } from '../server/data/issues'
import { createAssistantDraft } from '../shared/assistant'
import { loadJira } from '../server/utils/private-jira-session'

const issue = { ...normalizeIssues(mockIssues).issues[0]!, key: 'LOCAL-1', project: { key: 'LOCAL', name: '합성 프로젝트' }, summary: '합성 검증 업무', discipline: null }
const snapshot = { issues: [issue], complete: true, dataAsOf: '2026-12-18T00:00:00.000Z', duplicateCount: 0 }
test('미조회·표본은 일반 화면에 제공하지 않고 전체 결과만 프로젝트와 함께 제공한다', () => {
  assert.equal(workspaceFromSnapshot(), null)
  assert.equal(workspaceFromSnapshot({ ...snapshot, complete: false }), null)
  const workspace = workspaceFromSnapshot(snapshot)!
  assert.deepEqual(workspace.projects, [issue.project])
  assert.deepEqual(workspace.issues, [issue])
  assert.deepEqual(workspaceFromSnapshot({ ...snapshot, issues: [] })?.issues, [])
  assert.deepEqual(workspaceFromSnapshot({ ...snapshot, issues: [] })?.projects, [])
  assert.throws(() => workspaceFromSnapshot({ ...snapshot, issues: [{ ...issue, status: 'closed' as never }] }))
})
test('어시스턴트는 실제 프로젝트 키를 조건으로 사용하며 없는 프로젝트는 빈 결과다', () => {
  const request = { template: 'summary', project: 'LOCAL', tone: 'channel', memo: '' } as const
  assert.match(createAssistantDraft([issue], request).draft, /LOCAL-1/)
  assert.deepEqual(createAssistantDraft([issue], { ...request, project: 'OTHER' }).evidence, [])
})
test('전체 재조회 실패는 이전 서버 스냅샷을 무효화한다', async () => {
  const session = { snapshot, client: { callTool: async () => { throw new Error('합성 장애') } }, tool: 'searchJiraIssuesUsingJql', closed: false } as unknown as Parameters<typeof loadJira>[0]
  await assert.rejects(loadJira(session, true, syntheticSettings))
  assert.equal(session.snapshot, undefined)
})
