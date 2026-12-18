import { privateSession } from '../../utils/private-jira-session'
export default defineEventHandler(event => {
  const { session } = privateSession(event, true)
  return { connected: Boolean(session.tool && session.provider.tokens()), expiresAt: null, snapshotAt: session.snapshot?.complete ? session.snapshot.dataAsOf : '' }
})
