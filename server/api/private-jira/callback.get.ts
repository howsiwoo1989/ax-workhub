import { z } from 'zod'
import { privateSession, checkOAuthState, finishOAuth, exclusive, destroySession } from '../../utils/private-jira-session'
export default defineEventHandler(async event => {
  const { id, session } = privateSession(event)
  const query = z.object({ code: z.string().min(1).max(4096), state: z.string().min(1).max(256) }).safeParse(getQuery(event))
  if (!query.success || !checkOAuthState(session, query.data.state)) {
    destroySession(id)
    return sendRedirect(event, '/private-jira?connection=failed', 303)
  }
  try {
    await exclusive(session, () => finishOAuth(session, query.data.code))
    return sendRedirect(event, '/private-jira', 303)
  } catch {
    destroySession(id)
    return sendRedirect(event, '/private-jira?connection=failed', 303)
  }
})
