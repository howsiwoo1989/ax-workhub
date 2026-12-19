import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'
import { batchSchema, datasetHash, type Batch } from './evaluate'
import { datasetVersion, evaluationCases } from './fixtures'
import { instructions, promptHash, promptVersion } from './prompts'
export { promptHash, promptVersion } from './prompts'

export const modelName = 'gpt-4o-mini'
// 공식 모델 문서의 Standard 텍스트 가격. 환율은 실시간 값이 아닌 고정 평가 가정입니다.
export const pricing = { checkedAt: '2026-12-19', inputUsdPerMillion: 0.15, cachedUsdPerMillion: 0.075, outputUsdPerMillion: 0.60,
  source: 'https://developers.openai.com/api/docs/models/gpt-4o-mini', contextTokens: 128000, maxOutputTokens: 512 } as const
// PM-045 재평가 요청: 기존 126회 + 대표 3회 + 새 전체 60회. 예산은 유지합니다.
export const campaignLimits = { calls: 189, budgetKrw: 100 } as const
const positive = z.number().finite().positive()
const nonnegative = z.number().finite().nonnegative()
const usageSchema = z.object({ input_tokens: z.number().int().min(0).max(pricing.contextTokens), output_tokens: z.number().int().min(0).max(pricing.maxOutputTokens),
  input_tokens_details: z.object({ cached_tokens: z.number().int().nonnegative() }).optional() })
const textSchema = z.object({ text: z.string().trim().min(1).max(12000), commentIds: z.array(z.string()).min(1) }).strict()
const callSchema = z.object({ id: z.string(), runId: z.string(), caseId: z.string(), startedAt: z.string().datetime(),
  status: z.enum(['ok', 'error', 'timeout']), errorCode: z.string().nullable(), requestId: z.string().nullable(), actualModel: z.string().nullable(),
  inputTokens: nonnegative.nullable(), cachedInputTokens: nonnegative.nullable(), outputTokens: nonnegative.nullable(),
  costUsd: nonnegative.nullable(), costKrw: nonnegative.nullable(), reservedKrw: positive, latencyMs: nonnegative })
export const executionSchema = z.object({
  receiptId: z.string(), ledgerId: z.string(), stage: z.enum(['dry-run', 'full']), model: z.literal(modelName), promptHash: z.string().regex(/^[a-f0-9]{64}$/),
  datasetHash: z.literal(datasetHash), startedAt: z.string().datetime(), completedAt: z.string().datetime(),
  usdKrw: positive.max(10000), priceCheckedAt: z.literal(pricing.checkedAt), maxCalls: z.number().int().positive().max(60), budgetKrw: positive.max(100),
  calls: z.array(callSchema).max(60), stopReason: z.string().nullable(), dryRunPassed: z.boolean(),
  campaignCalls: nonnegative, campaignAccountedKrw: nonnegative,
}).strict()
export type Execution = z.infer<typeof executionSchema>
const ledgerSchema = z.object({ version: z.literal(1), id: z.string(),
  entries: z.array(z.object({ id: z.string(), reservedKrw: positive, confirmedKrw: nonnegative.nullable() })).max(campaignLimits.calls),
  dryRunReceipts: z.array(z.object({ id: z.string(), hash: z.string() })).max(campaignLimits.calls),
}).strict()
export type Ledger = z.infer<typeof ledgerSchema>
export type LiveOptions = { stage: 'dry-run' | 'full'; samples: number; maxCalls: number; budgetKrw: number; usdKrw: number; timeoutMs: number; ledgerPath: string; dryRunReceipt?: unknown; caseIds?: string[] }
export type LiveArtifact = { batch: Batch; execution: Execution }
type Fetcher = (url: string, init: RequestInit) => Promise<Response>
export const accountedKrw = (ledger: Ledger) => ledger.entries.reduce((total, item) => total + (item.confirmedKrw ?? item.reservedKrw), 0)
const roundUp = (n: number) => Math.ceil(n * 1e6) / 1e6
// 토큰 추정 대신 모델 최대 입력 컨텍스트 전체와 출력 상한의 비용을 예약합니다.
export const maximumRequestKrw = (usdKrw: number) => roundUp((pricing.contextTokens * pricing.inputUsdPerMillion + pricing.maxOutputTokens * pricing.outputUsdPerMillion) / 1e6 * usdKrw)
export function usageCost(input: number, cached: number, output: number, usdKrw: number) {
  if (![input, cached, output].every(value => Number.isInteger(value) && value >= 0) || cached > input || input > pricing.contextTokens || output > pricing.maxOutputTokens) throw Error('INVALID_USAGE')
  const usd = ((input - cached) * pricing.inputUsdPerMillion + cached * pricing.cachedUsdPerMillion + output * pricing.outputUsdPerMillion) / 1e6
  return { usd, krw: roundUp(usd * usdKrw) }
}
const receiptHash = (artifact: LiveArtifact) => createHash('sha256').update(JSON.stringify(artifact)).digest('hex')
export function validateDryRun(raw: unknown, ledger: Ledger, usdKrw: number) {
  const wrapper = z.object({ batch: batchSchema, execution: executionSchema }).parse(raw)
  const { execution, batch } = wrapper
  const age = Date.now() - Date.parse(execution.completedAt)
  if (execution.stage !== 'dry-run' || !execution.dryRunPassed || execution.promptHash !== promptHash || execution.ledgerId !== ledger.id || execution.usdKrw !== usdKrw
    || batch.kind !== 'candidate' || batch.model !== modelName || batch.promptVersion !== promptVersion || age < 0 || age > 86400000
    || !ledger.dryRunReceipts.some(receipt => receipt.id === execution.receiptId && receipt.hash === receiptHash(wrapper))) throw Error('동일 데이터·프롬프트·환산율의 최근 성공 드라이런 결과가 필요합니다.')
  return wrapper
}

