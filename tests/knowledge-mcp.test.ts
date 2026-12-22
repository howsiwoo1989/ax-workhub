import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { callKnowledgeMcp, knowledgeMcpEnabled, validKnowledgeEntry, validKnowledgeRequest } from '../server/utils/knowledge-mcp'
import { readFileSync } from 'node:fs'
import { knowledgeExamples, knowledgeRequestSchema, knowledgeResultSchemas } from '../shared/knowledge-mcp'

const entry = fileURLToPath(new URL('./fixtures/knowledge-server.mjs', import.meta.url))
const environment = { KNOWLEDGE_MCP_ENTRY: entry }
const search = { tool: 'search_knowledge', arguments: { query: '잠금' } }

test('지식 MCP 미설정·공개·production·CI에서는 runner 실행 0회', async () => {
  let calls = 0
  const run = async () => { calls++; throw new Error('실행 금지') }
  for (const options of [
    { dev: true, environment: {} }, { dev: true, environment: { KNOWLEDGE_MCP_ENTRY: ' ' } },
    { dev: false, environment }, { dev: true, environment: { ...environment, VERCEL: '1' } },
    { dev: true, environment: { ...environment, VERCEL_ENV: 'preview' } },
    { dev: true, environment: { ...environment, CI: 'true' } },
    { dev: true, environment: { ...environment, NODE_ENV: 'production' } },
  ]) {
    assert.equal(knowledgeMcpEnabled(options.dev, options.environment), false)
    for (const example of knowledgeExamples) {
      const { id, label, ...request } = example
      const result = await callKnowledgeMcp(request, { ...options, run })
      assert.equal(result.status, 'success', id)
      assert.equal(result.mode, 'snapshot-preview')
    }
    const unsupported = await callKnowledgeMcp(search, { ...options, run })
    assert.equal(unsupported.status, 'error')
    if (unsupported.status === 'error') assert.equal(unsupported.code, 'UNSUPPORTED_SCENARIO')
  }
  assert.equal(calls, 0)
})
test('지식 MCP는 로컬 동일 Origin만 허용하며 교차 출처·DNS rebinding·원격 접속을 거부', () => {
  assert.equal(validKnowledgeRequest('127.0.0.1:3000', '', 'http://127.0.0.1:3000', 'same-origin'), true)
  assert.equal(validKnowledgeRequest('localhost:3000', '::1', 'http://localhost:3000'), true)
  for (const [host, remote, origin, site] of [
    ['127.0.0.1:3000', '', 'https://evil.example', 'cross-site'],
    ['evil.example:3000', '', 'http://evil.example:3000', 'same-origin'],
    ['127.0.0.1:3000', '192.0.2.1', 'http://127.0.0.1:3000', 'same-origin'],
    ['127.0.0.1:3000', '', '', 'same-origin'],
    ['127.0.0.1:3000', '', 'http://127.0.0.1:3001', 'same-origin'],
    ['127.0.0.1:3000', '', 'http://127.0.0.1:3000', 'cross-site'],
  ]) assert.equal(validKnowledgeRequest(host!, remote!, origin, site), false)
})
test('지식 MCP 4개 Tool 화이트리스트·필터·depth·추가 필드를 엄격히 검증', async () => {
  let runs = 0
  const invalid = [
    { tool: 'delete_node', arguments: {} }, { ...search, command: 'node' }, { ...search, entry }, { ...search, url: 'https://example.com' },
    { ...search, arguments: { query: 'x', path: entry } }, { ...search, arguments: { query: ' ' } },
    { ...search, arguments: { query: 'x', types: ['Spec', 'Spec'] } }, { ...search, arguments: { query: 'x', types: ['Other'] } },
    { ...search, arguments: { query: 'x', limit: 51 } }, { ...search, arguments: { query: 'x', offset: -1 } },
    ...[0, 7, 1.5, '3'].map(maxDepth => ({ tool: 'analyze_impact', arguments: { nodeId: 'SPEC-001', maxDepth } })),
    { tool: 'get_traceability', arguments: { nodeId: 'TC-001', edgeTypes: ['IMPACTS', 'IMPACTS'] } },
    { tool: 'find_coverage_gaps', arguments: { includeBlocked: 'true' } },
  ]
  for (const input of invalid) {
    assert.equal(knowledgeRequestSchema.safeParse(input).success, false)
    const result = await callKnowledgeMcp(input, { dev: true, environment, run: async () => { runs++; return {} } })
    assert.equal(result.status, 'error')
    if (result.status === 'error') assert.equal(result.code, 'INVALID_ARGUMENT')
  }
  assert.equal(runs, 0)
})
test('지식 MCP 설정은 로컬 JavaScript 절대 경로만 허용', async () => {
  assert.equal(validKnowledgeEntry(entry), true)
  for (const value of ['relative/server.js', 'https://example.com/server.js', 'file:///tmp/server.js', '//server/share/server.js', '\\\\server\\share\\server.js', resolve('server.cmd'), entry + '\n']) {
    assert.equal(validKnowledgeEntry(value), false)
    const response = await callKnowledgeMcp(search, { dev: true, environment: { KNOWLEDGE_MCP_ENTRY: value }, run: async () => { assert.fail('실행 금지') } })
    assert.equal(response.status, 'error')
  }
})
test('지식 MCP 실제 stdio 계약: Tool 4개·구조화 오류·환경변수 비전달', { timeout: 15000 }, async () => {
  const previousEntry = process.env.KNOWLEDGE_MCP_ENTRY
  const previousWebhook = process.env.TEAMS_WEBHOOK_URL
  process.env.KNOWLEDGE_MCP_ENTRY = 'synthetic-parent-only'
  process.env.TEAMS_WEBHOOK_URL = 'synthetic-parent-only'
  try {
  const response = await callKnowledgeMcp(search, { dev: true, environment })
  assert.equal(response.status, 'success')
  assert.equal(response.mode, 'local-stdio')
  if (response.status === 'success' && response.tool === 'search_knowledge') assert.deepEqual(response.result.data.items[0]!.node.tags, [])
  for (const input of [
    { tool: 'analyze_impact', arguments: { nodeId: 'SPEC-001', maxDepth: 3 } },
    { tool: 'find_coverage_gaps', arguments: { includeBlocked: true } },
    { tool: 'get_traceability', arguments: { nodeId: 'REQ-001', includeEvidence: true } },
  ]) assert.equal((await callKnowledgeMcp(input, { dev: true, environment })).status, 'success')
  const missing = await callKnowledgeMcp({ tool: 'analyze_impact', arguments: { nodeId: 'MISSING' } }, { dev: true, environment })
  assert.equal(missing.status, 'error')
  if (missing.status === 'error') assert.equal(missing.code, 'NOT_FOUND')
  assert.doesNotMatch(JSON.stringify(missing), /private-path-or-secret/)
  } finally {
    if (previousEntry === undefined) delete process.env.KNOWLEDGE_MCP_ENTRY
    else process.env.KNOWLEDGE_MCP_ENTRY = previousEntry
    if (previousWebhook === undefined) delete process.env.TEAMS_WEBHOOK_URL
    else process.env.TEAMS_WEBHOOK_URL = previousWebhook
  }
})
test('지식 MCP 연결 실패·원시 예외·잘못된 응답은 값·경로를 노출하지 않는다', async () => {
  for (const run of [async () => { throw new Error(entry + ' token=private') }, async () => ({ ok: true, data: {} })]) {
    const response = await callKnowledgeMcp(search, { dev: true, environment, run })
    assert.equal(response.status, 'error')
    assert.doesNotMatch(JSON.stringify(response), /private|knowledge-server\.mjs/)
  }
  const missing = await callKnowledgeMcp(search, { dev: true, environment: { KNOWLEDGE_MCP_ENTRY: resolve('missing-server.js') } })
  assert.equal(missing.status, 'error')
})
test('지식 MCP는 시간 초과 시 연결을 취소하고 재시도하지 않는다', async () => {
  let runs = 0, aborted = false
  const response = await callKnowledgeMcp(search, { dev: true, environment, timeoutMs: 20, run: async (_entry, _request, signal) => {
    runs++
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => { aborted = true; reject(new Error('stopped')) }, { once: true }))
  } })
  assert.equal(response.status, 'error')
  if (response.status === 'error') assert.equal(response.code, 'TIMEOUT')
  assert.equal(runs, 1); assert.equal(aborted, true)
})
test('지식 MCP 응답 크기 상한과 동시 실행 상한을 적용', async () => {
  const tooLarge = await callKnowledgeMcp(search, { dev: true, environment, run: async () => ({ extra: 'x'.repeat(1024 * 1024) }) })
  assert.equal(tooLarge.status, 'error')
  if (tooLarge.status === 'error') assert.equal(tooLarge.code, 'RESPONSE_TOO_LARGE')
  const wait = async (_entry: string, _request: unknown, signal: AbortSignal) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('stopped')), { once: true }))
  const first = callKnowledgeMcp(search, { dev: true, environment, run: wait, timeoutMs: 30 })
  const second = callKnowledgeMcp(search, { dev: true, environment, run: wait, timeoutMs: 30 })
  const busy = await callKnowledgeMcp(search, { dev: true, environment, run: async () => { assert.fail('실행 금지') } })
  assert.equal(busy.status, 'error'); if (busy.status === 'error') assert.equal(busy.code, 'BUSY')
  await Promise.all([first, second])
})


