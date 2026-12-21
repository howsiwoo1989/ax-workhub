import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultPreferences, preferencesSchema, preferencesStorageKey, readPreferences, resolveDefaultProject, writePreferences } from '../shared/preferences'

test('기본 설정과 저장값을 검증하고 실제 프로젝트·인증정보·이슈 필드는 거부한다', () => {
  const value = defaultPreferences()
  assert.deepEqual(value, { version: 1, mockProject: '', showCompletionReview: true, assistantTone: 'channel' })
  for (const changes of [{ version: 2 }, { mockProject: 'LOCAL' }, { assistantTone: 'formal' }, { showCompletionReview: 'yes' }, { token: 'synthetic' }, { issues: [] }]) {
    assert.equal(preferencesSchema.safeParse({ ...value, ...changes }).success, false)
  }
  let saved = ''
  writePreferences({ setItem: (key, raw) => { assert.equal(key, preferencesStorageKey); saved = raw } }, { ...value, mockProject: 'WEB', assistantTone: 'direct' })
  assert.equal(readPreferences({ getItem: () => saved }).value.mockProject, 'WEB')
  assert.throws(() => writePreferences({ setItem: () => { throw new Error('quota') } }, value))
})
test('빈 값·손상·저장소 차단은 기본값으로 복구하고 손상된 원본은 삭제하지 않는다', () => {
  assert.equal(readPreferences({ getItem: () => null }).status, 'empty')
  for (const raw of ['{', '{}', 'null', JSON.stringify({ ...defaultPreferences(), version: 2 })]) {
    const result = readPreferences({ getItem: () => raw })
    assert.equal(result.status, 'invalid')
    assert.deepEqual(result.value, defaultPreferences())
  }
  assert.equal(readPreferences({ getItem: () => { throw new Error('blocked') } }).status, 'unavailable')
})
test('공개 Mock 기본값은 로컬 Jira 필터에 적용하지 않으며 사용 가능한 프로젝트만 적용한다', () => {
  const value = { ...defaultPreferences(), mockProject: 'HUB' as const }
  assert.equal(resolveDefaultProject(value, 'mock', 'LOCAL', [{ key: 'HUB' }]), 'HUB')
  assert.equal(resolveDefaultProject(value, 'jira', '', [{ key: 'LOCAL' }]), '')
  assert.equal(resolveDefaultProject(value, 'jira', 'LOCAL', [{ key: 'LOCAL' }]), 'LOCAL')
  assert.equal(resolveDefaultProject(value, 'jira', 'LOCAL', [{ key: 'WEB' }]), '')
  assert.equal(resolveDefaultProject(value, undefined, 'LOCAL', [{ key: 'LOCAL' }]), '')
})
