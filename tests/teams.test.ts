import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sendTeams, teamsPayload } from '../server/utils/teams'
import { teamsSendSchema } from '../shared/teams'

const input = { message: '합성 검증 메시지', destination: 'channel', confirmed: true }
const environment = { TEAMS_WEBHOOK_URL: 'https://example.logic.azure.com/workflows/synthetic?sig=synthetic-secret' }
test('미설정·공개·production·CI는 URL이 있어도 네트워크 요청 0회', async () => {
  let calls = 0
  const fetcher: typeof fetch = async () => { calls++; throw new Error() }
  for (const options of [
    { dev: true, environment: {} }, { dev: false, environment },
    { dev: true, environment: { ...environment, VERCEL: '1' } },
    { dev: true, environment: { ...environment, CI: 'true' } },
  ]) assert.equal((await sendTeams(input, { ...options, fetcher })).status, 'mock')
  assert.equal(calls, 0)
})
test('확인·채널·길이·추가 필드 검증', () => {
  for (const value of [{ ...input, confirmed: false }, { ...input, destination: 'direct' }, { ...input, message: ' ' }, { ...input, message: '가'.repeat(5001) }, { ...input, url: 'https://example.com' }]) {
    assert.equal(teamsSendSchema.safeParse(value).success, false)
  }
})
test('Adaptive Card를 한 번 POST하고 202·200·204는 접수로 처리', async () => {
  for (const status of [202, 200, 204]) {
    let calls = 0
    const fetcher: typeof fetch = async (url, options) => {
      calls++
      assert.equal(String(url), environment.TEAMS_WEBHOOK_URL)
      assert.equal(options?.method, 'POST')
      assert.equal(options?.redirect, 'error')
      assert.deepEqual(JSON.parse(options?.body as string), teamsPayload(input.message))
      assert.equal(teamsPayload(input.message).attachments[0]!.content.body[0]!.text, input.message)
      assert.equal(teamsPayload(input.message).attachments[0]!.content.type, 'AdaptiveCard')
      return new Response(null, { status })
    }
    assert.equal((await sendTeams(input, { dev: true, environment, fetcher })).status, 'accepted')
    assert.equal(calls, 1)
  }
})
test('HTTP 실패·네트워크 불확실성을 구분하고 비밀값을 반환하지 않으며 재시도하지 않는다', async () => {
  for (const status of [400, 401, 403, 429, 500, 0]) {
    let calls = 0
    const fetcher: typeof fetch = async () => {
      calls++
      if (!status) throw new Error(environment.TEAMS_WEBHOOK_URL)
      return new Response('synthetic-secret', { status })
    }
    const result = await sendTeams(input, { dev: true, environment, fetcher })
    assert.equal(result.status, status ? 'failed' : 'unknown')
    assert.doesNotMatch(JSON.stringify(result), /synthetic-secret|합성 검증 메시지/)
    assert.equal(calls, 1)
  }
})
test('잘못된 설정·리다이렉트 목적지는 전송 전에 차단', async () => {
  for (const url of ['invalid', 'http://example.logic.azure.com', 'https://example.com', 'https://example.logic.azure.com.evil.test', 'https://user:pass@example.logic.azure.com']) {
    const result = await sendTeams(input, { dev: true, environment: { TEAMS_WEBHOOK_URL: url }, fetcher: async () => { assert.fail('외부 요청 금지') } })
    assert.equal(result.status, 'failed')
  }
})