test('정적 미리보기는 원본 응답 계약과 합성 출처를 유지하고 경로를 포함하지 않는다', async () => {
  const raw = readFileSync(new URL('../server/data/knowledge-preview.json', import.meta.url), 'utf8')
  assert.doesNotMatch(raw, /[A-Za-z]:[\\/]|https?:\/\/|[\w.+-]+@[\w.-]+/)
  const snapshot = JSON.parse(raw)
  assert.equal(snapshot.datasetVersion, 'synthetic-v2.0')
  assert.equal(snapshot.nodeCount, 36); assert.equal(snapshot.edgeCount, 48)
  assert.equal(snapshot.provenance.goldenCasesVerified, 17)
  assert.equal(snapshot.cases.length, knowledgeExamples.length)
  for (const example of knowledgeExamples) {
    const { id, label, ...request } = example
    const stored = snapshot.cases.find((item: { id: string }) => item.id === id)
    assert.deepEqual(stored.arguments, request.arguments)
    assert.equal(knowledgeResultSchemas[request.tool].safeParse(stored.result).success, true)
    const response = await callKnowledgeMcp(request, { dev: false, environment: {} })
    assert.equal(response.status, 'success')
    if (response.status === 'success') assert.deepEqual(response.result, stored.result)
    const text = JSON.stringify(response)
    assert.doesNotMatch(text, /[A-Za-z]:[\\/]/)
  }
})

