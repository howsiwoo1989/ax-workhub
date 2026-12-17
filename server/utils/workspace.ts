import { createError, getQuery, type H3Event } from 'h3'
import { projectQuerySchema } from '../../shared/issues'
import { readWorkspace } from '../repositories/issues'
export function workspaceRequest(event: H3Event) {
  const parsed = projectQuerySchema.safeParse(getQuery(event))
  if (!parsed.success) throw createError({ statusCode: 400, message: '프로젝트 조건을 확인해 주세요.', data: { code: 'INVALID_QUERY', message: '프로젝트 조건을 확인해 주세요.', fields: parsed.error.flatten().fieldErrors } })
  let data: ReturnType<typeof readWorkspace>
  try { data = readWorkspace() } catch { throw createError({ statusCode: 500, message: '업무 데이터를 확인할 수 없습니다.', data: { code: 'INVALID_DATA', message: '업무 데이터를 확인할 수 없습니다.' } }) }
  const projectKey = parsed.data.projectKey
  if (projectKey && !data.projects.some(p => p.key === projectKey)) throw createError({ statusCode: 400, message: '존재하지 않는 프로젝트입니다.', data: { code: 'INVALID_PROJECT', message: '존재하지 않는 프로젝트입니다.', fields: { projectKey: ['등록된 프로젝트를 선택해 주세요.'] } } })
  return { ...data, projectKey }
}
