import { test } from 'node:test'
import assert from 'node:assert/strict'
import { env } from 'node:process'
import { buildWeeklyReport, defaultWeeklyPeriods, weeklyRequestSchema, escapeMarkdown } from '../shared/reports'
import { renderReportMarkdown } from '../shared/markdown'
import { mockIssues, dataAsOf } from '../server/data/issues'
import { readWorkspace } from '../server/repositories/issues'

const request = { previous: { startDate: '2026-12-07', endDate: '2026-12-13' }, current: { startDate: '2026-12-14', endDate: '2026-12-20' } }
const metadata = { dataAsOf, generatedAt: '2026-12-16T03:01:00.000Z' }
const sample = { key: 'T-1', project: { key: 'T', name: '가상' }, summary: '업무', status: 'done', sourceStatus: '완료', assignee: null, discipline: null, dueDate: '2026-12-14', updatedAt: '2026-12-14T00:00:00+09:00' }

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
test('기한 시작일·종료일 포함과 양쪽 경계 제외', () => {
  const data = ['2026-12-06', '2026-12-07', '2026-12-13', '2026-12-14', '2026-12-20', '2026-12-21'].map((dueDate, i) => ({ ...sample, key: `T-${i}`, dueDate }))
  const report = buildWeeklyReport(data, request, metadata)
  assert.deepEqual(report.sourceIssueKeys, { previous: ['T-1', 'T-2'], current: ['T-3', 'T-4'] })
  assert.equal(report.periodExcludedCount, 2)
  assert.equal(buildWeeklyReport([{ ...sample, updatedAt: '2026-12-13T15:00:00Z' }], request, metadata).sourceIssueKeys.current.length, 1)
})
test('윤일·월말·연말 기간 필터', () => {
  for (const [previousDate, currentDate] of [['2028-02-29', '2028-03-01'], ['2026-12-31', '2027-01-01']]) {
    const periods = { previous: { startDate: previousDate!, endDate: previousDate! }, current: { startDate: currentDate!, endDate: currentDate! } }
    const report = buildWeeklyReport([{ ...sample, dueDate: previousDate }, { ...sample, key: 'T-2', dueDate: currentDate }], periods, metadata)
    assert.deepEqual(report.sourceIssueKeys, { previous: ['T-1'], current: ['T-2'] })
  }
})
test('잘못된 날짜·역전·겹침·배열 필드·빈 프로젝트 키 거부', () => {
  for (const bad of [null, {}, { ...request, previous: { startDate: '2026-02-30', endDate: '2026-03-01' } }, { ...request, previous: { startDate: '2026-12-10', endDate: '2026-12-09' } }, { ...request, current: { startDate: '2026-12-13', endDate: '2026-12-20' } }, { ...request, current: { startDate: '2026-12-16T00:00:00Z', endDate: '2026-12-20' } }, { ...request, projectKeys: 'HUB' }, { ...request, projectKeys: [''] }, { ...request, extra: true }]) assert.equal(weeklyRequestSchema.safeParse(bad).success, false)
})
test('최신 중복 선택이 기간 필터보다 먼저 실행되고 입력 순서에 무관', () => {
  const data = [{ ...sample, updatedAt: '2026-12-10T00:00:00+09:00', dueDate: '2026-12-10' }, { ...sample, updatedAt: '2026-12-21T00:00:00+09:00', dueDate: '2026-12-21' }]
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
  const a = buildWeeklyReport([{ ...sample, updatedAt: '2026-12-10T00:00:00Z', dueDate: '2026-12-10' }], request, metadata)
  const b = buildWeeklyReport([sample], request, metadata)
  assert.equal(a.sourceIssueKeys.previous[0], 'T-1'); assert.equal(b.sourceIssueKeys.current[0], 'T-1')
  // 현재 단일 스냅샷에서는 최신 상태 한 개만 남으므로 한 실행의 양 구간 동시 등장 이력은 복원하지 않습니다.
})
test('프로젝트 필터·제외 건수·중복 메타데이터와 원본 불변', () => {
  const original = JSON.stringify(mockIssues)
  const report = buildWeeklyReport(mockIssues, { ...request, projectKeys: ['WEB'] }, metadata)
  assert.equal(report.projectExcludedCount, 19); assert.equal(report.periodExcludedCount, 0)
  assert.equal(report.excludedCount, 19); assert.equal(report.duplicateCount, 1)
  assert.deepEqual(report.sourceIssueKeys, { previous: ['WEB-1'], current: ['WEB-2', 'WEB-3'] })
  const workspace = readWorkspace()
  assert.deepEqual(buildWeeklyReport(workspace.issues, { ...request, projectKeys: ['WEB'] }, { ...metadata, duplicateCount: workspace.duplicateCount }), report)
  assert.equal(JSON.stringify(mockIssues), original)
})
test('상태·담당자·직무 문구 및 그룹 사이 빈 줄', () => {
  const report = buildWeeklyReport(mockIssues, request, metadata)
  const html = renderReportMarkdown(report.markdown)
  assert.match(html, /상태: 완료 \(원본: 완료\) \/ 담당: 미지정/)
  assert.match(html, /상태: 미분류 \(원본: 검토 대기\) \/ 담당: 미지정/)
  assert.match(report.markdown, /\(직무 미분류\)/)
  assert.match(report.markdown, /\(FE\/BE\)/)
  assert.doesNotMatch(report.markdown, /가상 웹 서비스/)
  assert.equal(report.sourceIssueKeys.current.filter(key => key === 'HUB-1').length, 1)
  for (const status of ['todo', 'in_progress', 'unknown']) assert.doesNotMatch(buildWeeklyReport([{ ...sample, status }], request, metadata).markdown, /완료담당:/)
})

