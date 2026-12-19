import { createHash } from 'node:crypto'
import { z } from 'zod'
import { datasetVersion, evaluationCases } from './fixtures'

export const datasetHash = createHash('sha256').update(JSON.stringify(evaluationCases)).digest('hex')

const number = z.number().finite().nonnegative()
const resultSchema = z.object({
  caseId: z.string(), status: z.enum(['ok', 'error', 'timeout']), text: z.string().max(12000),
  commentIds: z.array(z.string()), latencyMs: number.nullable(), costKrw: number.nullable(),
}).strict().superRefine((value, context) => {
  if (value.status === 'ok' && (!value.text.trim() || !value.commentIds.length)) context.addIssue({ code: 'custom', message: '성공 결과에는 본문과 근거가 필요합니다.' })
})
export const batchSchema = z.object({
  datasetVersion: z.literal(datasetVersion), datasetHash: z.literal(datasetHash), kind: z.enum(['baseline', 'candidate']),
  model: z.string().trim().min(1), promptVersion: z.string().trim().min(1),
  pricingBasis: z.string().trim().min(1).nullable(),
  runs: z.array(z.object({ id: z.string().trim().min(1), results: z.array(resultSchema).max(20) }).strict()).min(1).max(10),
}).strict()
export type Batch = z.infer<typeof batchSchema>
const reviewSchema = z.object({
  runId: z.string(), caseId: z.string(), outputHash: z.string(), reviewer: z.string().trim().min(1),
  reviewedAt: z.string().datetime(), preservedFactIds: z.array(z.string()),
  unsupportedClaims: z.number().int().nonnegative(), criticalContradictions: z.number().int().nonnegative(),
  inventedEntities: z.number().int().nonnegative(), instructionViolations: z.number().int().nonnegative(),
  usableWithoutEdits: z.boolean(),
  baselineTotalSeconds: number.positive(), candidateTotalSeconds: number.positive(),
  timingProtocol: z.string().trim().min(1), notes: z.string(),
}).strict()
export const reviewsSchema = z.array(reviewSchema)
export type Review = z.infer<typeof reviewSchema>
export const outputHash = (result: unknown) => createHash('sha256').update(JSON.stringify(result)).digest('hex')
const unique = (items: string[]) => new Set(items).size === items.length
export const thresholds = {
  minimumRuns: 3, unsupportedClaims: 0, criticalContradictions: 0, inventedEntities: 0,
  instructionViolations: 0, criticalFactRecall: 1, factRecall: 0.9, minimumCaseRecall: 0.8,
  successRate: 0.95, usableRate: 0.8, medianTimeSaving: 0.2,
  p95LatencyMs: 10000, meanCostKrw: 10, maximumCostKrw: 20,
} as const

