import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readPrivateJiraSettings } from '../server/utils/private-jira-settings'
import { createJiraPageSchema, mapJiraIssues } from '../shared/private-jira'

test('실제 사이트·프로젝트의 하드코딩 없이 서버 전용 설정을 검증한다', () => {
  const settings = readPrivateJiraSettings({ AX_JIRA_SITE: 'https://synthetic-test.atlassian.net', AX_JIRA_PROJECT: 'PRIVATE' })
  assert.equal(settings.projectKey, 'PRIVATE')
  for (const site of [undefined, '', 'http://synthetic-test.atlassian.net', 'https://example.atlassian.net', 'https://evil.test', 'https://a.atlassian.net.evil.test', 'https://user:secret@a.atlassian.net', 'https://a.atlassian.net/path', 'https://a.atlassian.net?x=1']) {
    assert.throws(() => readPrivateJiraSettings({ AX_JIRA_SITE: site, AX_JIRA_PROJECT: 'PRIVATE' }), /^Error: JIRA_CONFIG_REQUIRED$/)
  }
  for (const project of [undefined, '', 'PRIVATE OR project = OTHER', 'PRIVATE.*', '../PRIVATE']) assert.throws(() => readPrivateJiraSettings({ AX_JIRA_SITE: settings.site, AX_JIRA_PROJECT: project }))
})
test('로컬 설정 프로젝트만 허용하면서 원본 키와 담당자를 보존한다', () => {
  const issue = { key: 'PRIVATE-1', fields: { summary: '합성 업무', project: { key: 'PRIVATE', name: '합성 프로젝트' }, updated: '2026-12-21T00:00:00Z', assignee: { accountId: 'synthetic-owner', displayName: '합성 담당자' } } }
  assert.equal(createJiraPageSchema('PRIVATE').parse({ issues: [issue], isLast: true }).issues[0]?.key, 'PRIVATE-1')
  const result = mapJiraIssues([issue], 'PRIVATE')
  assert.equal(result.issues[0]?.project.key, 'PRIVATE')
  assert.equal(result.issues[0]?.assignee?.id, 'synthetic-owner')
  assert.throws(() => mapJiraIssues([issue]))
  assert.throws(() => createJiraPageSchema('PRIVATE').parse({ issues: [{ ...issue, key: 'OTHER-1' }], isLast: true }))
})