export function validateLiveOptions(options: LiveOptions) {
  z.object({ samples: z.number().int().min(1).max(3), maxCalls: z.number().int().min(1).max(options.stage === 'full' ? 60 : 3),
    budgetKrw: positive.max(100), usdKrw: positive.max(10000), timeoutMs: z.number().int().min(100).max(30000) }).parse(options)
  if (options.stage === 'full' && options.maxCalls !== 60) throw Error('전체 평가는 --max-calls 60이 필요합니다.')
  if (options.caseIds) {
    if (options.stage !== 'dry-run' || options.caseIds.length < 1 || options.caseIds.length > 3 || options.caseIds.length > options.maxCalls
      || new Set(options.caseIds).size !== options.caseIds.length || options.caseIds.some(id => !evaluationCases.some(item => item.id === id))) throw Error('대표 검사는 중복 없는 알려진 사례 1~3개와 충분한 호출 상한이 필요합니다.')
  }
}

export async function collectOpenAI(options: LiveOptions, apiKey: string, checkpoint: (artifact: LiveArtifact) => Promise<void>, fetcher: Fetcher = fetch): Promise<LiveArtifact> {
  validateLiveOptions(options)
  if (!apiKey.trim()) throw Error('API 키가 없습니다.')
  const reservation = maximumRequestKrw(options.usdKrw)
  await mkdir(dirname(options.ledgerPath), { recursive: true })
  let lock
  try { lock = await open(`${options.ledgerPath}.lock`, 'wx') } catch { throw Error('평가 예산 잠금을 얻지 못했습니다. 동시 실행·남은 잠금을 확인하세요.') }
  try {
    let ledger: Ledger
    try { ledger = ledgerSchema.parse(JSON.parse(await readFile(options.ledgerPath, 'utf8'))) }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw Error('예산 원장이 올바르지 않습니다. 유료 호출을 중단합니다.')
      ledger = { version: 1, id: randomUUID(), entries: [], dryRunReceipts: [] }
    }
    if (options.stage === 'full') validateDryRun(options.dryRunReceipt, ledger, options.usdKrw)
    const count = options.stage === 'full' ? 60 : options.caseIds?.length ?? Math.min(options.samples, options.maxCalls)
    if (ledger.entries.length + count > campaignLimits.calls) throw Error(`누적 호출 상한 ${campaignLimits.calls}회를 넘길 수 있어 시작하지 않습니다.`)
    const startAccounted = accountedKrw(ledger)
    if (reservation > options.budgetKrw || startAccounted + reservation > campaignLimits.budgetKrw) throw Error('다음 요청의 최대 비용을 예약할 예산이 부족합니다.')
    const saveLedger = async () => { await writeFile(`${options.ledgerPath}.tmp`, JSON.stringify(ledger, null, 2) + '\n'); await rename(`${options.ledgerPath}.tmp`, options.ledgerPath) }
    const batch: Batch = { datasetVersion, datasetHash, kind: 'candidate', model: modelName, promptVersion,
      pricingBasis: `${pricing.source}; ${pricing.checkedAt}; Standard USD/1M input=${pricing.inputUsdPerMillion}, cached=${pricing.cachedUsdPerMillion}, output=${pricing.outputUsdPerMillion}; USD/KRW=${options.usdKrw} 고정 평가 가정; usage 기반, 자동 재시도 없음`, runs: [] }
    const execution: Execution = { receiptId: randomUUID(), ledgerId: ledger.id, stage: options.stage, model: modelName, promptHash, datasetHash,
      startedAt: new Date().toISOString(), completedAt: new Date().toISOString(), usdKrw: options.usdKrw, priceCheckedAt: pricing.checkedAt,
      maxCalls: options.maxCalls, budgetKrw: options.budgetKrw, calls: [], stopReason: null, dryRunPassed: false,
      campaignCalls: ledger.entries.length, campaignAccountedKrw: startAccounted }
    const snapshot = () => {
      execution.completedAt = new Date().toISOString(); execution.campaignCalls = ledger.entries.length; execution.campaignAccountedKrw = accountedKrw(ledger)
      return { batch: batchSchema.parse(batch), execution: executionSchema.parse(execution) }
    }
    batch.runs.push({ id: `${execution.receiptId}-run-1`, results: [] })
    await checkpoint(snapshot())
    for (let i = 0; i < count; i++) {
      if (execution.calls.length >= options.maxCalls || ledger.entries.length >= campaignLimits.calls
        || accountedKrw(ledger) - startAccounted + reservation > options.budgetKrw || accountedKrw(ledger) + reservation > campaignLimits.budgetKrw) {
        execution.stopReason = 'CALL_OR_BUDGET_LIMIT'; break
      }
      const item = options.stage === 'full' ? evaluationCases[i % 20]!
        : evaluationCases.find(item => item.id === (options.caseIds ?? ['SYN-001', 'SYN-003', 'SYN-017'])[i])!
      const runIndex = options.stage === 'full' ? Math.floor(i / 20) : 0
      if (!batch.runs[runIndex]) batch.runs.push({ id: `${execution.receiptId}-run-${runIndex + 1}`, results: [] })
      const run = batch.runs[runIndex]!
      const entry = { id: randomUUID(), reservedKrw: reservation, confirmedKrw: null as number | null }
      ledger.entries.push(entry)
      // HTTP 요청 전에 예약을 디스크에 확정해 재실행·중단 시 중복 비용을 제한합니다.
      await saveLedger()
      const call: z.infer<typeof callSchema> = { id: entry.id, runId: run.id, caseId: item.id, startedAt: new Date().toISOString(), status: 'error', errorCode: null,
        requestId: null, actualModel: null, inputTokens: null, cachedInputTokens: null, outputTokens: null, costUsd: null, costKrw: null, reservedKrw: reservation, latencyMs: 0 }
      let text = '', commentIds: string[] = []
      const started = performance.now(), controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), options.timeoutMs)
      try {
        const response = await fetcher('https://api.openai.com/v1/responses', { method: 'POST', signal: controller.signal, redirect: 'error', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: modelName, store: false, service_tier: 'default', temperature: 0, max_output_tokens: pricing.maxOutputTokens,
            input: [{ role: 'system', content: instructions }, { role: 'user', content: JSON.stringify({ id: item.id, comments: item.comments }) }],
            text: { format: { type: 'json_schema', name: 'comment_summary', strict: true, schema: { type: 'object', properties: { text: { type: 'string' }, commentIds: { type: 'array', items: { type: 'string' } } }, required: ['text', 'commentIds'], additionalProperties: false } } } }) })
        call.requestId = response.headers.get('x-request-id')
        if (!response.ok) throw Error(`HTTP_${response.status}`)
        const envelope = z.object({ model: z.string(), status: z.string(), service_tier: z.string().optional(), usage: usageSchema,
          output: z.array(z.object({ type: z.string(), content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional() })) }).parse(await response.json())
        call.actualModel = envelope.model
        if (!['gpt-4o-mini', 'gpt-4o-mini-2024-07-18'].includes(envelope.model) || (envelope.service_tier && envelope.service_tier !== 'default')) throw Error('MODEL_OR_TIER_MISMATCH')
        const usage = envelope.usage, cached = usage.input_tokens_details?.cached_tokens ?? 0
        const cost = usageCost(usage.input_tokens, cached, usage.output_tokens, options.usdKrw)
        call.inputTokens = usage.input_tokens; call.cachedInputTokens = cached; call.outputTokens = usage.output_tokens
        call.costUsd = cost.usd; call.costKrw = cost.krw; entry.confirmedKrw = cost.krw
        if (cost.krw > reservation) throw Error('USAGE_EXCEEDS_RESERVATION')
        if (envelope.status !== 'completed') throw Error('INCOMPLETE_RESPONSE')
        const content = envelope.output.filter(output => output.type === 'message').flatMap(output => output.content ?? [])
        if (content.some(value => value.type === 'refusal')) throw Error('MODEL_REFUSAL')
        const parsed = textSchema.parse(JSON.parse(content.filter(value => value.type === 'output_text').map(value => value.text ?? '').join('')))
        if (new Set(parsed.commentIds).size !== parsed.commentIds.length || parsed.commentIds.some(id => !item.comments.some(comment => comment.id === id))) throw Error('INVALID_CITATION')
        text = parsed.text; commentIds = parsed.commentIds; call.status = 'ok'
      } catch (error) {
        // 키·외부 오류 본문·임의 예외 메시지는 산출물이나 로그에 쓰지 않습니다.
        const code = error instanceof Error ? error.message : ''
        call.status = controller.signal.aborted || (error instanceof Error && error.name === 'AbortError') ? 'timeout' : 'error'
        call.errorCode = call.status === 'timeout' ? 'TIMEOUT' : /^(HTTP_\d{3}|INVALID_CITATION|INCOMPLETE_RESPONSE|MODEL_REFUSAL|MODEL_OR_TIER_MISMATCH|USAGE_EXCEEDS_RESERVATION)$/.test(code) ? code : 'RESPONSE_OR_NETWORK_ERROR'
      } finally { clearTimeout(timer) }
      call.latencyMs = performance.now() - started
      run.results.push({ caseId: item.id, status: call.status, text, commentIds, latencyMs: call.latencyMs, costKrw: call.costKrw })
      execution.calls.push(call)
      await saveLedger()
      await checkpoint(snapshot())
      if (call.status !== 'ok') { execution.stopReason = call.errorCode; break }
    }
    execution.dryRunPassed = options.stage === 'dry-run' && execution.calls.length === count && !execution.stopReason
      && execution.calls.every(call => call.status === 'ok' && call.costKrw !== null && call.costKrw <= 20 && call.latencyMs <= 10000)
      && execution.calls.reduce((total, call) => total + (call.costKrw ?? 0), 0) / count <= 10
    const artifact = snapshot()
    if (execution.dryRunPassed) { ledger.dryRunReceipts.push({ id: execution.receiptId, hash: receiptHash(artifact) }); await saveLedger() }
    await checkpoint(artifact)
    return artifact
  } finally { await lock.close(); await unlink(`${options.ledgerPath}.lock`) }
}