test('미리보기는 임의 ID·필터·페이지·깊이·옵션을 무시하거나 일반 검색으로 대체하지 않는다', async () => {
  for (const input of [
    { tool: 'analyze_impact', arguments: { nodeId: 'FEAT-999', maxDepth: 3 } },
    { tool: 'analyze_impact', arguments: { nodeId: 'FEAT-001', maxDepth: 2 } },
    { tool: 'search_knowledge', arguments: { query: '로그인', limit: 20, offset: 20 } },
    { tool: 'search_knowledge', arguments: { query: '로그인', types: ['Feature'], limit: 20, offset: 0 } },
    { tool: 'find_coverage_gaps', arguments: { includeBlocked: false, limit: 20, offset: 0 } },
    { tool: 'get_traceability', arguments: { nodeId: 'TC-001', maxDepth: 2, includeEvidence: false } },
  ]) {
    const response = await callKnowledgeMcp(input, { dev: false, environment, run: async () => assert.fail('실행 금지') })
    assert.equal(response.status, 'error')
    if (response.status === 'error') assert.equal(response.code, 'UNSUPPORTED_SCENARIO')
  }
  const local = await callKnowledgeMcp(search, { dev: true, environment, run: async () => { throw new Error('synthetic') } })
  assert.equal(local.status, 'error')
  if (local.status === 'error') assert.equal(local.code, 'CONNECTION_FAILED', '로컬 실패를 미리보기로 숨기지 않음')
})
