import { createError, getQuery, type H3Event } from 'h3'
import { projectQuerySchema } from '../../shared/issues'
import { requestWorkspace } from './request-workspace'
export function workspaceRequest(event: H3Event) {
  const parsed = projectQuerySchema.safeParse(getQuery(event))
  if (!parsed.success) throw createError({ statusCode: 400, message: '프로젝트 조건을 확인해 주세요.', data: { code: 'INVALID_QUERY', message: '프로젝트 조건을 확인해 주세요.', fields: parsed.error.flatten().fieldErrors } })
  const data = requestWorkspace(event)
  const projectKey = parsed.data.projectKey
  if (projectKey && !data.projects.some(p => p.key === projectKey)) throw createError({ statusCode: 400, message: '존재하지 않는 프로젝트입니다.', data: { code: 'INVALID_PROJECT', message: '존재하지 않는 프로젝트입니다.', fields: { projectKey: ['등록된 프로젝트를 선택해 주세요.'] } } })
  return { ...data, projectKey }
}
