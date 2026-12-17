import { test } from 'node:test'
import assert from 'node:assert/strict'
import { env } from 'node:process'
import { buildWeeklyReport, defaultWeeklyPeriods, weeklyRequestSchema, escapeMarkdown } from '../shared/reports'
import { renderReportMarkdown } from '../shared/markdown'
import { mockIssues, dataAsOf } from '../server/data/issues'
import { readWorkspace } from '../server/repositories/issues'

const request = { previous: { startDate: '2026-12-07', endDate: '2026-12-13' }, current: { startDate: '2026-12-14', endDate: '2026-12-20' } }
const metadata = { dataAsOf, generatedAt: '2026-12-16T03:01:00.000Z' }
const sample = { key: 'T-1', project: { key: 'T', name: '가상' }, summary: '업무', status: 'done', sourceStatus: '완료', assignee: null, discipline: null, updatedAt: '2026-12-14T00:00:00+09:00' }

test('한국 시간 월요일·일요일 및 연말의 기본 기간', () => {
  assert.deepEqual(defaultWeeklyPeriods(new Date('2026-12-13T15:00:00Z')), { ...request, projectKeys: [] })
  assert.equal(defaultWeeklyPeriods(new Date('2026-12-13T14:59:59Z')).current.startDate, '2026-12-07')
  assert.deepEqual(defaultWeeklyPeriods(new Date('2027-01-01T12:00:00Z')).current, { startDate: '2026-12-28', endDate: '2027-01-03' })
})
test('실행 환경 시간대가 달라도 같은 기간·보고서', () => {
  const original = env.TZ
  try {
    const results = ['UTC', 'America/Los_Angeles', 'Asia/Tokyo'].map(zone => { env.TZ = zone; return { period: defaultWeeklyPeriods(new Date('2026-12-13T15:00:00Z')), report: buildWeeklyReport(mockIssues, request, metadata) } })
    assert.deepEqual(results[0], results[1]); assert.deepEqual(results[1], results[2])
  } finally { if (original === undefined) delete env.TZ; else env.TZ = original }
})
test('시작일 포함·종료 다음 날 제외와 UTC 시각 동등성', () => {
  const data = ['2026-12-06T23:59:59.999+09:00', '2026-12-07T00:00:00+09:00', '2026-12-13T23:59:59.999+09:00', '2026-12-14T00:00:00+09:00', '2026-12-20T23:59:59.999+09:00', '2026-12-21T00:00:00+09:00'].map((updatedAt, i) => ({ ...sample, key: `T-${i}`, updatedAt }))
  const report = buildWeeklyReport(data, request, metadata)
  assert.deepEqual(report.sourceIssueKeys, { previous: ['T-1', 'T-2'], current: ['T-3', 'T-4'] })
  assert.equal(report.periodExcludedCount, 2)
  assert.equal(buildWeeklyReport([{ ...sample, updatedAt: '2026-12-13T15:00:00Z' }], request, metadata).sourceIssueKeys.current.length, 1)
})
test('윤일·월말·연말 기간 필터', () => {
  for (const [previousDate, currentDate] of [['2028-02-29', '2028-03-01'], ['2026-12-31', '2027-01-01']]) {
    const periods = { previous: { startDate: previousDate!, endDate: previousDate! }, current: { startDate: currentDate!, endDate: currentDate! } }
    const report = buildWeeklyReport([{ ...sample, updatedAt: `${previousDate}T23:59:59+09:00` }, { ...sample, key: 'T-2', updatedAt: `${currentDate}T00:00:00+09:00` }], periods, metadata)
    assert.deepEqual(report.sourceIssueKeys, { previous: ['T-1'], current: ['T-2'] })
  }
})
test('잘못된 날짜·역전·겹침·배열 필드·빈 프로젝트 키 거부', () => {
  for (const bad of [null, {}, { ...request, previous: { startDate: '2026-02-30', endDate: '2026-03-01' } }, { ...request, previous: { startDate: '2026-12-10', endDate: '2026-12-09' } }, { ...request, current: { startDate: '2026-12-13', endDate: '2026-12-20' } }, { ...request, current: { startDate: '2026-12-16T00:00:00Z', endDate: '2026-12-20' } }, { ...request, projectKeys: 'HUB' }, { ...request, projectKeys: [''] }, { ...request, extra: true }]) assert.equal(weeklyRequestSchema.safeParse(bad).success, false)
})
test('최신 중복 선택이 기간 필터보다 먼저 실행되고 입력 순서에 무관', () => {
  const data = [{ ...sample, updatedAt: '2026-12-10T00:00:00+09:00' }, { ...sample, updatedAt: '2026-12-21T00:00:00+09:00' }]
  const report = buildWeeklyReport(data, request, metadata)
  assert.deepEqual(report.sourceIssueKeys, { previous: [], current: [] })
  assert.equal(report.duplicateCount, 1)
  assert.equal(report.periodExcludedCount, 1)
  assert.deepEqual(report, buildWeeklyReport([...data].reverse(), request, metadata))
})
test('같은 시각 상충 스냅샷은 기간 밖이어도 거부', () => {
  assert.throws(() => buildWeeklyReport([{ ...sample, updatedAt: '2025-01-01T00:00:00Z' }, { ...sample, summary: '상충', updatedAt: '2025-01-01T00:00:00Z' }], request, metadata))
})
test('기간 간 동일 업무 키 제거는 적용하지 않는다', () => {
  const a = buildWeeklyReport([{ ...sample, updatedAt: '2026-12-10T00:00:00Z' }], request, metadata)
  const b = buildWeeklyReport([sample], request, metadata)
  assert.equal(a.sourceIssueKeys.previous[0], 'T-1'); assert.equal(b.sourceIssueKeys.current[0], 'T-1')
  // 현재 단일 스냅샷에서는 최신 상태 한 개만 남으므로 한 실행의 양 구간 동시 등장 이력은 복원하지 않습니다.
})
test('프로젝트 필터·제외 건수·중복 메타데이터와 원본 불변', () => {
  const original = JSON.stringify(mockIssues)
  const report = buildWeeklyReport(mockIssues, { ...request, projectKeys: ['WEB'] }, metadata)
  assert.equal(report.projectExcludedCount, 3); assert.equal(report.periodExcludedCount, 0)
  assert.equal(report.excludedCount, 3); assert.equal(report.duplicateCount, 1)
  assert.deepEqual(report.sourceIssueKeys, { previous: ['WEB-1'], current: ['WEB-2', 'WEB-3'] })
  const workspace = readWorkspace()
  assert.deepEqual(buildWeeklyReport(workspace.issues, { ...request, projectKeys: ['WEB'] }, { ...metadata, duplicateCount: workspace.duplicateCount }), report)
  assert.equal(JSON.stringify(mockIssues), original)
})
test('상태·담당자·직무 문구 및 그룹 사이 빈 줄', () => {
  const report = buildWeeklyReport(mockIssues, request, metadata)
  assert.match(report.markdown, /완료담당: 미지정/)
  assert.match(report.markdown, /담당: 미지정 \/ 상태: 미분류/)
  assert.match(report.markdown, /\(직무 미분류\)/)
  assert.match(report.markdown, /\(FE\/BE\)/)
  assert.match(report.markdown, /\n\n\[가상 웹 서비스\]/)
  assert.equal(report.sourceIssueKeys.current.filter(key => key === 'HUB-1').length, 1)
  for (const status of ['todo', 'in_progress', 'unknown']) assert.doesNotMatch(buildWeeklyReport([{ ...sample, status }], request, metadata).markdown, /완료담당:/)
})
test('빈 입력·빈 프로젝트·빈 기간은 명시적인 문구', () => {
  assert.equal(buildWeeklyReport([], request, metadata).markdown.match(/해당 기간 업무 없음/g)?.length, 2)
  assert.equal(buildWeeklyReport(mockIssues, { ...request, projectKeys: ['LAB'] }, metadata).markdown.match(/해당 기간 업무 없음/g)?.length, 2)
})
test('프로젝트·담당자·제목의 Markdown 제어 문자와 줄바꿈 이스케이프', () => {
  const title = '**강조** [링크](javascript:alert(1)) <img src=x onerror=alert(1)>\n## 삽입'
  const report = buildWeeklyReport([{ ...sample, summary: title, project: { key: 'T', name: '가상] **프로젝트**' }, assignee: { id: 'mock', displayName: '[담당자](x)' } }], request, metadata)
  const html = renderReportMarkdown(report.markdown)
  assert.equal((html.match(/<h2>/g) ?? []).length, 2)
  assert.equal((html.match(/<strong>/g) ?? []).length, 1)
  assert.doesNotMatch(html, /<img|<script|href=/)
  assert.ok(escapeMarkdown(title).includes('\\*\\*'))
})
test('직접 편집한 HTML·위험 링크·외부 이미지도 실행·로딩하지 않는다', () => {
  const html = renderReportMarkdown('<script>alert(1)</script>\n<img src=x onerror=alert(1)>\n[실행](javascript:alert(1))\n![외부](https://example.invalid/a.png)\n## 제목\n**굵게**')
  assert.doesNotMatch(html, /<script|<img|href="javascript:/)
  assert.match(html, /&lt;script&gt;/); assert.match(html, /<h2>제목/); assert.match(html, /<strong>굵게/)
})
