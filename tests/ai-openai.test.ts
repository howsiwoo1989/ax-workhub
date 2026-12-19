import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, writeFile, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { collectOpenAI, executionSchema, maximumRequestKrw, usageCost, type LiveOptions } from '../scripts/ai-evaluation/openai'
import { summaryPrompts, promptHash, promptVersion } from '../scripts/ai-evaluation/prompts'
import { loadEvaluationKey } from '../scripts/ai-evaluation/env'
import { createBaseline, evaluateBatch } from '../scripts/ai-evaluation/evaluate'
import { comparisonMarkdown, updateMetrics } from '../scripts/ai-evaluation/comparison'

const fakeKey = 'unit-test-key-never-a-real-credential'
async function workspace() {
  await mkdir('test-results', { recursive: true })
  return mkdtemp(join('test-results', 'ai-openai-'))
}
async function defaults(): Promise<LiveOptions> {
  return { stage: 'dry-run', samples: 2, maxCalls: 2, budgetKrw: 100, usdKrw: 1500, timeoutMs: 20000, ledgerPath: join(await workspace(), 'budget.json') }
}
function mockResponse(body: string, overrides: Record<string, unknown> = {}) {
  const request = JSON.parse(body)
  const item = JSON.parse(request.input[1].content)
  return Response.json({ model: 'gpt-4o-mini-2024-07-18', service_tier: 'default', status: 'completed', usage: { input_tokens: 1000, output_tokens: 200, input_tokens_details: { cached_tokens: 100 } },
    output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ text: item.comments[0].text, commentIds: [item.comments[0].id] }) }] }], ...overrides }, { headers: { 'x-request-id': 'test-request-id' } })
}
const noCheckpoint = async () => {}

