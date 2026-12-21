import { weeklyRequestSchema, buildWeeklyReport } from '../../../shared/reports'
import { requestWorkspace } from '../../utils/request-workspace'
import { privateJiraEnabled } from '../../utils/private-jira-guard'
import { privateSession } from '../../utils/private-jira-session'
import { buildFreshJiraReport } from '../../utils/private-jira-report'
import { safeJiraValidation } from '../../../shared/private-jira'
import { readPrivateJiraSettings } from '../../utils/private-jira-settings'
import { PrivateJiraError, privateJiraMessages } from '../../../shared/private-jira-errors'
import { isError } from 'h3'
import { z } from 'zod'
import { mockCompletionHistory } from '../../data/completion-history'

export default defineEventHandler(async event => {
  let body: unknown
  try { body = await readBody(event) } catch {
    throw createError({ statusCode: 400, message: '요청 내용을 확인해 주세요.', data: { code: 'INVALID_BODY', message: 'JSON 요청 내용을 확인해 주세요.' } })
  }
  const parsed = weeklyRequestSchema.safeParse(body)
  if (!parsed.success) throw createError({ statusCode: 400, message: '보고서 조건을 확인해 주세요.', data: { code: 'INVALID_REPORT', message: '보고서 조건을 확인해 주세요.', fields: parsed.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })) } })
  if (privateJiraEnabled(Boolean(import.meta.dev))) {
    const { session } = privateSession(event)
    if (!session.tool || !session.provider.tokens()) throw createError({ statusCode: 401, message: 'Jira에 먼저 연결해 주세요.', data: { code: 'SESSION_REQUIRED' } })
    // 전체 조회가 빈 결과여도 승인된 프로젝트 선택은 유효합니다.
    try {
      const settings = readPrivateJiraSettings()
      if (parsed.data.projectKeys?.some(key => key !== settings.projectKey)) throw createError({ statusCode: 400, message: '등록된 프로젝트를 선택해 주세요.', data: { code: 'INVALID_PROJECT' } })
      return await buildFreshJiraReport(session, parsed.data, settings)
    }
    catch (error) {
      if (isError(error) && [400, 409].includes(error.statusCode)) throw error
      if (error instanceof z.ZodError || error instanceof SyntaxError) console.info('JIRA_CONTRACT_STAGE', JSON.stringify(safeJiraValidation(error)))
      const code = error instanceof PrivateJiraError ? error.code : error instanceof z.ZodError || error instanceof SyntaxError ? 'JIRA_RESPONSE_INVALID' : 'JIRA_QUERY_FAILED'
      throw createError({ statusCode: code === 'SESSION_REQUIRED' ? 401 : 502, message: privateJiraMessages[code], data: { code } })
    }
  }
  const workspace = requestWorkspace(event)
  if (parsed.data.projectKeys?.some(key => !workspace.projects.some(project => project.key === key))) throw createError({ statusCode: 400, message: '존재하지 않는 프로젝트입니다.', data: { code: 'INVALID_PROJECT', message: '등록된 프로젝트를 선택해 주세요.' } })
  try {
    return buildWeeklyReport(workspace.issues, parsed.data, { dataAsOf: workspace.dataAsOf, generatedAt: new Date().toISOString(), duplicateCount: workspace.duplicateCount, completionHistory: mockCompletionHistory(workspace.issues, workspace.dataAsOf) })
  } catch {
    throw createError({ statusCode: 500, message: '보고서를 생성할 수 없습니다.', data: { code: 'REPORT_FAILED', message: '보고서를 생성할 수 없습니다. 잠시 후 다시 시도해 주세요.' } })
  }
})
