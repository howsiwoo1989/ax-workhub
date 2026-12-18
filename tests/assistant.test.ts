import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAssistantDraft } from '../shared/assistant'
import { readWorkspace } from '../server/repositories/issues'
const issues = readWorkspace().issues
test('점검 대상은 미지정 또는 미분류이며 원본은 보존한다', () => {
  const original = JSON.stringify(issues)
  const result = createAssistantDraft(issues, { template: 'check', project: '', tone: 'channel', memo: '' })
  assert.deepEqual(result.evidence.map(i => i.key), ['HUB-12', 'HUB-3', 'HUB-8', 'LAB-6', 'WEB-1', 'WEB-2'])
  assert.match(result.draft, /미지정/)
  assert.match(result.draft, /미분류/)
  assert.equal(JSON.stringify(issues), original)
})
test('프로젝트별 요약과 빈 프로젝트', () => {
  const request = { template: 'summary', project: 'HUB', tone: 'direct', memo: '' } as const
  assert.match(createAssistantDraft(issues, request).draft, /전체 13건 · 예정 4건 · 진행 중 3건 · 완료 4건/)
  assert.deepEqual(createAssistantDraft([], { ...request, project: 'LAB' }), { evidence: [], draft: '' })
})
test('팔로업은 예정·진행만 포함하고 지연 및 메모를 사실로 추정하지 않는다', () => {
  const result = createAssistantDraft(issues, { template: 'followup', project: '', tone: 'direct', memo: '확인 요청' })
  assert.deepEqual(result.evidence.map(i => i.key), ['HUB-10', 'HUB-13', 'HUB-2', 'HUB-3', 'HUB-4', 'HUB-5', 'HUB-9', 'LAB-1', 'LAB-2', 'LAB-4', 'WEB-3'])
  assert.match(result.draft, /지연 여부를 판단하지 않았습니다/)
  assert.match(result.draft, /사용자 메모\(사실 검증 전\): 확인 요청/)
})