test('완료·재오픈·홀딩 원본 상태를 보존하며 현재 담당자를 완료 행위자로 표현하지 않는다', () => {
  const data = [
    { ...sample, key: 'T-1', status: 'done', sourceStatus: '배포 완료', assignee: { id: 'mock-owner', displayName: '가상 담당자' } },
    { ...sample, key: 'T-2', status: 'todo', sourceStatus: '재오픈' },
    { ...sample, key: 'T-3', status: 'unknown', sourceStatus: '홀딩' },
  ]
  const report = buildWeeklyReport(data, request, metadata)
  const html = renderReportMarkdown(report.markdown)
  assert.match(html, /상태: 완료 \(원본: 배포 완료\) \/ 담당: 가상 담당자/)
  assert.match(html, /상태: 예정 \(원본: 재오픈\) \/ 담당: 미지정/)
  assert.match(html, /상태: 미분류 \(원본: 홀딩\) \/ 담당: 미지정/)
  assert.doesNotMatch(report.markdown, /완료담당:/)
  assert.deepEqual(report.sourceIssueKeys.current, ['T-1', 'T-2', 'T-3'])
})

test('원본 상태의 제어문자도 이스케이프해 보고서 구조와 복사 출력의 안전성을 유지한다', () => {
  const report = buildWeeklyReport([{ ...sample, sourceStatus: '**완료**\n## 삽입 <img src=x> [실행](javascript:alert(1))' }], request, metadata)
  const html = renderReportMarkdown(report.markdown)
  assert.equal((html.match(/<h2>/g) ?? []).length, 2)
  assert.doesNotMatch(html, /<img|href=|<strong>완료/)
  assert.match(html, /원본:/)
})

