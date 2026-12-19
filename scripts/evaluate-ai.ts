import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { batchSchema, createBaseline, evaluateBatch, outputHash } from './ai-evaluation/evaluate'
import { datasetVersion, evaluationCases } from './ai-evaluation/fixtures'

async function main() {
  const args = process.argv.slice(2)
  const allowed = new Set(['--baseline', '--input', '--reviews', '--out'])
  const options = new Map<string, string>()
  let baseline = false
  for (let i = 0; i < args.length; i++) {
    const key = args[i]!
    if (!allowed.has(key) || options.has(key) || (key === '--baseline' && baseline)) throw Error(`인자를 확인하세요: ${key}`)
    if (key === '--baseline') baseline = true
    else { const value = args[++i]; if (!value || value.startsWith('--')) throw Error(`${key} 값이 필요합니다.`); options.set(key, value) }
  }
  if (baseline === options.has('--input')) throw Error('--baseline 또는 --input 중 하나를 지정하세요.')
  if (baseline && options.has('--reviews')) throw Error('기준선 생성에는 리뷰를 적용하지 않습니다.')
  const read = async (path: string) => JSON.parse(await readFile(path, 'utf8')) as unknown
  const start = performance.now()
  const batch = baseline ? createBaseline() : batchSchema.parse(await read(options.get('--input')!))
  const elapsed = performance.now() - start
  const reviews = options.has('--reviews') ? await read(options.get('--reviews')!) : []
  const result = evaluateBatch(batch, reviews)
  const reviewTemplate = batch.runs.flatMap(run => run.results.map(output => ({
    runId: run.id, caseId: output.caseId, outputHash: outputHash(output), reviewer: null, reviewedAt: null,
    preservedFactIds: null, unsupportedClaims: null, criticalContradictions: null, inventedEntities: null,
    instructionViolations: null, usableWithoutEdits: null, baselineTotalSeconds: null, candidateTotalSeconds: null,
    timingProtocol: null, notes: '',
  })))
  const destination = resolve(options.get('--out') ?? 'test-results/ai-evaluation.json')
  // 입력 파일을 실수로 덮어쓰지 않도록 합니다.
  if (['--input', '--reviews'].some(key => options.has(key) && resolve(options.get(key)!) === destination)) throw Error('입력 파일을 출력 경로로 지정할 수 없습니다.')
  await mkdir(dirname(destination), { recursive: true })
  await writeFile(destination, JSON.stringify({ generatedAt: new Date().toISOString(), datasetVersion, runnerElapsedMs: elapsed,
    result, batch, reviewTemplate, modelInput: evaluationCases.map(({ id, comments }) => ({ id, comments })), rubric: evaluationCases }, null, 2) + '\n')
  console.log(JSON.stringify({ decision: result.decision, cases: result.metrics.total, reviewed: result.metrics.reviewedCount, output: destination }))
  if (result.decision === 'NO_GO' || result.decision === 'HOLD') process.exitCode = 2
}
main().catch(error => { console.error(error instanceof Error ? error.message : '평가 실행 실패'); process.exitCode = 1 })
