import { z } from 'zod'
import { formatIssueStatus } from './issues'
import { escapeMarkdown, formatReportTime, type WeeklyReport } from './reports'

export function appendCompletionCandidates(markdown: string, report: WeeklyReport, selectedKeys: string[], appliedKeys: string[]) {
  const keys = z.array(z.string().min(1)).parse(selectedKeys)
  if (!['ready', 'partial'].includes(report.completionReview.state)) throw new Error('완료 이력 후보를 확인할 수 없습니다.')
  const candidates = [...report.completionReview.candidates.previous, ...report.completionReview.candidates.current]
  if (keys.some(key => !candidates.some(candidate => candidate.issue.key === key))) throw new Error('현재 보고서의 완료 후보를 선택해 주세요.')
  const chosen = new Set(keys.filter(key => !appliedKeys.includes(key)))
  if (!chosen.size) return { markdown, appliedKeys: [...appliedKeys] }
  const lines = ['', '## 사용자 확인 완료 업무 (기한 본문 외)', '', '완료 상태 전환 이력을 확인하고 사용자가 선택한 추가 업무입니다. 기한 기준 본문과 집계는 유지합니다. 담당자는 현재 담당자이며 실제 완료 행위자를 뜻하지 않습니다.', '']
  const added: string[] = []
  for (const period of ['previous', 'current'] as const) {
    const items = report.completionReview.candidates[period].filter(candidate => chosen.has(candidate.issue.key))
    if (!items.length) continue
    lines.push(`### ${period === 'previous' ? '전주' : '금주'} 완료 확인 (${report.periods[period].startDate} ~ ${report.periods[period].endDate})`, '')
    for (const candidate of items) {
      const issue = candidate.issue
      lines.push(`- **${escapeMarkdown(issue.summary)}** · ${escapeMarkdown(issue.key)} / 완료 전환: ${formatReportTime(candidate.completedAt)} (한국 시간) / 상태: ${escapeMarkdown(formatIssueStatus(issue))} / 현재 담당: ${escapeMarkdown(issue.assignee?.displayName ?? '미지정')}`)
      added.push(issue.key)
    }
    lines.push('')
  }
  lines.push(`이력 기준 시각: ${formatReportTime(report.completionReview.dataAsOf!)} (한국 시간).`)
  return { markdown: markdown.trimEnd() + '\n' + lines.join('\n') + '\n', appliedKeys: [...appliedKeys, ...added] }
}
