import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAssistantDraft } from '../shared/assistant'
import { readWorkspace } from '../server/repositories/issues'
const issues = readWorkspace().issues
test('점검 대상은 미지정 또는 미분류이며 원본은 보존한다', () => {
  const original = JSON.stringify(issues)
  const result = createAssistantDraft(issues, { template: 'check', project: '', tone: 'channel', memo: '' })
  assert.deepEqual(result.evidence.map(i => i.key), ['HUB-3', 'WEB-1', 'WEB-2'])
  assert.match(result.draft, /미지정/)
  assert.match(result.draft, /미분류/)
  assert.equal(JSON.stringify(issues), original)
})
test('프로젝트별 요약과 빈 프로젝트', () => {
  const request = { template: 'summary', project: 'HUB', tone: 'direct', memo: '' } as const
  assert.match(createAssistantDraft(issues, request).draft, /전체 3건 · 예정 1건 · 진행 중 1건 · 완료 1건/)
  assert.deepEqual(createAssistantDraft(issues, { ...request, project: 'LAB' }), { evidence: [], draft: '' })
})
test('팔로업은 예정·진행만 포함하고 지연 및 메모를 사실로 추정하지 않는다', () => {
  const result = createAssistantDraft(issues, { template: 'followup', project: '', tone: 'direct', memo: '확인 요청' })
  assert.deepEqual(result.evidence.map(i => i.key), ['HUB-2', 'HUB-3', 'WEB-3'])
  assert.match(result.draft, /지연 여부를 판단하지 않았습니다/)
  assert.match(result.draft, /사용자 메모\(사실 검증 전\): 확인 요청/)
})
