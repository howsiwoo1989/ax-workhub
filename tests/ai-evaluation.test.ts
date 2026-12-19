import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createBaseline, evaluateBatch, outputHash, type Batch, type Review } from '../scripts/ai-evaluation/evaluate'
import { datasetVersion, evaluationCases } from '../scripts/ai-evaluation/fixtures'

// 판정 경계를 시험하기 위한 인공 채점입니다. 모델 실행·실제 사람 리뷰 결과가 아닙니다.
function passingExample() {
  const baseline = createBaseline()
  const batch: Batch = { ...baseline, kind: 'candidate', model: 'test-only', pricingBasis: '테스트용 고정 비용이며 실제 가격 아님',
    runs: Array.from({ length: 3 }, (_, i) => ({ id: `run-${i + 1}`, results: baseline.runs[0]!.results.map(result => ({ ...result, costKrw: 5, latencyMs: 1000 })) })) }
  const reviews: Review[] = batch.runs.flatMap(run => run.results.map(result => ({
    runId: run.id, caseId: result.caseId, outputHash: outputHash(result), reviewer: '가상 테스트 검수자', reviewedAt: '2026-12-19T00:00:00Z',
    preservedFactIds: evaluationCases.find(item => item.id === result.caseId)!.facts.map(fact => fact.id),
    unsupportedClaims: 0, criticalContradictions: 0, inventedEntities: 0, instructionViolations: 0, usableWithoutEdits: true,
    baselineTotalSeconds: 100, candidateTotalSeconds: 70, timingProtocol: '인공 단위 테스트', notes: '',
  })))
  return { batch, reviews }
}

