import { weeklyRequestSchema, buildWeeklyReport } from '../../../shared/reports'
import { readWorkspace } from '../../repositories/issues'

export default defineEventHandler(async event => {
  let body: unknown
  try { body = await readBody(event) } catch {
    throw createError({ statusCode: 400, message: '요청 내용을 확인해 주세요.', data: { code: 'INVALID_BODY', message: 'JSON 요청 내용을 확인해 주세요.' } })
  }
  const parsed = weeklyRequestSchema.safeParse(body)
  if (!parsed.success) throw createError({ statusCode: 400, message: '보고서 조건을 확인해 주세요.', data: { code: 'INVALID_REPORT', message: '보고서 조건을 확인해 주세요.', fields: parsed.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })) } })
  let workspace: ReturnType<typeof readWorkspace>
  try { workspace = readWorkspace() } catch {
    throw createError({ statusCode: 500, message: '업무 데이터를 확인할 수 없습니다.', data: { code: 'INVALID_DATA', message: '업무 데이터를 확인할 수 없습니다.' } })
  }
  if (parsed.data.projectKeys?.some(key => !workspace.projects.some(project => project.key === key))) throw createError({ statusCode: 400, message: '존재하지 않는 프로젝트입니다.', data: { code: 'INVALID_PROJECT', message: '등록된 프로젝트를 선택해 주세요.' } })
  try {
    return buildWeeklyReport(workspace.issues, parsed.data, { dataAsOf: workspace.dataAsOf, generatedAt: new Date().toISOString(), duplicateCount: workspace.duplicateCount })
  } catch {
    throw createError({ statusCode: 500, message: '보고서를 생성할 수 없습니다.', data: { code: 'REPORT_FAILED', message: '보고서를 생성할 수 없습니다. 잠시 후 다시 시도해 주세요.' } })
  }
})
