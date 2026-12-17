import { z } from 'zod'
import { privateSession, loadJira, exclusive } from '../../utils/private-jira-session'
import { PrivateJiraError, privateJiraMessages } from '../../../shared/private-jira-errors'
import { safeJiraValidation } from '../../../shared/private-jira'
export default defineEventHandler(async event => {
  const { session } = privateSession(event)
  const body = z.object({ full: z.boolean() }).strict().safeParse(await readBody(event).catch(() => undefined))
  if (!body.success) throw createError({ statusCode: 400, message: '조회 조건을 확인해 주세요.' })
  try { return await exclusive(session, () => loadJira(session, body.data.full)) }
  catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) console.info('JIRA_CONTRACT_STAGE', JSON.stringify(safeJiraValidation(error)))
    const code = error instanceof PrivateJiraError ? error.code : error instanceof z.ZodError || error instanceof SyntaxError ? 'JIRA_RESPONSE_INVALID' : 'JIRA_QUERY_FAILED'
    throw createError({ statusCode: code === 'SESSION_REQUIRED' ? 401 : 502, message: privateJiraMessages[code], data: { code } })
  }
})
