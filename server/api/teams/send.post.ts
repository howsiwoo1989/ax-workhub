import { getHeader, readBody, setHeader, createError } from 'h3'
import { validLocalRequest } from '../../utils/private-jira-guard'
import { sendTeams, teamsEnabled } from '../../utils/teams'

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  if (teamsEnabled(Boolean(import.meta.dev))) {
    const host = getHeader(event, 'host') ?? ''
    if (!validLocalRequest(host, event.node.req.socket.remoteAddress ?? '', getHeader(event, 'origin')) ||
      getHeader(event, 'origin') !== `http://${host}` || getHeader(event, 'sec-fetch-site') === 'cross-site') {
      throw createError({ statusCode: 403, message: '로컬 앱에서만 전송할 수 있습니다.' })
    }
  }
  return sendTeams(await readBody(event), { dev: Boolean(import.meta.dev) })
})
