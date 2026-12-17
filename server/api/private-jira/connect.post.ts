import { beginOAuth, privateSession, exclusive, destroySession } from '../../utils/private-jira-session'
export default defineEventHandler(async event => {
  const { id, session } = privateSession(event)
  try { return await exclusive(session, () => beginOAuth(session)) }
  catch { destroySession(id); throw createError({ statusCode: 502, message: 'MCP 인증을 시작하지 못했습니다. 연결 설정과 허용 도메인을 확인해 주세요.', data: { code: 'MCP_CONNECT_FAILED' } }) }
})