test('선택 프로젝트의 포함·기한 없음·기간 밖이 중복 없이 대조되고 최신 스냅샷만 제외 근거에 남는다', () => {
  const periods = { previous: { startDate: '2026-12-14', endDate: '2026-12-18' }, current: { startDate: '2026-12-21', endDate: '2026-12-25' }, projectKeys: ['T'] }
  const data = [
    { ...sample, key: 'T-1', dueDate: undefined },
    { ...sample, key: 'T-1', dueDate: '2026-12-16', updatedAt: '2026-12-21T00:00:00Z' },
    { ...sample, key: 'T-2', dueDate: undefined },
    ...['2026-12-13', '2026-12-19', '2026-12-26'].map((dueDate, i) => ({ ...sample, key: `T-${i + 3}`, dueDate })),
    { ...sample, key: 'X-1', project: { key: 'X', name: '별도 프로젝트' }, dueDate: undefined },
  ]
  const original = JSON.stringify(data)
  const report = buildWeeklyReport(data, periods, metadata)
  const keys = [...report.sourceIssueKeys.previous, ...report.sourceIssueKeys.current, ...report.undatedIssues.map(issue => issue.key), ...report.periodExcludedIssues.map(issue => issue.key)]
  assert.deepEqual(report.undatedIssues.map(issue => issue.key), ['T-2'])
  assert.deepEqual(report.periodExcludedIssues.map(issue => issue.key), ['T-3', 'T-4', 'T-5'])
  assert.equal(new Set(keys).size, 5)
  assert.equal(keys.length, report.diagnostics.selectedIssueCount)
  assert.equal(report.projectExcludedCount, 1)
  assert.equal(report.duplicateCount, 1)
  assert.equal(JSON.stringify(data), original)
})

test('기획·개발 매핑과 충돌 안내를 보고서에 표시하고 기존 미분류를 보존한다', () => {
  const report = buildWeeklyReport([
    { ...sample, key: 'T-1', discipline: 'PLAN', disciplineMapping: 'mapped' },
    { ...sample, key: 'T-2', discipline: 'FE_BE', disciplineMapping: 'mapped' },
    { ...sample, key: 'T-3', discipline: null, disciplineMapping: 'conflict' },
  ], request, metadata)
  assert.match(report.markdown, /\(기획\)/)
  assert.match(report.markdown, /\(FE\/BE\)/)
  assert.match(report.markdown, /\(직무 미분류\)/)
  assert.match(report.markdown, /기획과 개발 레이블이 함께 선택돼 직무 확인이 필요합니다/)
})
test('빈 입력·빈 프로젝트·빈 기간은 명시적인 문구', () => {
  assert.equal(buildWeeklyReport([], request, metadata).markdown.match(/해당 기간 업무 없음/g)?.length, 2)
  assert.equal(buildWeeklyReport(mockIssues.filter(i => i.project?.key !== 'LAB'), { ...request, projectKeys: ['LAB'] }, metadata).markdown.match(/해당 기간 업무 없음/g)?.length, 2)
})

test('기간 진단은 한국 시간 경계와 양쪽 기간 사이 공백·프로젝트 제외를 구분한다', () => {
  const periods = { previous: { startDate: '2026-12-07', endDate: '2026-12-08' }, current: { startDate: '2026-12-10', endDate: '2026-12-11' }, projectKeys: ['T'] }
  const data = ['2026-12-06', '2026-12-07', '2026-12-09', '2026-12-11', '2026-12-12'].map((dueDate, i) => ({ ...sample, key: `T-${i}`, dueDate }))
  const report = buildWeeklyReport([...data, { ...sample, key: 'X-1', project: { key: 'X', name: '다른 가상 프로젝트' } }], periods, metadata)
  assert.deepEqual(report.periodExcludedIssues.map(issue => issue.key), ['T-0', 'T-2', 'T-4'])
  assert.equal(report.projectExcludedCount, 1)
  assert.equal(report.periodExcludedCount, 3)
  assert.equal(report.diagnostics.selectedIssueCount, 5)
  assert.deepEqual(report.diagnostics.previous, { beforeCount: 1, afterCount: 3, snapshotBeforeStart: false })
  assert.deepEqual(report.diagnostics.current, { beforeCount: 3, afterCount: 1, snapshotBeforeStart: false })
  for (const period of ['previous', 'current'] as const) {
    const diagnostic = report.diagnostics[period]
    assert.equal(report.sourceIssueKeys[period].length + diagnostic.beforeCount + diagnostic.afterCount, 5)
  }
  assert.equal(report.diagnostics.earliestDueDate, '2026-12-06')
  assert.equal(report.diagnostics.latestDueDate, '2026-12-12')
  assert.match(report.markdown, /양쪽 기간 밖 3건/)
  assert.doesNotMatch(report.markdown, /다른 가상 프로젝트/)
})

