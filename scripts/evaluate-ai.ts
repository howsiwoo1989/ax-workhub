import { readFile, mkdir, writeFile, open, realpath } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { batchSchema, createBaseline, evaluateBatch, outputHash, type Batch } from './ai-evaluation/evaluate'
import { datasetVersion, evaluationCases } from './ai-evaluation/fixtures'
import { loadEvaluationKey } from './ai-evaluation/env'
import { collectOpenAI, executionSchema, modelName, type Execution } from './ai-evaluation/openai'
import { comparisonMarkdown, updateMetrics } from './ai-evaluation/comparison'

async function main() {
  const args = process.argv.slice(2)
  const flags = new Set(['--baseline', '--full', '--write-metrics'])
  const values = new Set(['--input', '--reviews', '--out', '--model', '--samples', '--max-calls', '--budget-krw', '--usd-krw', '--timeout-ms', '--dry-run-result', '--cases'])
  const options = new Map<string, string>()
  for (let i = 0; i < args.length; i++) {
    const key = args[i]!
    if ((!flags.has(key) && !values.has(key)) || options.has(key)) throw Error('알 수 없거나 중복된 실행 옵션입니다.')
    if (flags.has(key)) options.set(key, 'true')
    else { const value = args[++i]; if (!value || value.startsWith('--')) throw Error('실행 옵션 값이 필요합니다.'); options.set(key, value) }
  }
  const baselineOnly = options.has('--baseline') || (!options.has('--model') && !options.has('--input'))
  if (!baselineOnly && options.has('--model') && options.get('--model') !== modelName) throw Error('실제 호출은 gpt-4o-mini만 지원합니다. 자동 모델 대체는 하지 않습니다.')
  if (options.has('--input') && (options.has('--model') || options.has('--baseline'))) throw Error('--input은 --model/--baseline과 함께 사용할 수 없습니다.')
  if (options.has('--reviews') && !options.has('--input')) throw Error('리뷰 적용은 --input 재평가에서 수행하세요.')
  if (options.has('--full') && !options.has('--model') && !options.has('--baseline')) throw Error('--full에는 --model이 필요합니다.')
  const read = async (path: string) => JSON.parse(await readFile(path, 'utf8')) as unknown
  const start = performance.now()
  let execution: Execution | undefined
  let reason: string | undefined
  let batch: Batch
  // baseline 경로에서는 .env.local을 읽지도 않고 키가 있어도 유료 호출하지 않습니다.
  const apiKey = !baselineOnly && options.has('--model') ? await loadEvaluationKey() : ''
  const requestedLive = !baselineOnly && options.has('--model')
  const live = requestedLive && Boolean(apiKey)
  const destination = resolve(options.get('--out') ?? (requestedLive ? `test-results/ai-live-${Date.now()}-${randomUUID()}.json` : 'test-results/ai-evaluation.json'))
  if (!destination.toLowerCase().endsWith('.json')) throw Error('평가 출력은 .json 파일이어야 합니다.')
  const protectedPaths = ['--input', '--reviews', '--dry-run-result'].filter(key => options.has(key)).map(key => resolve(options.get(key)!))
  const canonical = async (path: string) => {
    try { const actual = await realpath(path); return process.platform === 'win32' ? actual.toLowerCase() : actual }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; return process.platform === 'win32' ? path.toLowerCase() : path }
  }
  const outputPath = await canonical(destination)
  if ((await Promise.all(protectedPaths.map(canonical))).includes(outputPath)) throw Error('입력 파일을 출력 경로로 지정할 수 없습니다.')
  await mkdir(dirname(destination), { recursive: true })
  if (requestedLive) {
    // 키 없는 대체에서도 기존 유료 평가 결과를 덮어쓰지 않습니다.
    const file = await open(destination, 'wx'); await file.close()
  }
  if (live) {
    const stage = options.has('--full') ? 'full' : 'dry-run'
    const numeric = (key: string, fallback: number) => options.has(key) ? Number(options.get(key)) : fallback
    const artifact = await collectOpenAI({ stage, samples: numeric('--samples', 2), maxCalls: numeric('--max-calls', stage === 'full' ? 60 : 2),
      budgetKrw: numeric('--budget-krw', 100), usdKrw: numeric('--usd-krw', 1500), timeoutMs: numeric('--timeout-ms', 20000),
      ledgerPath: resolve('.cache/ai-evaluation/budget-v1.json'), dryRunReceipt: options.has('--dry-run-result') ? await read(options.get('--dry-run-result')!) : undefined,
      caseIds: options.has('--cases') ? options.get('--cases')!.split(',').map(id => id.trim()) : undefined }, apiKey,
    async partial => { await writeFile(destination, JSON.stringify({ datasetVersion, state: 'collecting', ...partial }, null, 2) + '\n') })
    batch = artifact.batch; execution = artifact.execution
    reason = stage === 'dry-run' ? execution.dryRunPassed ? '호출·비용 드라이런 통과. 전체 60건과 사람 검수는 미실행입니다.' : '드라이런 미통과. 전체 실행을 허용하지 않습니다.' : '전체 평가 수집 결과입니다. 사람 검수 전에는 Hold입니다.'
  } else if (options.has('--input')) {
    const input = await read(options.get('--input')!)
    if (input && typeof input === 'object' && 'batch' in input) {
      batch = batchSchema.parse(input.batch)
      if ('execution' in input && input.execution) execution = executionSchema.parse(input.execution)
    } else batch = batchSchema.parse(input)
  }
  else { batch = createBaseline(); reason = options.has('--model') && !baselineOnly ? 'OPENAI_API_KEY 없음: 유료 호출 없이 기준선으로 대체했습니다. LLM 품질·비용은 미측정입니다.' : '발췌 기준선만 생성했습니다. 유료 호출은 없습니다.' }
  const reviews = options.has('--reviews') ? await read(options.get('--reviews')!) : []
  const result = evaluateBatch(batch, reviews)
  const reviewTemplate = batch.runs.flatMap(run => run.results.map(output => ({ runId: run.id, caseId: output.caseId, outputHash: outputHash(output), reviewer: null, reviewedAt: null,
    preservedFactIds: null, unsupportedClaims: null, criticalContradictions: null, inventedEntities: null, instructionViolations: null, usableWithoutEdits: null,
    baselineTotalSeconds: null, candidateTotalSeconds: null, timingProtocol: null, notes: '' })))
  const comparison = comparisonMarkdown(batch, result, execution, reason)
  await writeFile(destination, JSON.stringify({ generatedAt: new Date().toISOString(), datasetVersion, runnerElapsedMs: performance.now() - start, reason,
    result, adoptionDecision: batch.kind === 'baseline' ? 'HOLD' : result.decision, batch, execution, reviewTemplate, comparisonMarkdown: comparison,
    modelInput: evaluationCases.map(({ id, comments }) => ({ id, comments })), rubric: evaluationCases }, null, 2) + '\n')
  if (options.has('--model') || options.has('--write-metrics')) await updateMetrics(comparison)
  console.log(JSON.stringify({ decision: result.decision, adoptionDecision: batch.kind === 'baseline' ? 'HOLD' : result.decision, stage: execution?.stage ?? 'offline', dryRunPassed: execution?.dryRunPassed ?? null,
    calls: execution?.calls.length ?? 0, cases: result.metrics.total, reviewed: result.metrics.reviewedCount, output: destination, reason }))
  if (result.decision === 'NO_GO' || result.decision === 'HOLD') process.exitCode = 2
}
main().catch(() => { console.error('평가 실행을 중단했습니다. 실행 옵션·출력 경로·예산 원장·성공한 드라이런 결과를 확인하세요. 키와 외부 오류 본문은 출력하지 않습니다.'); process.exitCode = 1 })
