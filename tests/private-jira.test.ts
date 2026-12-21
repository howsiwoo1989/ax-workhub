const syntheticSettings = { site: 'https://synthetic-test.atlassian.net', projectKey: 'LOCAL' }
import test from 'node:test'
import assert from 'node:assert/strict'
import { mapDisciplineLabels, mapJiraIssues, jiraFields, jiraUpdatedSchema, jiraPageSchema, unwrapMcpResult, safeJiraShape, safeJiraValidation } from '../shared/private-jira'
import { formatDiscipline } from '../shared/issues'
import { privateJiraEnabled, validLocalRequest } from '../server/utils/private-jira-guard'
import { MemoryOAuthProvider, checkOAuthState, loadJira } from '../server/utils/private-jira-session'
import { privateJiraErrorMessage } from '../shared/private-jira-errors'

const issue = (key = 'LOCAL-1') => ({ key, fields: { summary: '합성 업무', project: { key: 'LOCAL', name: '합성 프로젝트' }, status: { name: '완료', statusCategory: { key: 'done' } }, assignee: { accountId: 'test', displayName: '  ' }, updated: '2026-12-17T00:00:00.000Z' } })
test('공개·CI·운영 모드에서 실제 연결은 차단한다', () => {
  assert.equal(privateJiraEnabled(false, { AX_PRIVATE_JIRA: '1' }), false)
  assert.equal(privateJiraEnabled(true, {}), false)
  assert.equal(privateJiraEnabled(true, { AX_PRIVATE_JIRA: '1', VERCEL: '1' }), false)
  assert.equal(privateJiraEnabled(true, { AX_PRIVATE_JIRA: '1', CI: 'true' }), false)
  assert.equal(privateJiraEnabled(true, { AX_PRIVATE_JIRA: '1' }), true)
})
test('Host·Origin·원격 주소를 검증한다', () => {
  assert.equal(validLocalRequest('127.0.0.1:3100', '127.0.0.1', 'http://127.0.0.1:3100'), true)
  assert.equal(validLocalRequest('attacker.test:3100', '127.0.0.1'), false)
  assert.equal(validLocalRequest('127.0.0.1:3100', '10.0.0.1'), false)
  assert.equal(validLocalRequest('127.0.0.1:3100', '', 'https://evil.test'), false)
})
test('LOCAL 최소 필드만 정규화하고 직무를 추측하지 않는다', () => {
  const result = mapJiraIssues([issue(), issue()])
  assert.equal(result.duplicateCount, 1)
  assert.equal(result.issues[0]?.status, 'done')
  assert.equal(result.issues[0]?.assignee?.displayName, '알 수 없음')
  assert.equal(result.issues[0]?.discipline, null)
  assert.throws(() => mapJiraIssues([issue('OTHER-1')]))
  const unknown = { ...issue(), fields: { ...issue().fields, status: null, assignee: null } }
  assert.equal(mapJiraIssues([unknown]).issues[0]?.status, 'unknown')
  assert.equal(mapJiraIssues([unknown]).issues[0]?.assignee, null)
})
test('부분 페이지 토큰 누락·MCP 오류를 거부한다', () => {
  assert.throws(() => jiraPageSchema.parse({ issues: [], isLast: false }))
  assert.throws(() => unwrapMcpResult({ isError: true, content: [{ type: 'text', text: '실제 내용' }] }), /^Error: MCP 조회 실패$/)
  assert.deepEqual(unwrapMcpResult({ content: [{ type: 'text', text: '{"data":{"issues":[]}}' }] }), { issues: [] })
})

test('사용자가 지정한 한국어 직무 레이블만 정확히 매핑한다', () => {
  for (const [labels, discipline] of [
    [['기획'], 'PLAN'], [['프론트엔드'], 'FE'], [['백엔드'], 'BE'],
    [['프론트엔드', '백엔드'], 'FE_BE'], [[' 백엔드 ', '백엔드', '가상 일반 레이블'], 'BE'],
  ] as const) {
    assert.deepEqual(mapDisciplineLabels([...labels]), { discipline, disciplineMapping: 'mapped' })
  }
  assert.equal(formatDiscipline('PLAN'), '기획')
  assert.equal(formatDiscipline('FE_BE'), 'FE/BE')
  assert.equal(formatDiscipline(null), '직무 미분류')
  assert.ok(jiraFields.includes('labels'))
  assert.deepEqual(mapDisciplineLabels(['frontend', 'FE', '프론트엔드개선']), { discipline: null, disciplineMapping: 'unmapped' })
})

