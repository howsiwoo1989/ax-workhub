import { buildWeeklyReport, type WeeklyRequest } from '../../shared/reports'
import { exclusive, loadJira } from './private-jira-session'

export function buildFreshJiraReport(session: Parameters<typeof loadJira>[0], request: WeeklyRequest) {
  // 전체 페이지 조회와 보고서 생성을 하나의 배타 작업으로 묶어 다른 재조회가 끼어들지 않게 합니다.
  return exclusive(session, async () => {
    const snapshot = await loadJira(session, true)
    return buildWeeklyReport(snapshot.issues, request, {
      dataAsOf: snapshot.dataAsOf,
      generatedAt: new Date().toISOString(),
      duplicateCount: snapshot.duplicateCount,
    })
  })
}