test('마지막 수정일·스프린트와 무관하게 팀원이 설정한 기한으로 집계한다', () => {
  const report = buildWeeklyReport([{ ...sample, updatedAt: '2026-12-10T00:00:00+09:00', dueDate: '2026-12-16', sprint: '가상 스프린트' }], request, metadata)
  assert.equal(report.sourceIssueKeys.current.length, 1)
  assert.equal(report.diagnostics.current.beforeCount, 0)
  assert.match(report.markdown, /마지막 수정일·스프린트·실제 완료일 기준이 아닙니다/)
  assert.match(report.markdown, /실제 수행한 업무나 계획이 없다는 뜻은 아닙니다/)
  assert.doesNotMatch(report.markdown, /이 기간에 포함 .*기간 이전/)
  assert.match(report.markdown, /조회 기준 시각:/)
})

test('선택 기간이 조회 시각보다 미래인 경우 재조회 안내를 제공하고 진단에도 최신 중복을 사용한다', () => {
  const report = buildWeeklyReport([{ ...sample, updatedAt: '2026-12-10T00:00:00+09:00', dueDate: '2026-12-10' }, { ...sample, updatedAt: '2026-12-21T00:00:00+09:00', dueDate: '2026-12-21' }], request, { ...metadata, dataAsOf: '2026-12-06T00:00:00.000Z' })
  assert.equal(report.duplicateCount, 1)
  assert.equal(report.diagnostics.selectedIssueCount, 1)
  assert.deepEqual(report.diagnostics.current, { beforeCount: 0, afterCount: 1, snapshotBeforeStart: true })
  assert.equal(report.periodExcludedIssues.length, 1)
  assert.match(report.markdown, /조회 기준 시각 이후의 기간입니다/)
  const empty = buildWeeklyReport([], request, metadata)
  assert.equal(empty.diagnostics.earliestDueDate, null)
  assert.equal(empty.diagnostics.latestDueDate, null)
  assert.deepEqual(empty.periodExcludedIssues, [])
})
test('프로젝트·담당자·제목의 Markdown 제어 문자와 줄바꿈 이스케이프', () => {
  const title = '**강조** [링크](javascript:alert(1)) <img src=x onerror=alert(1)>\n## 삽입'
  const report = buildWeeklyReport([{ ...sample, summary: title, project: { key: 'T', name: '가상] **프로젝트**' }, assignee: { id: 'mock', displayName: '[담당자](x)' } }], request, metadata)
  const html = renderReportMarkdown(report.markdown)
  assert.equal((html.match(/<h2>/g) ?? []).length, 2)
  assert.equal((html.match(/<strong>/g) ?? []).length, 2)
  assert.doesNotMatch(html, /<img|<script|href=/)
  assert.ok(escapeMarkdown(title).includes('\\*\\*'))
})

test('선두 태그를 한 소제목으로 묶고 프로젝트명은 숨기며 동일 제목의 서로 다른 이슈를 보존한다', () => {
  const data = [
    { ...sample, key: 'A-1', project: { key: 'A', name: '가상 숨김 프로젝트 A' }, summary: '[가상 A] BE 화면 연동', discipline: 'BE' },
    { ...sample, key: 'B-1', project: { key: 'B', name: '가상 숨김 프로젝트 B' }, summary: '[가상 A] BE 화면 연동', discipline: 'BE' },
    { ...sample, key: 'A-2', summary: '[가상 B] 다른 업무' },
    { ...sample, key: 'A-3', summary: '태그 없는 업무' },
  ]
  const report = buildWeeklyReport(data, request, metadata)
  const html = renderReportMarkdown(report.markdown)
  assert.equal((html.match(/<strong>\[가상 A\]<\/strong>/g) ?? []).length, 1)
  assert.equal((html.match(/<li><strong>BE 화면 연동<\/strong>/g) ?? []).length, 2)
  assert.match(html, /<strong>\[가상 B\]<\/strong>/)
  assert.match(html, /<strong>제목 태그 없음<\/strong>/)
  assert.doesNotMatch(report.markdown, /가상 숨김 프로젝트|가상\]/)
  assert.equal(report.sourceIssueKeys.current.length, 4)
  assert.equal(report.sourceIssues.current[0]?.project.name, '가상 숨김 프로젝트 A')
  assert.deepEqual(report, buildWeeklyReport([...data].reverse(), request, metadata))
})