test('Jira 기한은 달력 날짜로 검증하고 미수신·null은 추정 없이 미지정으로 둔다', () => {
  assert.ok(jiraFields.includes('duedate'))
  assert.equal(mapJiraIssues([{ ...issue(), fields: { ...issue().fields, duedate: '2027-01-31' } }]).issues[0]?.dueDate, '2027-01-31')
  for (const duedate of [undefined, null]) assert.equal(mapJiraIssues([{ ...issue(), fields: { ...issue().fields, duedate } }]).issues[0]?.dueDate, undefined)
  for (const duedate of ['2026-02-30', '2026-12-21T00:00:00Z', '']) assert.throws(() => mapJiraIssues([{ ...issue(), fields: { ...issue().fields, duedate } }]))
})

test('레이블 없음·미등록·기획/개발 충돌은 추측 없이 구분한다', () => {
  for (const labels of [undefined, null, [], [' ', '']]) assert.deepEqual(mapDisciplineLabels(labels), { discipline: null, disciplineMapping: 'missing' })
  for (const labels of [['기획', '프론트엔드'], ['기획', '백엔드'], ['기획', '프론트엔드', '백엔드']]) {
    assert.deepEqual(mapDisciplineLabels(labels), { discipline: null, disciplineMapping: 'conflict' })
  }
  const withLabels = { ...issue(), fields: { ...issue().fields, labels: ['기획', 'private-unrelated-label'] } }
  const result = mapJiraIssues([withLabels])
  assert.equal(result.issues[0]?.discipline, 'PLAN')
  assert.equal(result.issues[0]?.disciplineMapping, 'mapped')
  assert.doesNotMatch(JSON.stringify(result), /private-unrelated-label|labels/)
  assert.equal(mapJiraIssues([{ ...issue(), fields: { ...issue().fields, labels: null } }]).issues[0]?.disciplineMapping, 'missing')
  assert.throws(() => mapJiraIssues([{ ...issue(), fields: { ...issue().fields, labels: '기획' } }]))
  assert.throws(() => mapJiraIssues([{ ...issue(), fields: { ...issue().fields, labels: [123] } }]))
})
test('Jira의 +0900 시간대를 ISO로 정규화하고 시간대 없는 날짜는 거부한다', () => {
  const compact = { ...issue(), fields: { ...issue().fields, updated: '2026-12-17T09:00:00.000+0900' } }
  assert.equal(mapJiraIssues([compact]).issues[0]?.updatedAt, '2026-12-17T00:00:00.000Z')
  const negative = { ...issue(), fields: { ...issue().fields, updated: '2026-12-16T19:00:00.000-0500' } }
  assert.equal(mapJiraIssues([negative]).issues[0]?.updatedAt, '2026-12-17T00:00:00.000Z')
  const noZone = { ...issue(), fields: { ...issue().fields, updated: '2026-12-17T09:00:00' } }
  assert.throws(() => mapJiraIssues([noZone]))
})
test('MCP 분 단위 updated의 시간대를 보존하며 잘못된 날짜와 시간대 누락은 거부한다', () => {
  for (const value of ['2026-12-17T09:00+0900', '2026-12-17T09:00+09:00', '2026-12-16T19:00-0500', '2026-12-17T00:00Z']) {
    assert.equal(jiraUpdatedSchema.parse(value), '2026-12-17T00:00:00.000Z')
  }
  assert.equal(jiraUpdatedSchema.parse('2026-12-17T09:00:12.345+0900'), '2026-12-17T00:00:12.345Z')
  for (const value of ['2026-12-17T09:00', '2026-02-30T09:00+0900', '2026-12-17T25:00+0900', '2026-12-17T09:00+2460']) assert.equal(jiraUpdatedSchema.safeParse(value).success, false)
})
test('사용자 오류 안내는 검증된 코드만 사용하고 외부 오류 본문을 표시하지 않는다', () => {
  assert.match(privateJiraErrorMessage({ data: { data: { code: 'JIRA_RESPONSE_INVALID' } } }), /응답 형식/)
  assert.match(privateJiraErrorMessage({ statusCode: 401 }), /만료/)
  assert.match(privateJiraErrorMessage({ data: { data: { code: 'JIRA_INCOMPLETE' } } }), /전체 페이지/)
  assert.doesNotMatch(privateJiraErrorMessage({ data: { data: { code: 'untrusted' }, message: 'secret' } }), /secret/)
})
test('계약 진단은 업무 값·자유 키·검증 메시지를 포함하지 않는다', () => {
  const shape = JSON.stringify(safeJiraShape({ data: { issues: [{ key: 'LOCAL-999', fields: { summary: 'sensitive-title', labels: ['sensitive-label'], assignee: { displayName: 'sensitive-name' } } }] }, 'sensitive-key': 'sensitive-value' }))
  assert.doesNotMatch(shape, /sensitive|LOCAL-999/)
  assert.match(shape, /summary/)
  try { jiraPageSchema.parse({ issues: [], isLast: 'sensitive-value' }) } catch (error) {
    const validation = JSON.stringify(safeJiraValidation(error))
    assert.doesNotMatch(validation, /sensitive/)
    assert.match(validation, /isLast/)
  }
})
test('OAuth state는 만료·다른 세션·유니코드 입력을 거부하고 토큰은 해제 시 지운다', () => {
  const provider = new MemoryOAuthProvider('http://127.0.0.1:3100/api/private-jira/callback')
  const session = { provider, authStarted: Date.now() } as Parameters<typeof checkOAuthState>[0]
  assert.equal(checkOAuthState(session, provider.stateValue), true)
  assert.equal(checkOAuthState(session, '가'.repeat(43)), false)
  session.authStarted = Date.now() - 11 * 60_000
  assert.equal(checkOAuthState(session, provider.stateValue), false)
  provider.saveTokens({ access_token: 'synthetic', token_type: 'Bearer' })
  provider.clear()
  assert.equal(provider.tokens(), undefined)
  provider.saveTokens({ access_token: 'late', token_type: 'Bearer' })
  assert.equal(provider.tokens(), undefined)
})
function fakeSession(pages: unknown[]) {
  const calls: unknown[] = []
  const session = { client: { callTool: async (call: unknown) => { calls.push(call); return { structuredContent: pages.shift() } } }, tool: 'searchJiraIssuesUsingJql', closed: false } as unknown as Parameters<typeof loadJira>[0]
  return { session, calls }
}
test('직접 MCP 응답의 분 단위 날짜가 포장 해제·페이지 검증·도메인 정규화를 통과한다', async () => {
  const minuteIssue = { ...issue(), fields: { ...issue().fields, updated: '2026-12-17T09:00+0900' } }
  const { session } = fakeSession([{ data: { issues: [minuteIssue], isLast: false, nextPageToken: 'next' } }])
  const result = await loadJira(session, false, syntheticSettings)
  assert.equal(result.issues[0]?.updatedAt, '2026-12-17T00:00:00.000Z')
  assert.equal(result.complete, false)
})
test('전체 조회는 모든 페이지 완료 후 확정하며 읽기 검색만 호출한다', async () => {
  const { session, calls } = fakeSession([{ issues: [issue()], isLast: false, nextPageToken: 'next' }, { issues: [issue('LOCAL-2')], isLast: true }])
  const result = await loadJira(session, true, syntheticSettings)
  assert.equal(result.complete, true)
  assert.equal(result.issues.length, 2)
  assert.equal(calls.length, 2)
  assert.ok(calls.every(call => (call as { name: string }).name === 'searchJiraIssuesUsingJql'))
})

test('로컬 세션은 31분이 지나도 조회 가능하고 명시적 해제는 계속 차단한다', async () => {
  const now = Date.now
  const startedAt = now()
  const { session } = fakeSession([{ issues: [issue()], isLast: true }])
  try {
    Date.now = () => startedAt + 31 * 60_000
    assert.equal((await loadJira(session, true, syntheticSettings)).complete, true)
    session.closed = true
    await assert.rejects(loadJira(session, true, syntheticSettings))
    assert.equal(session.snapshot, undefined)
  } finally { Date.now = now }
})
test('표본은 불완전 상태로 남고 반복 토큰과 해제 후 응답을 저장하지 않는다', async () => {
  const sample = fakeSession([{ issues: [], isLast: false, nextPageToken: 'next' }])
  assert.equal((await loadJira(sample.session, false, syntheticSettings)).complete, false)
  const repeated = fakeSession([{ issues: [], isLast: false, nextPageToken: 'next' }, { issues: [], isLast: false, nextPageToken: 'next' }])
  await assert.rejects(loadJira(repeated.session, true, syntheticSettings))
  assert.equal(repeated.session.snapshot, undefined)
  repeated.session.closed = true
  await assert.rejects(loadJira(repeated.session, false, syntheticSettings))
})
