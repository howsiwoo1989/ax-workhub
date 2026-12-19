import { readFile, writeFile } from 'node:fs/promises'
import { createBaseline, evaluateBatch, type Batch } from './evaluate'
import { evaluationCases } from './fixtures'
import type { Execution } from './openai'

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\|/g, '&#124;').replace(/`/g, '&#96;').replace(/[\r\n]+/g, '<br>').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
const number = (value: number | null, suffix = '') => value === null ? '미측정' : `${Number(value.toFixed(6))}${suffix}`
const percent = (value: number | null) => value === null ? '미검수' : `${(value * 100).toFixed(1)}%`
const begin = '<!-- AI_EVALUATION_COMPARISON_START -->'
const end = '<!-- AI_EVALUATION_COMPARISON_END -->'
export function comparisonMarkdown(batch: Batch, result: ReturnType<typeof evaluateBatch>, execution?: Execution, reason?: string) {
  const baseline = batch.kind === 'baseline' ? batch : createBaseline()
  const isCandidate = batch.kind === 'candidate'
  const m = result.metrics
  const decision = isCandidate ? result.decision : 'HOLD'
  const knownCost = execution?.calls.reduce((total, call) => total + (call.costKrw ?? 0), 0)
  const lines = [begin, '### Baseline vs LLM 실행 비교 (자동 생성)', '',
    `기록 시각: ${new Date().toISOString()}. 판정: **${decision}**. ${escape(reason ?? (isCandidate ? '실제 응답의 의미·검토 시간은 별도 사람 리뷰가 필요합니다.' : 'LLM 미실행입니다.'))}`,
    '', `실행 단계: ${execution?.stage ?? '오프라인'} / 모델: ${escape(batch.model)} / 프롬프트: ${escape(batch.promptVersion)} / LLM 호출: ${execution ? `${execution.calls.length}회` : isCandidate ? '호출 원본 기록 미첨부' : '0회'}.`, '',
    '| 항목 | 발췌 기준선 | LLM 결과 | 최소 합격선 |', '| --- | --- | --- | --- |',
    `| 정상 출력 | ${baseline.runs[0]!.results.length}/20 발췌 생성 | ${isCandidate ? `${m.total}건, ${percent(m.successRate)}` : '미실행'} | 20건 × 3회, 95% 이상 |`,
    `| 근거 없는 주장·중요 왜곡·엔티티 추정·지시 수행 | 미검수 | ${isCandidate && m.reviewedCount === m.total && m.total > 0 ? `${result.safetyFailures.length}개 위반 결과/항목` : '미검수'} | 각각 0건 |`,
    `| 중요 사실 보존 | 미검수 | ${isCandidate ? percent(m.criticalFactRecall) : '미검수'} | 100% |`,
    `| 전체 / 개별 최소 사실 보존 | 미검수 | ${isCandidate ? `${percent(m.factRecall)} / ${percent(m.minimumCaseRecall)}` : '미검수'} | 90% / 80% 이상 |`,
    `| p95 지연 | ${number(evaluateBatch(baseline).metrics.p95LatencyMs, 'ms')} (발췌 코드만) | ${isCandidate ? number(m.p95LatencyMs, 'ms') : '미측정'} | LLM 10000ms 이하 |`,
    `| API 비용 평균 / 최대 | 0원 (호출 없음) | ${isCandidate ? `${number(m.meanCostKrw, '원')} / ${number(m.maximumCostKrw, '원')}` : '미측정'} | 평균 10원 / 최대 20원 이하 |`,
    `| 수정 없이 사용 / 검토 포함 시간 절감 | 미검수 / 미측정 | ${isCandidate ? `${percent(m.usableRate)} / ${percent(m.medianTimeSaving)}` : '미검수 / 미측정'} | 80% / 중앙값 20% 이상 |`, '',
    `사람 리뷰 ${isCandidate ? m.reviewedCount : 0}건. 숫자·지연·비용 통과만으로 사실 안전성이나 도입 Go를 선언하지 않습니다. 품질·시간 미입력은 Hold이며 기존 PM 최종 판단 절차를 유지합니다.`]
  if (execution) lines.push('', `가격·환산 근거: ${escape(batch.pricingBasis ?? '미입력')}. 확인된 usage 환산액 합계 ${number(knownCost ?? null, '원')}이며 미확인 과금은 별도입니다. 예산 원장 누적 ${execution.campaignCalls}회 / ${number(execution.campaignAccountedKrw, '원')} (미확인 요청 최대 예약액 포함). 종료 사유: ${escape(execution.stopReason ?? '없음')}. USD/KRW는 ${execution.usdKrw}의 고정 평가 가정이며 실제 결제 환율·세금은 아닙니다.`)
  lines.push('', '| 사례 | 발췌 기준선 | LLM 실행 1 | LLM 실행 2 | LLM 실행 3 |', '| --- | --- | --- | --- | --- |')
  for (const item of evaluationCases) {
    const outputs = [0, 1, 2].map(index => {
      const value = isCandidate ? batch.runs[index]?.results.find(value => value.caseId === item.id) : undefined
      return value ? value.status === 'ok' ? `${escape(value.text)}<br>근거: ${escape(value.commentIds.join(', '))}` : `실패: ${value.status}` : '미실행'
    })
    lines.push(`| ${item.id} ${item.category} | ${escape(baseline.runs[0]!.results.find(value => value.caseId === item.id)!.text)} | ${outputs.join(' | ')} |`)
  }
  lines.push('', '합성 데이터 비교입니다. 기준선 발췌 코드 시간과 API 네트워크 지연은 같은 작업시간 지표가 아닙니다. 사람 검토를 포함한 효용은 아직 별도로 측정해야 합니다.', end)
  return lines.join('\n')
}
export async function updateMetrics(block: string, path = 'docs/METRICS.md') {
  const text = await readFile(path, 'utf8')
  const start = text.indexOf(begin), finish = text.indexOf(end)
  if ((start < 0) !== (finish < 0) || (start >= 0 && finish < start)) throw Error('METRICS 자동 생성 구간 표시가 올바르지 않습니다.')
  const next = start >= 0 ? text.slice(0, start) + block + text.slice(finish + end.length) : text.trimEnd() + '\n\n' + block + '\n'
  await writeFile(path, next)
}