test('기한 미지정은 보고서에서 숨기고 작성자 진단에만 제공한다', () => {
  const report = buildWeeklyReport([
    { ...sample, key: 'T-1', dueDate: undefined, summary: '[가상 A] 기한 확인 업무' },
    { ...sample, key: 'T-2', dueDate: '2026-12-16' },
    { ...sample, key: 'T-3', dueDate: '2027-01-31' },
  ], request, metadata)
  assert.deepEqual(report.sourceIssueKeys.current, ['T-2'])
  assert.equal(report.undatedIssues.length, 1)
  assert.deepEqual(report.periodExcludedIssues.map(issue => issue.key), ['T-3'])
  assert.equal(report.periodExcludedCount, 1)
  assert.equal(report.excludedCount, 2)
  assert.doesNotMatch(report.markdown, /기한 미지정/)
  assert.doesNotMatch(report.markdown, /기한 확인 업무/)
  assert.equal(report.diagnostics.current.beforeCount + report.diagnostics.current.afterCount + report.sourceIssueKeys.current.length + report.undatedIssues.length, 3)
})

test('기간별 집계 문구만 숨기고 공통 설명과 작성자 진단은 유지한다', () => {
  const report = buildWeeklyReport([
    { ...sample, key: 'T-1', dueDate: '2026-12-10' },
    { ...sample, key: 'T-2', dueDate: '2026-12-16' },
    { ...sample, key: 'T-3', dueDate: '2027-01-31' },
  ], request, metadata)
  assert.equal((report.markdown.match(/기한이 있는 선택 프로젝트 업무/g) ?? []).length, 1)
  assert.doesNotMatch(report.markdown, /이 기간에 포함|기간 이전 \d+건|기간 이후 \d+건/)
  assert.match(report.markdown, /집계 기준: Jira 기한/)
  assert.match(report.markdown, /양쪽 기간 밖 1건/)
  assert.equal(report.diagnostics.current.beforeCount, 1)
  assert.equal(report.diagnostics.current.afterCount, 1)
})

test('금요일 조회해도 다음 주로 설정된 기한은 금주 기간에 포함한다', () => {
  const periods = { previous: { startDate: '2026-12-14', endDate: '2026-12-18' }, current: { startDate: '2026-12-21', endDate: '2026-12-25' } }
  const report = buildWeeklyReport([{ ...sample, updatedAt: '2026-12-18T09:00:00+09:00', dueDate: '2026-12-21', summary: '[가상 계획] API 계약 점검' }], periods, { ...metadata, dataAsOf: '2026-12-18T03:00:00.000Z' })
  assert.deepEqual(report.sourceIssueKeys.current, ['T-1'])
  assert.equal(report.diagnostics.current.snapshotBeforeStart, true)
  assert.match(report.markdown, /기한은 예정 일정/)
  assert.doesNotMatch(report.markdown.split('## 금주업무')[1]!, /해당 기간 업무 없음/)
  const changed = buildWeeklyReport([{ ...sample, dueDate: '2026-12-18', updatedAt: '2026-12-30T09:00:00+09:00' }], periods, metadata)
  assert.deepEqual(changed.sourceIssueKeys.previous, ['T-1'])
})
test('직접 편집한 HTML·위험 링크·외부 이미지도 실행·로딩하지 않는다', () => {
  const html = renderReportMarkdown('<script>alert(1)</script>\n<img src=x onerror=alert(1)>\n[실행](javascript:alert(1))\n![외부](https://example.invalid/a.png)\n## 제목\n**굵게**')
  assert.doesNotMatch(html, /<script|<img|href="javascript:/)
  assert.match(html, /&lt;script&gt;/); assert.match(html, /<h2>제목/); assert.match(html, /<strong>굵게/)
})