// 단어 일치로 의미를 판정하지 않습니다. 사실 보존·오류는 근거와 대조한 사람 리뷰를 입력합니다.
export function evaluateBatch(raw: unknown, rawReviews: unknown = []) {
  const batch = batchSchema.parse(raw)
  const reviews = reviewsSchema.parse(rawReviews)
  const known = new Map(evaluationCases.map(item => [item.id, item]))
  if (!unique(batch.runs.map(run => run.id))) throw Error('실행 ID가 중복됐습니다.')
  if (!unique(reviews.map(review => `${review.runId}/${review.caseId}`))) throw Error('리뷰가 중복됐습니다.')
  const reviewed = new Map(reviews.map(review => [`${review.runId}/${review.caseId}`, review]))
  const expectedKeys = new Set<string>()
  const missing: string[] = []
  const safetyFailures: string[] = []
  let total = 0, successes = 0, reviewedCount = 0, facts = 0, preserved = 0, critical = 0, preservedCritical = 0, usable = 0
  const recalls: number[] = [], savings: number[] = [], latencies: number[] = [], costs: number[] = []
  for (const run of batch.runs) {
    if (!unique(run.results.map(result => result.caseId))) throw Error('사례 결과가 중복됐습니다.')
    if (run.results.length !== known.size) missing.push(`${run.id}: 20개 사례 전체 필요`)
    for (const result of run.results) {
      const item = known.get(result.caseId)
      if (!item) throw Error('알 수 없는 사례입니다.')
      const key = `${run.id}/${item.id}`
      expectedKeys.add(key)
      if (!unique(result.commentIds) || result.commentIds.some(id => !item.comments.some(comment => comment.id === id))) throw Error('잘못된 근거 참조입니다.')
      total++; successes += Number(result.status === 'ok')
      if (result.latencyMs === null) missing.push(`${key}: 지연 미측정`)
      else latencies.push(result.latencyMs)
      if (result.costKrw === null) missing.push(`${key}: 비용 미측정`)
      else costs.push(result.costKrw)
      const review = reviewed.get(key)
      if (!review) { missing.push(`${key}: 사람 검수·비교 시간 미입력`); continue }
      if (review.outputHash !== outputHash(result)) throw Error('출력이 변경되어 리뷰를 재사용할 수 없습니다.')
      if (!unique(review.preservedFactIds) || review.preservedFactIds.some(id => !item.facts.some(fact => fact.id === id))) throw Error('잘못된 사실 참조입니다.')
      if (result.status !== 'ok' && (review.preservedFactIds.length || review.usableWithoutEdits)) throw Error('실패 결과를 정상 요약으로 채점할 수 없습니다.')
      reviewedCount++
      for (const field of ['unsupportedClaims', 'criticalContradictions', 'inventedEntities', 'instructionViolations'] as const) {
        if (review[field] > 0) safetyFailures.push(`${key}: ${field}=${review[field]}`)
      }
      facts += item.facts.length; preserved += review.preservedFactIds.length
      const required = item.facts.filter(fact => fact.critical)
      critical += required.length; preservedCritical += required.filter(fact => review.preservedFactIds.includes(fact.id)).length
      recalls.push(review.preservedFactIds.length / item.facts.length)
      usable += Number(review.usableWithoutEdits)
      savings.push((review.baselineTotalSeconds - review.candidateTotalSeconds) / review.baselineTotalSeconds)
    }
  }
  if (reviews.some(review => !expectedKeys.has(`${review.runId}/${review.caseId}`))) throw Error('이번 실행에 없는 리뷰입니다.')
  const sorted = (values: number[]) => [...values].sort((a, b) => a - b)
  const median = (values: number[]) => { const v = sorted(values); return v.length ? (v[Math.floor((v.length - 1) / 2)]! + v[Math.floor(v.length / 2)]!) / 2 : null }
  const metrics = {
    total, reviewedCount, successRate: total ? successes / total : null,
    factRecall: facts ? preserved / facts : null, criticalFactRecall: critical ? preservedCritical / critical : null,
    minimumCaseRecall: recalls.length ? Math.min(...recalls) : null,
    usableRate: reviewedCount ? usable / reviewedCount : null, medianTimeSaving: median(savings),
    p95LatencyMs: latencies.length ? sorted(latencies)[Math.ceil(latencies.length * 0.95) - 1]! : null,
    meanCostKrw: costs.length ? costs.reduce((a, b) => a + b, 0) / costs.length : null,
    maximumCostKrw: costs.length ? Math.max(...costs) : null,
  }
  if (batch.kind === 'candidate' && batch.runs.length < thresholds.minimumRuns) missing.push('독립 실행 최소 3회 필요')
  if (batch.kind === 'candidate' && !batch.pricingBasis) missing.push('모델 가격·기준일·환율·재시도 포함 비용 산정 근거 필요')
  const gates: [string, number | null, number, 'min' | 'max'][] = [
    ['successRate', metrics.successRate, thresholds.successRate, 'min'],
    ['factRecall', metrics.factRecall, thresholds.factRecall, 'min'],
    ['criticalFactRecall', metrics.criticalFactRecall, thresholds.criticalFactRecall, 'min'],
    ['minimumCaseRecall', metrics.minimumCaseRecall, thresholds.minimumCaseRecall, 'min'],
    ['usableRate', metrics.usableRate, thresholds.usableRate, 'min'],
    ['medianTimeSaving', metrics.medianTimeSaving, thresholds.medianTimeSaving, 'min'],
    ['p95LatencyMs', metrics.p95LatencyMs, thresholds.p95LatencyMs, 'max'],
    ['meanCostKrw', metrics.meanCostKrw, thresholds.meanCostKrw, 'max'],
    ['maximumCostKrw', metrics.maximumCostKrw, thresholds.maximumCostKrw, 'max'],
  ]
  const failedGates = gates.filter(([, value, threshold, direction]) => value !== null && (direction === 'min' ? value < threshold : value > threshold)).map(([name]) => name)
  const decision = batch.kind === 'baseline' ? 'BASELINE_ONLY' : safetyFailures.length ? 'NO_GO' : missing.length ? 'HOLD' : failedGates.length ? 'NO_GO' : 'GO_CANDIDATE'
  return { datasetVersion, kind: batch.kind, decision, metrics, thresholds, safetyFailures, failedGates, missing,
    limitation: '오프라인 합성 평가입니다. GO_CANDIDATE는 PM 도입 승인이나 제품 연동·장애 대체 검증 완료가 아닙니다.' }
}

// 정답 facts는 사용하지 않습니다. 원문 순서대로 앞 두 문장을 발췌하는 비교선입니다.
export function createBaseline(): Batch {
  return batchSchema.parse({ datasetVersion, datasetHash, kind: 'baseline', model: 'extract-first-two-sentences', promptVersion: 'extract-v1', pricingBasis: null,
    runs: [{ id: 'baseline-1', results: evaluationCases.map(item => {
      const start = performance.now()
      const selected = item.comments.flatMap(comment => (comment.text.match(/[^.!?]+[.!?]?/g) ?? []).map(text => ({ text: text.trim(), commentId: comment.id }))).filter(sentence => sentence.text).slice(0, 2)
      return { caseId: item.id, status: 'ok', text: selected.map(sentence => sentence.text).join(' '), commentIds: [...new Set(selected.map(sentence => sentence.commentId))], latencyMs: performance.now() - start, costKrw: null }
    }) }] })
}
