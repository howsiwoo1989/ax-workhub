import { createError, type H3Event } from 'h3'
import { readWorkspace } from '../repositories/issues'
import { privateJiraEnabled } from './private-jira-guard'
import { privateSession } from './private-jira-session'
import { workspaceFromSnapshot } from '../../shared/workspace-source'

export function requestWorkspace(event: H3Event) {
  if (privateJiraEnabled(Boolean(import.meta.dev))) {
    const { session } = privateSession(event)
    if (!session.tool || !session.provider.tokens()) throw createError({ statusCode: 401, message: 'Jira에 먼저 연결해 주세요.', data: { code: 'SESSION_REQUIRED' } })
    const workspace = workspaceFromSnapshot(session.snapshot)
    if (!workspace) throw createError({ statusCode: 409, message: 'Jira 연결 후 전체 조회를 완료해 주세요.', data: { code: 'JIRA_SNAPSHOT_REQUIRED' } })
    return workspace
  }
  try { return readWorkspace() } catch {
    throw createError({ statusCode: 500, message: '업무 데이터를 확인할 수 없습니다.', data: { code: 'INVALID_DATA' } })
  }
}