test('env 로더는 키를 출력하지 않고 환경변수·로컬 파일·키 없음 순서를 처리한다', async () => {
  const directory = await workspace(), path = join(directory, '.env.local')
  assert.equal(await loadEvaluationKey({}, path), '')
  await writeFile(path, `OPENAI_API_KEY="${fakeKey}"\nOTHER_VALUE=unused\n`)
  assert.equal(await loadEvaluationKey({}, path), fakeKey)
  assert.equal(await loadEvaluationKey({ OPENAI_API_KEY: 'environment-test-key' }, path), 'environment-test-key')
})
test('가격은 usage·캐시를 반영하고 최대 컨텍스트 전체를 보수적으로 예약한다', () => {
  assert.equal(usageCost(1000, 100, 200, 1500).krw, 0.39375)
  assert.ok(maximumRequestKrw(1500) >= 29.2608 && maximumRequestKrw(1500) <= 29.260802)
  assert.throws(() => usageCost(1, 2, 0, 1500))
  assert.throws(() => usageCost(128001, 0, 0, 1500))
})
test('드라이런은 두 사례만 호출하고 정답·키를 산출물과 모델 입력에 넣지 않는다', async () => {
  const options = await defaults()
  let calls = 0
  const result = await collectOpenAI(options, fakeKey, noCheckpoint, async (url, init) => {
    calls++
    assert.equal(url, 'https://api.openai.com/v1/responses')
    const beforeSend = JSON.parse(await readFile(options.ledgerPath, 'utf8'))
    assert.equal(beforeSend.entries.length, calls)
    assert.equal(beforeSend.entries[calls - 1].confirmedKrw, null)
    assert.equal(init.redirect, 'error')
    const body = String(init.body), request = JSON.parse(body)
    assert.equal(request.store, false)
    assert.equal(request.max_output_tokens, 512)
    assert.ok(!body.includes(fakeKey) && !body.includes('preservedFactIds') && !body.includes('caution') && !body.includes('critical'))
    const item = JSON.parse(request.input[1].content)
    assert.deepEqual(Object.keys(item).sort(), ['comments', 'id'])
    return mockResponse(body)
  })
  assert.equal(calls, 2)
  assert.equal(result.execution.dryRunPassed, true)
  assert.deepEqual(result.batch.runs[0]!.results.map(item => item.caseId), ['SYN-001', 'SYN-003'])
  assert.equal(evaluateBatch(result.batch).decision, 'HOLD')
  assert.ok(!JSON.stringify(result).includes(fakeKey))
  const ledger = JSON.parse(await readFile(options.ledgerPath, 'utf8'))
  assert.equal(ledger.entries.length, 2)
  assert.equal(ledger.dryRunReceipts.length, 1)
})
test('이전 126회와 대표 3회·새 평가 60회 기록을 보존하고 누적 189회에서 차단한다', async () => {
  const options = await defaults()
  let calls = 0
  const fetcher = async (_url: string, init: RequestInit) => { calls++; return mockResponse(String(init.body), { usage: { input_tokens: 100, output_tokens: 20, input_tokens_details: { cached_tokens: 10 } } }) }
  await assert.rejects(collectOpenAI({ ...options, stage: 'full', maxCalls: 60 }, fakeKey, noCheckpoint, fetcher))
  assert.equal(calls, 0)
  await collectOpenAI(options, fakeKey, noCheckpoint, async () => { calls++; return new Response('', { status: 429 }) })
  const dryRun = await collectOpenAI(options, fakeKey, noCheckpoint, fetcher)
  const full = await collectOpenAI({ ...options, stage: 'full', maxCalls: 60, dryRunReceipt: dryRun }, fakeKey, noCheckpoint, fetcher)
  assert.equal(calls, 63)
  assert.deepEqual(full.batch.runs.map(run => run.results.length), [20, 20, 20])
  assert.equal(full.execution.campaignCalls, 63)
  assert.equal(evaluateBatch(full.batch).decision, 'HOLD')
  const representatives = await collectOpenAI({ ...options, maxCalls: 3, caseIds: ['SYN-002', 'SYN-006', 'SYN-007'] }, fakeKey, noCheckpoint, fetcher)
  const secondFull = await collectOpenAI({ ...options, stage: 'full', maxCalls: 60, dryRunReceipt: representatives }, fakeKey, noCheckpoint, fetcher)
  assert.equal(secondFull.execution.campaignCalls, 126)
  assert.equal(calls, 126)
  const thirdRepresentatives = await collectOpenAI({ ...options, maxCalls: 3, caseIds: ['SYN-005', 'SYN-006', 'SYN-007'] }, fakeKey, noCheckpoint, fetcher)
  const thirdFull = await collectOpenAI({ ...options, stage: 'full', maxCalls: 60, dryRunReceipt: thirdRepresentatives }, fakeKey, noCheckpoint, fetcher)
  assert.equal(thirdFull.execution.campaignCalls, 189)
  assert.equal(calls, 189)
  await assert.rejects(collectOpenAI(options, fakeKey, noCheckpoint, fetcher), /누적 호출/)
  assert.equal(calls, 189)
})
test('대표 검사 사례 3개를 선택하며 중복·알 수 없는 사례·상한 부족은 전송 전에 거부한다', async () => {
  const options = await defaults()
  let calls = 0
  const fetcher = async (_url: string, init: RequestInit) => { calls++; return mockResponse(String(init.body)) }
  for (const caseIds of [['SYN-002', 'SYN-002'], ['UNKNOWN'], ['SYN-002', 'SYN-006', 'SYN-007']]) {
    await assert.rejects(collectOpenAI({ ...options, maxCalls: 2, caseIds }, fakeKey, noCheckpoint, fetcher))
  }
  assert.equal(calls, 0)
  const selected = await collectOpenAI({ ...options, maxCalls: 3, caseIds: ['SYN-002', 'SYN-006', 'SYN-007'] }, fakeKey, noCheckpoint, fetcher)
  assert.deepEqual(selected.batch.runs[0]!.results.map(output => output.caseId), ['SYN-002', 'SYN-006', 'SYN-007'])
  assert.equal(calls, 3)
  assert.equal(selected.batch.promptVersion, 'openai-comments-v3')
  // 이 테스트는 호출 선택을 확인하며 모의 출력의 의미 품질 합격을 주장하지 않습니다.
})
test('v1/v2 실행 기록은 읽을 수 있지만 현재 v3의 선행 검사로 재사용하지 못한다', async () => {
  const options = await defaults()
  let calls = 0
  const fetcher = async (_url: string, init: RequestInit) => { calls++; return mockResponse(String(init.body)) }
  const current = await collectOpenAI(options, fakeKey, noCheckpoint, fetcher)
  for (const version of ['openai-comments-v1', 'openai-comments-v2'] as const) {
    const old = structuredClone(current)
    old.batch.promptVersion = version
    old.execution.promptHash = createHash('sha256').update(summaryPrompts[version] + version).digest('hex')
    assert.doesNotThrow(() => executionSchema.parse(old.execution))
    assert.notEqual(old.execution.promptHash, promptHash)
    await assert.rejects(collectOpenAI({ ...options, stage: 'full', maxCalls: 60, dryRunReceipt: old }, fakeKey, noCheckpoint, fetcher))
  }
  assert.equal(current.execution.promptHash, promptHash)
  assert.equal(current.batch.promptVersion, promptVersion)
  assert.equal(calls, 2)
})
test('호출 수·예산 부족은 전송 전에 차단하고 원장 잠금으로 동시 실행을 막는다', async () => {
  const options = await defaults()
  let calls = 0
  const fetcher = async (_url: string, init: RequestInit) => { calls++; return mockResponse(String(init.body)) }
  await assert.rejects(collectOpenAI({ ...options, budgetKrw: 10 }, fakeKey, noCheckpoint, fetcher), /예산/)
  assert.equal(calls, 0)
  const single = await collectOpenAI({ ...options, maxCalls: 1 }, fakeKey, noCheckpoint, fetcher)
  assert.equal(single.execution.calls.length, 1)
  await writeFile(options.ledgerPath + '.lock', '')
  await assert.rejects(collectOpenAI(options, fakeKey, noCheckpoint, fetcher), /잠금/)
  assert.equal(calls, 1)
})
test('전체 수집 중 예산이 부족해지면 다음 요청 전에 멈추고 부분 결과를 남긴다', async () => {
  const options = await defaults()
  let calls = 0, checkpoints = 0
  const fetcher = async (_url: string, init: RequestInit) => { calls++; return mockResponse(String(init.body)) }
  const dryRun = await collectOpenAI(options, fakeKey, noCheckpoint, fetcher)
  const partial = await collectOpenAI({ ...options, stage: 'full', maxCalls: 60, budgetKrw: 30, dryRunReceipt: dryRun }, fakeKey, async () => { checkpoints++ }, fetcher)
  assert.equal(calls, 4)
  assert.equal(partial.execution.calls.length, 2)
  assert.equal(partial.execution.stopReason, 'CALL_OR_BUDGET_LIMIT')
  assert.equal(evaluateBatch(partial.batch).decision, 'HOLD')
  assert.ok(checkpoints >= 3)
})
test('실제 AbortSignal 타이머가 응답 대기를 중단하며 미확인 과금을 유지한다', async () => {
  const result = await collectOpenAI({ ...await defaults(), timeoutMs: 100 }, fakeKey, noCheckpoint,
    async (_url, init) => new Promise<Response>((_resolve, reject) => {
      init.signal!.addEventListener('abort', () => reject(new DOMException('단위 테스트 중단', 'AbortError')), { once: true })
    }))
  assert.equal(result.execution.calls.length, 1)
  assert.equal(result.execution.calls[0]!.status, 'timeout')
  assert.equal(result.execution.calls[0]!.costKrw, null)
  assert.equal(result.execution.campaignAccountedKrw, maximumRequestKrw(1500))
})
test('재시도 없이 첫 HTTP 오류·타임아웃에서 멈추고 불명확한 과금은 예약액으로 보존한다', async () => {
  for (const timeout of [false, true]) {
    const options = await defaults()
    let calls = 0
    const result = await collectOpenAI(options, fakeKey, noCheckpoint, async () => {
      calls++
      if (timeout) { const error = new Error(fakeKey); error.name = 'AbortError'; throw error }
      return new Response(fakeKey, { status: 401 })
    })
    assert.equal(calls, 1)
    assert.equal(result.execution.calls[0]!.status, timeout ? 'timeout' : 'error')
    assert.equal(result.execution.calls[0]!.costKrw, null)
    assert.equal(result.execution.campaignAccountedKrw, maximumRequestKrw(1500))
    assert.equal(result.execution.dryRunPassed, false)
    assert.ok(!JSON.stringify(result).includes(fakeKey))
  }
})
test('잘못된 인용·거절·출력 잘림은 과금 usage를 기록하되 성공으로 채점하지 않는다', async () => {
  for (const override of [
    { output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ text: '가상 출력', commentIds: ['OTHER-C1'] }) }] }] },
    { output: [{ type: 'message', content: [{ type: 'refusal' }] }] },
    { status: 'incomplete' },
  ]) {
    const result = await collectOpenAI(await defaults(), fakeKey, noCheckpoint, async (_url, init) => mockResponse(String(init.body), override))
    assert.equal(result.execution.calls.length, 1)
    assert.equal(result.execution.calls[0]!.status, 'error')
    assert.equal(result.execution.calls[0]!.costKrw, 0.39375)
    assert.equal(result.execution.dryRunPassed, false)
  }
})
test('드라이런 내용 변경·실패·환산율 변경·오래된 결과를 전체 평가에 재사용할 수 없다', async () => {
  const options = await defaults()
  let calls = 0
  const fetcher = async (_url: string, init: RequestInit) => { calls++; return mockResponse(String(init.body)) }
  const dryRun = await collectOpenAI(options, fakeKey, noCheckpoint, fetcher)
  const edited = structuredClone(dryRun); edited.batch.runs[0]!.results[0]!.text += '변경'
  for (const receipt of [edited, { ...dryRun, execution: { ...dryRun.execution, dryRunPassed: false } },
    { ...dryRun, execution: { ...dryRun.execution, completedAt: '2020-01-01T00:00:00Z' } }]) {
    await assert.rejects(collectOpenAI({ ...options, stage: 'full', maxCalls: 60, dryRunReceipt: receipt }, fakeKey, noCheckpoint, fetcher))
  }
  await assert.rejects(collectOpenAI({ ...options, stage: 'full', maxCalls: 60, usdKrw: 1600, dryRunReceipt: dryRun }, fakeKey, noCheckpoint, fetcher))
  assert.equal(calls, 2)
})
test('다른 모델·요금 티어는 알려진 가격으로 확정하지 않고 미확인 예약액을 유지한다', async () => {
  for (const override of [{ model: 'unexpected-model' }, { service_tier: 'priority' }]) {
    const result = await collectOpenAI(await defaults(), fakeKey, noCheckpoint, async (_url, init) => mockResponse(String(init.body), override))
    assert.equal(result.execution.calls.length, 1)
    assert.equal(result.execution.calls[0]!.errorCode, 'MODEL_OR_TIER_MISMATCH')
    assert.equal(result.execution.calls[0]!.costKrw, null)
    assert.equal(result.execution.campaignAccountedKrw, maximumRequestKrw(1500))
  }
})
test('비교표는 미검수를 Hold로 남기고 자동 구간만 교체하며 출력 문자를 이스케이프한다', async () => {
  const baseline = createBaseline()
  const block = comparisonMarkdown(baseline, evaluateBatch(baseline), undefined, '키 없음')
  assert.ok(block.includes('**HOLD**') && block.includes('미측정'))
  const path = join(await workspace(), 'METRICS.md')
  await writeFile(path, '# 기존 사용자 메모\n보존합니다.\n')
  await updateMetrics(block, path); await updateMetrics(block, path)
  const text = await readFile(path, 'utf8')
  assert.equal((text.match(/AI_EVALUATION_COMPARISON_START/g) ?? []).length, 1)
  assert.ok(text.startsWith('# 기존 사용자 메모\n보존합니다.'))
  const result = await collectOpenAI(await defaults(), fakeKey, noCheckpoint, async (_url, init) => mockResponse(String(init.body)))
  result.batch.runs[0]!.results[0]!.text = '<script>|테스트`\n'
  assert.ok(comparisonMarkdown(result.batch, evaluateBatch(result.batch)).includes('&lt;script&gt;&#124;'))
})
test('CLI는 키 없는 모델 실행·키 있는 baseline에서 유료 호출하지 않는다', async () => {
  const directory = resolve(await workspace())
  await mkdir(join(directory, 'docs'))
  await writeFile(join(directory, 'docs/METRICS.md'), '# 가상 기록\n')
  const env = { ...process.env }; delete env.OPENAI_API_KEY
  const cli = resolve('node_modules/tsx/dist/cli.mjs'), script = resolve('scripts/evaluate-ai.ts')
  const missing = spawnSync(process.execPath, [cli, script, '--model', 'gpt-4o-mini', '--out', 'missing.json'], { cwd: directory, env, encoding: 'utf8', windowsHide: true })
  assert.equal(missing.status, 0, missing.stderr)
  assert.ok(!missing.stdout.includes(fakeKey))
  const missingOutput = JSON.parse(await readFile(join(directory, 'missing.json'), 'utf8'))
  assert.equal(missingOutput.adoptionDecision, 'HOLD')
  assert.equal(missingOutput.batch.kind, 'baseline')
  assert.equal(missingOutput.execution, undefined)
  const repeated = spawnSync(process.execPath, [cli, script, '--model', 'gpt-4o-mini', '--out', 'missing.json'], { cwd: directory, env, encoding: 'utf8', windowsHide: true })
  assert.equal(repeated.status, 1)
  assert.equal(await readFile(join(directory, 'missing.json'), 'utf8'), JSON.stringify(missingOutput, null, 2) + '\n')
  const baseline = spawnSync(process.execPath, [cli, script, '--baseline', '--model', 'gpt-4o-mini', '--out', 'baseline.json'], { cwd: directory, env: { ...env, OPENAI_API_KEY: fakeKey }, encoding: 'utf8', windowsHide: true })
  assert.equal(baseline.status, 0, baseline.stderr)
  assert.equal(JSON.parse(await readFile(join(directory, 'baseline.json'), 'utf8')).batch.kind, 'baseline')
  await assert.rejects(stat(join(directory, '.cache/ai-evaluation/budget-v1.json')))
})
