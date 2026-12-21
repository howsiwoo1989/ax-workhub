import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assigneePreferencesKey, assigneePreferencesSchema, readAssigneePreferences, writeAssigneePreferences } from '../shared/assignee-preferences'

test('담당자 ID 설정만 모드별 저장하고 새로 읽으면 정규화된 선택을 복원한다', () => {
  const map = new Map<string, string>()
  const storage = { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, raw: string) => { map.set(key, raw) }, removeItem: (key: string) => { map.delete(key) } }
  writeAssigneePreferences(storage, 'mock', ['b', 'a', 'a'])
  writeAssigneePreferences(storage, 'jira', ['local-synthetic'])
  assert.deepEqual(readAssigneePreferences(storage, 'mock'), { ids: ['a', 'b'], status: 'loaded' })
  assert.deepEqual(readAssigneePreferences(storage, 'jira').ids, ['local-synthetic'])
  assert.deepEqual(JSON.parse(map.get(assigneePreferencesKey('mock'))!), { version: 1, source: 'mock', ids: ['a', 'b'] })
  map.set('unrelated', 'preserved')
  writeAssigneePreferences(storage, 'mock', [])
  assert.equal(map.has(assigneePreferencesKey('mock')), false)
  assert.equal(map.has(assigneePreferencesKey('jira')), true)
  assert.equal(map.get('unrelated'), 'preserved')
})
test('버전·모드·형식·추가 개인정보 필드가 다른 설정은 적용하거나 저장하지 않는다', () => {
  const base = { version: 1, source: 'mock', ids: ['a'] }
  for (const change of [{ version: 2 }, { source: 'other' }, { ids: [''] }, { names: ['합성 이름'] }, { issues: [] }, { token: 'synthetic' }]) assert.equal(assigneePreferencesSchema.safeParse({ ...base, ...change }).success, false)
  for (const raw of ['{', 'null', '{}', JSON.stringify({ ...base, source: 'jira' }), JSON.stringify({ ...base, names: ['합성 이름'] })]) assert.deepEqual(readAssigneePreferences({ getItem: () => raw }, 'mock'), { ids: [], status: 'invalid' })
  let writes = 0
  assert.throws(() => writeAssigneePreferences({ setItem: () => { writes++ }, removeItem: () => {} }, 'mock', [1]))
  assert.equal(writes, 0)
})
test('빈 저장소·읽기/쓰기/삭제 실패를 구분하고 임의 저장값을 지우지 않는다', () => {
  assert.equal(readAssigneePreferences({ getItem: () => null }, 'mock').status, 'empty')
  assert.equal(readAssigneePreferences({ getItem: () => { throw new Error('denied') } }, 'jira').status, 'unavailable')
  const blocked = { setItem: () => { throw new Error('quota') }, removeItem: () => { throw new Error('denied') } }
  assert.throws(() => writeAssigneePreferences(blocked, 'mock', ['a']))
  assert.throws(() => writeAssigneePreferences(blocked, 'mock', []))
})