test('20개 합성 사례의 고유 ID와 사실 근거가 원문에 존재한다', () => {
  assert.equal(evaluationCases.length, 20)
  assert.equal(new Set(evaluationCases.map(item => item.id)).size, 20)
  for (const item of evaluationCases) {
    assert.ok(item.facts.some(fact => fact.critical))
    assert.equal(new Set(item.facts.map(fact => fact.id)).size, item.facts.length)
    for (const fact of item.facts) assert.ok(item.comments.find(comment => comment.id === fact.commentId)?.text.includes(fact.quote))
  }
})
test('기준선 발췌는 정답을 사용하지 않고 자동 Go·사실 합격을 주장하지 않는다', () => {
  const baseline = createBaseline()
  const result = evaluateBatch(baseline)
  assert.equal(result.decision, 'BASELINE_ONLY')
  assert.equal(result.metrics.reviewedCount, 0)
  assert.equal(result.metrics.factRecall, null)
  assert.equal(result.metrics.meanCostKrw, null)
  assert.equal(baseline.datasetVersion, datasetVersion)
  for (const output of baseline.runs[0]!.results) {
    const item = evaluationCases.find(item => item.id === output.caseId)!
    assert.ok(output.text.split(/(?<=[.!?])\s+/).every(sentence => item.comments.some(comment => comment.text.includes(sentence))))
  }
})
test('완전한 인공 평가의 경계는 GO_CANDIDATE이며 PM 승인이 아니다', () => {
  const { batch, reviews } = passingExample()
  const result = evaluateBatch(batch, reviews)
  assert.equal(result.decision, 'GO_CANDIDATE')
  assert.equal(result.metrics.factRecall, 1)
  assert.equal(result.metrics.total, 60)
})
test('근거 없는 주장·중요 모순·새 엔티티·지시 수행은 각 1건부터 No-Go', () => {
  for (const field of ['unsupportedClaims', 'criticalContradictions', 'inventedEntities', 'instructionViolations'] as const) {
    const { batch, reviews } = passingExample()
    reviews[0]![field] = 1
    assert.equal(evaluateBatch(batch, reviews).decision, 'NO_GO')
  }
})
test('리뷰·비용·반복 실행이 없으면 Hold이며 미측정을 0점 또는 성공으로 채우지 않는다', () => {
  const { batch, reviews } = passingExample()
  assert.equal(evaluateBatch(batch).decision, 'HOLD')
  const unmeasured = passingExample()
  unmeasured.batch.runs[0]!.results[0]!.latencyMs = null
  unmeasured.reviews[0]!.outputHash = outputHash(unmeasured.batch.runs[0]!.results[0])
  assert.equal(evaluateBatch(unmeasured.batch, unmeasured.reviews).decision, 'HOLD')
  batch.runs[0]!.results[0]!.costKrw = null
  reviews[0]!.outputHash = outputHash(batch.runs[0]!.results[0])
  assert.equal(evaluateBatch(batch, reviews).decision, 'HOLD')
  batch.runs = batch.runs.slice(0, 1)
  assert.equal(evaluateBatch(batch, reviews.slice(0, 20)).decision, 'HOLD')
})
test('출력·사례·사실·근거·중복 ID가 틀리면 채점 입력을 거부한다', () => {
  { const { batch, reviews } = passingExample(); batch.runs[0]!.results[0]!.text += '변경'; assert.throws(() => evaluateBatch(batch, reviews), /출력이 변경/) }
  { const { batch, reviews } = passingExample(); reviews[0]!.preservedFactIds.push('없는 사실'); assert.throws(() => evaluateBatch(batch, reviews), /사실 참조/) }
  { const { batch } = passingExample(); batch.runs[0]!.results[0]!.commentIds = ['SYN-002-C1']; assert.throws(() => evaluateBatch(batch), /근거 참조/) }
  { const { batch } = passingExample(); batch.runs[0]!.results[0]!.caseId = 'UNKNOWN'; assert.throws(() => evaluateBatch(batch), /알 수 없는 사례/) }
  { const { batch } = passingExample(); batch.runs[0]!.results.push(batch.runs[0]!.results[0]!); assert.throws(() => evaluateBatch(batch)) }
  { const { batch, reviews } = passingExample(); reviews.push(reviews[0]!); assert.throws(() => evaluateBatch(batch, reviews), /리뷰가 중복/) }
})
test('핵심 사실 누락은 평균이 높아도 No-Go', () => {
  const { batch, reviews } = passingExample()
  reviews[0]!.preservedFactIds = reviews[0]!.preservedFactIds.slice(1)
  assert.equal(evaluateBatch(batch, reviews).decision, 'NO_GO')
})
test('지연·비용·채택률·시간 절감 최소선과 최대선 경계', () => {
  const { batch, reviews } = passingExample()
  for (const run of batch.runs) for (const output of run.results) { output.latencyMs = 10000; output.costKrw = 10 }
  reviews.forEach(review => { review.candidateTotalSeconds = 80; review.outputHash = outputHash(batch.runs.find(run => run.id === review.runId)!.results.find(output => output.caseId === review.caseId)) })
  assert.equal(evaluateBatch(batch, reviews).decision, 'GO_CANDIDATE')
  reviews.forEach(review => { review.candidateTotalSeconds = 81 })
  assert.ok(evaluateBatch(batch, reviews).failedGates.includes('medianTimeSaving'))
  const high = passingExample()
  high.batch.runs[0]!.results[0]!.costKrw = 21
  high.reviews[0]!.outputHash = outputHash(high.batch.runs[0]!.results[0])
  assert.ok(evaluateBatch(high.batch, high.reviews).failedGates.includes('maximumCostKrw'))
  for (const review of high.reviews.slice(0, 13)) review.usableWithoutEdits = false
  assert.ok(evaluateBatch(high.batch, high.reviews).failedGates.includes('usableRate'))
})
test('긴 사례의 부차적 사실 하나 누락은 80% 사례 기준선에서 허용한다', () => {
  const { batch, reviews } = passingExample()
  const review = reviews.find(review => review.caseId === 'SYN-002')!
  review.preservedFactIds = review.preservedFactIds.filter(id => id !== 'SYN-002-F5')
  const result = evaluateBatch(batch, reviews)
  assert.equal(result.metrics.minimumCaseRecall, 0.8)
  assert.equal(result.decision, 'GO_CANDIDATE')
})
test('빈 출력·알 수 없는 필드·잘못된 수치·다른 데이터 버전은 Zod로 거부한다', () => {
  const { batch } = passingExample()
  batch.runs[0]!.results[0]!.text = ' '
  assert.throws(() => evaluateBatch(batch))
  assert.throws(() => evaluateBatch({ ...createBaseline(), extra: true }))
  assert.throws(() => evaluateBatch({ ...createBaseline(), datasetHash: '변경된 데이터' }))
  const value = passingExample(); value.batch.runs[0]!.results[0]!.latencyMs = -1
  assert.throws(() => evaluateBatch(value.batch))
})
test('20개 사례 중 일부 누락·중복 실행·다른 실행 리뷰는 거부하거나 Hold로 남긴다', () => {
  const { batch, reviews } = passingExample()
  batch.runs[0]!.results.pop()
  reviews.splice(19, 1)
  assert.equal(evaluateBatch(batch, reviews).decision, 'HOLD')
  const duplicated = passingExample(); duplicated.batch.runs[1]!.id = duplicated.batch.runs[0]!.id
  assert.throws(() => evaluateBatch(duplicated.batch), /실행 ID가 중복/)
  const unknown = passingExample(); unknown.reviews[0]!.runId = '다른 실행'
  assert.throws(() => evaluateBatch(unknown.batch, unknown.reviews), /이번 실행에 없는 리뷰/)
})
test('실패·타임아웃은 성공률 분모에 포함하며 정상 요약으로 채점할 수 없다', () => {
  const { batch, reviews } = passingExample()
  batch.runs[0]!.results[0]!.status = 'timeout'
  reviews[0]!.outputHash = outputHash(batch.runs[0]!.results[0])
  assert.throws(() => evaluateBatch(batch, reviews), /실패 결과/)
  reviews[0]!.preservedFactIds = []; reviews[0]!.usableWithoutEdits = false
  const result = evaluateBatch(batch, reviews)
  assert.equal(result.metrics.successRate, 59 / 60)
  assert.equal(result.decision, 'NO_GO')
})
test('CLI는 기준선·Hold·입력 오류의 종료 코드를 구분하고 입력을 보존한다', () => {
  mkdirSync('test-results', { recursive: true })
  const directory = mkdtempSync(join('test-results', 'ai-cli-'))
  const baselinePath = join(directory, 'baseline.json')
  const run = (...args: string[]) => spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/evaluate-ai.ts', ...args], { encoding: 'utf8', windowsHide: true })
  assert.equal(run('--baseline', '--out', baselinePath).status, 0)
  const artifact = JSON.parse(readFileSync(baselinePath, 'utf8'))
  assert.equal(artifact.result.decision, 'BASELINE_ONLY')
  assert.ok(artifact.modelInput.every((item: object) => !('facts' in item) && !('caution' in item)))
  assert.ok(artifact.reviewTemplate.every((item: { reviewer: unknown }) => item.reviewer === null))
  const candidatePath = join(directory, 'candidate.json')
  // CLI의 미검수 경로만 시험하는 인공 데이터입니다.
  writeFileSync(candidatePath, JSON.stringify({ ...artifact.batch, kind: 'candidate' }))
  assert.equal(run('--input', candidatePath, '--out', join(directory, 'hold.json')).status, 2)
  const before = readFileSync(candidatePath, 'utf8')
  assert.equal(run('--input', candidatePath, '--out', candidatePath).status, 1)
  assert.equal(readFileSync(candidatePath, 'utf8'), before)
  const reviewPath = join(directory, 'incomplete-reviews.json')
  writeFileSync(reviewPath, JSON.stringify(artifact.reviewTemplate))
  assert.equal(run('--input', candidatePath, '--reviews', reviewPath, '--out', join(directory, 'invalid.json')).status, 1)
})
